import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import type { AppEnv } from '../config/env.js';
import { isFirestoreEnabledForEnv } from '../db/firestore.js';
import { enforceRateLimit } from '../middleware/rateLimit.js';
import {
  appendFirestoreChatMessage,
  createFirestoreChatThread,
  getFirestoreChatById,
  listSupportChatsForCaller,
} from '../services/firestoreStore.js';
import {
  isNeonOverflowActive,
  spillAnalyticsEventToFirestore,
  spillLeadToFirestore,
} from '../services/storageOverflowService.js';
import { getOptionalAuthUser } from '../utils/auth.js';
import { getOrCreateStoreSettings, serializeStoreSettings } from './adminModules.js';

export async function registerStoreEngagementRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  jwtSecret: string,
  env?: AppEnv,
  redis?: Redis
) {
  // Public safe store settings (announcement bar, shipping threshold, pricing display)
  app.get('/api/v1/settings/public', async () => {
    const row = await getOrCreateStoreSettings(prisma);
    const full = serializeStoreSettings(row);
    return {
      storeName: full.storeName,
      supportEmail: full.supportEmail,
      supportPhone: full.supportPhone,
      announcementEnabled: full.announcementEnabled,
      announcementText: full.announcementText,
      dispatchPromiseText: full.dispatchPromiseText,
      pricePerGramInr: full.pricePerGramInr,
      freeShippingThresholdInr: full.freeShippingThresholdInr,
      standardDeliveryFeeInr: full.standardDeliveryFeeInr,
      codEnabled: full.codEnabled,
      maintenanceMode: full.maintenanceMode,
    };
  });

  // Public customer feedback, contact, and bulk inquiry lead submission
  app.post('/api/v1/leads', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'public_leads',
      max: 10,
      windowMs: 10 * 60 * 1000,
      message: 'Too many submissions. Please wait a few minutes before trying again.',
    });
    const body = z
      .object({
        type: z.enum(['LEAD', 'FEEDBACK', 'BULK_INQUIRY', 'SUPPORT']).default('LEAD'),
        name: z.string().trim().min(2).max(160),
        phone: z.string().trim().max(32).optional(),
        email: z.string().trim().email().max(255).optional(),
        companyOrCity: z.string().trim().max(160).optional(),
        subject: z.string().trim().min(2).max(200),
        message: z.string().trim().min(3).max(3000),
        rating: z.coerce.number().int().min(1).max(5).optional(),
        sourcePage: z.string().trim().max(200).optional(),
      })
      .parse(request.body);

    const overflow = env ? await isNeonOverflowActive({ prisma, env }) : { active: false };
    if (overflow.active) {
      const spilled = await spillLeadToFirestore({
        type: body.type,
        name: body.name,
        phone: body.phone || null,
        email: body.email || null,
        companyOrCity: body.companyOrCity || null,
        subject: body.subject,
        message: body.message,
        rating: body.rating ?? null,
        sourcePage: body.sourcePage || '/info/contact',
        status: 'NEW',
        adminNotes: null,
      });
      return reply.status(201).send({
        submitted: true,
        id: spilled.id,
        message: 'Thanks! Our studio concierge team has received your message.',
      });
    }

    const created = await prisma.feedbackLead.create({
      data: {
        type: body.type,
        name: body.name,
        phone: body.phone || null,
        email: body.email || null,
        companyOrCity: body.companyOrCity || null,
        subject: body.subject,
        message: body.message,
        rating: body.rating ?? null,
        sourcePage: body.sourcePage || '/info/contact',
        status: 'NEW',
      },
    });

    return reply.status(201).send({
      submitted: true,
      id: created.id,
      message: 'Thanks! Our studio concierge team has received your message.',
    });
  });

  // Storefront customer live support chats (Cloud Firestore when configured, Prisma fallback)
  app.get('/api/v1/support/chats', async (request) => {
    const auth = getOptionalAuthUser(request, jwtSecret);
    const guestTokenHeader = request.headers['x-guest-token'];
    const guestToken =
      typeof guestTokenHeader === 'string' && guestTokenHeader.trim()
        ? guestTokenHeader.trim().slice(0, 128)
        : null;

    if (!auth && !guestToken) {
      return { items: [] };
    }

    if (isFirestoreEnabledForEnv(env)) {
      const threads = await listSupportChatsForCaller({
        userId: auth?.userId ?? null,
        guestToken,
      });
      return {
        items: threads.map((t) => ({
          id: t.id,
          subject: t.subject,
          status: t.status,
          lastMessageAt: t.lastMessageAt,
          messages: t.messages.map((m) => ({
            id: m.id,
            senderType: m.senderType,
            senderName: m.senderName,
            body: m.body,
            createdAt: m.createdAt,
          })),
        })),
      };
    }

    const threads = await prisma.chatThread.findMany({
      where: auth
        ? guestToken
          ? { OR: [{ userId: auth.userId }, { guestToken }] }
          : { userId: auth.userId }
        : { guestToken: guestToken! },
      orderBy: { lastMessageAt: 'desc' },
      take: 10,
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    return {
      items: threads.map((t) => ({
        id: t.id,
        subject: t.subject,
        status: t.status,
        lastMessageAt: t.lastMessageAt.toISOString(),
        messages: t.messages.map((m) => ({
          id: m.id,
          senderType: m.senderType,
          senderName: m.senderName,
          body: m.body,
          createdAt: m.createdAt.toISOString(),
        })),
      })),
    };
  });

  app.post('/api/v1/support/chats', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'support_chat_create',
      max: 10,
      windowMs: 10 * 60 * 1000,
    });
    const auth = getOptionalAuthUser(request, jwtSecret);
    const guestTokenHeader = request.headers['x-guest-token'];
    const guestToken =
      typeof guestTokenHeader === 'string' && guestTokenHeader.trim()
        ? guestTokenHeader.trim().slice(0, 128)
        : null;

    const body = z
      .object({
        customerName: z.string().trim().min(2).max(160).default('Store Visitor'),
        customerPhone: z.string().trim().max(32).optional(),
        customerEmail: z.string().trim().email().max(255).optional(),
        subject: z.string().trim().min(2).max(200).default('Print Concierge Inquiry'),
        message: z.string().trim().min(1).max(2000),
      })
      .parse(request.body);

    if (isFirestoreEnabledForEnv(env)) {
      const thread = await createFirestoreChatThread({
        guestToken,
        userId: auth?.userId ?? null,
        customerName: body.customerName,
        customerPhone: body.customerPhone || null,
        customerEmail: body.customerEmail || null,
        subject: body.subject,
        channel: 'WEB_CHAT',
        status: 'OPEN',
        unreadAdminCount: 1,
        initialSenderType: 'CUSTOMER',
        initialSenderName: body.customerName,
        initialBody: body.message,
      });

      return reply.status(201).send({
        thread: {
          id: thread.id,
          subject: thread.subject,
          status: thread.status,
          lastMessageAt: thread.lastMessageAt,
          messages: thread.messages.map((m) => ({
            id: m.id,
            senderType: m.senderType,
            senderName: m.senderName,
            body: m.body,
            createdAt: m.createdAt,
          })),
        },
      });
    }

    const now = new Date();
    const thread = await prisma.chatThread.create({
      data: {
        guestToken,
        userId: auth?.userId ?? null,
        customerName: body.customerName,
        customerPhone: body.customerPhone || null,
        customerEmail: body.customerEmail || null,
        subject: body.subject,
        channel: 'WEB_CHAT',
        status: 'OPEN',
        unreadAdminCount: 1,
        lastMessageAt: now,
        messages: {
          create: {
            senderType: 'CUSTOMER',
            senderName: body.customerName,
            body: body.message,
          },
        },
      },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    return reply.status(201).send({
      thread: {
        id: thread.id,
        subject: thread.subject,
        status: thread.status,
        lastMessageAt: thread.lastMessageAt.toISOString(),
        messages: thread.messages.map((m) => ({
          id: m.id,
          senderType: m.senderType,
          senderName: m.senderName,
          body: m.body,
          createdAt: m.createdAt.toISOString(),
        })),
      },
    });
  });

  app.post('/api/v1/support/chats/:id/messages', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'support_chat_message',
      max: 25,
      windowMs: 5 * 60 * 1000,
    });
    const auth = getOptionalAuthUser(request, jwtSecret);
    const guestTokenHeader = request.headers['x-guest-token'];
    const guestToken =
      typeof guestTokenHeader === 'string' && guestTokenHeader.trim()
        ? guestTokenHeader.trim().slice(0, 128)
        : null;

    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const body = z
      .object({
        customerName: z.string().trim().min(1).max(160).default('Customer'),
        body: z.string().trim().min(1).max(2000),
      })
      .parse(request.body);

    if (isFirestoreEnabledForEnv(env)) {
      const existingFs = await getFirestoreChatById(id);
      if (!existingFs) {
        return reply.status(404).send({
          error: { code: 'CHAT_NOT_FOUND', message: 'Chat thread not found' },
        });
      }

      const ownsByUser = auth && existingFs.userId && existingFs.userId === auth.userId;
      const ownsByGuest =
        guestToken && existingFs.guestToken && existingFs.guestToken === guestToken;
      if (!ownsByUser && !ownsByGuest) {
        return reply.status(403).send({
          error: { code: 'FORBIDDEN', message: 'Not authorized to post to this chat thread' },
        });
      }

      const appended = await appendFirestoreChatMessage({
        threadId: id,
        senderType: 'CUSTOMER',
        senderName: body.customerName,
        body: body.body,
        nextStatus: 'OPEN',
        incrementUnreadAdmin: true,
      });
      if (!appended) {
        return reply.status(404).send({
          error: { code: 'CHAT_NOT_FOUND', message: 'Chat thread not found' },
        });
      }

      return reply.status(201).send({
        message: {
          id: appended.message.id,
          senderType: appended.message.senderType,
          senderName: appended.message.senderName,
          body: appended.message.body,
          createdAt: appended.message.createdAt,
        },
      });
    }

    const existing = await prisma.chatThread.findUnique({ where: { id } });
    if (!existing) {
      return reply.status(404).send({
        error: { code: 'CHAT_NOT_FOUND', message: 'Chat thread not found' },
      });
    }

    const ownsByUser = auth && existing.userId && existing.userId === auth.userId;
    const ownsByGuest = guestToken && existing.guestToken && existing.guestToken === guestToken;
    if (!ownsByUser && !ownsByGuest) {
      return reply.status(403).send({
        error: { code: 'FORBIDDEN', message: 'Not authorized to post to this chat thread' },
      });
    }

    const now = new Date();
    const [message] = await prisma.$transaction([
      prisma.chatMessage.create({
        data: {
          threadId: id,
          senderType: 'CUSTOMER',
          senderName: body.customerName,
          body: body.body,
        },
      }),
      prisma.chatThread.update({
        where: { id },
        data: {
          lastMessageAt: now,
          unreadAdminCount: { increment: 1 },
          status: 'OPEN',
        },
      }),
    ]);

    return reply.status(201).send({
      message: {
        id: message.id,
        senderType: message.senderType,
        senderName: message.senderName,
        body: message.body,
        createdAt: message.createdAt.toISOString(),
      },
    });
  });

  // Partner referral link click tracker
  app.post('/api/v1/partners/track', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'partners_track',
      max: 30,
      windowMs: 5 * 60 * 1000,
    });
    const { code } = z
      .object({
        code: z.string().trim().min(2).max(64),
      })
      .parse(request.body);

    const normalized = code
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '-')
      .replace(/-+/g, '-');

    const partner = await prisma.partnerLink.findFirst({
      where: { code: normalized, isActive: true },
    });
    if (!partner) {
      return { tracked: false };
    }

    await prisma.partnerLink.update({
      where: { id: partner.id },
      data: {
        clicksCount: { increment: 1 },
        lastClickAt: new Date(),
      },
    });

    return {
      tracked: true,
      code: partner.code,
      partnerName: partner.partnerName,
      customerDiscountPercent: partner.customerDiscountPercent,
    };
  });

  // Public storefront behavioral analytics tracker (visitors, clicks, searches, cart adds)
  app.post('/api/v1/analytics/track', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'analytics_track',
      max: 120,
      windowMs: 60 * 1000,
    });
    const auth = getOptionalAuthUser(request, jwtSecret);
    const body = z
      .object({
        visitorKey: z.string().trim().min(6).max(128),
        eventType: z.enum([
          'PAGE_VISIT',
          'PRODUCT_VIEW',
          'CATEGORY_CLICK',
          'SEARCH_QUERY',
          'ADD_TO_CART',
          'BUY_NOW',
          'WISHLIST_ADD',
          'CHECKOUT_START',
        ]),
        isNewSession: z.boolean().optional(),
        productId: z.string().uuid().optional(),
        productName: z.string().trim().max(300).optional(),
        categorySlug: z.string().trim().max(120).optional(),
        categoryName: z.string().trim().max(120).optional(),
        searchQuery: z.string().trim().max(200).optional(),
        quantity: z.coerce.number().int().min(1).max(100).default(1),
        pagePath: z.string().trim().max(200).optional(),
      })
      .parse(request.body);

    const now = new Date();
    const normalizedSearch = body.searchQuery
      ? body.searchQuery.trim().toLowerCase().slice(0, 200)
      : null;

    const overflow = env ? await isNeonOverflowActive({ prisma, env }) : { active: false };

    await Promise.all([
      prisma.storeVisitor
        .upsert({
          where: { visitorKey: body.visitorKey },
          create: {
            visitorKey: body.visitorKey,
            userId: auth?.userId ?? null,
            firstVisitAt: now,
            lastVisitAt: now,
            visitCount: 1,
            lastPage: body.pagePath ?? '/',
          },
          update: {
            lastVisitAt: now,
            ...(auth?.userId ? { userId: auth.userId } : {}),
            ...(body.pagePath ? { lastPage: body.pagePath } : {}),
            ...(body.eventType === 'PAGE_VISIT' && body.isNewSession
              ? { visitCount: { increment: 1 } }
              : {}),
          },
        })
        .catch(() => {}),
      overflow.active
        ? spillAnalyticsEventToFirestore({
            visitorKey: body.visitorKey,
            userId: auth?.userId ?? null,
            eventType: body.eventType,
            productId: body.productId ?? null,
            productName: body.productName ?? null,
            categorySlug: body.categorySlug ?? null,
            categoryName: body.categoryName ?? null,
            searchQuery: normalizedSearch,
            quantity: body.quantity,
            pagePath: body.pagePath ?? null,
            createdAt: now.toISOString(),
          })
        : prisma.storeAnalyticsEvent.create({
            data: {
              visitorKey: body.visitorKey,
              userId: auth?.userId ?? null,
              eventType: body.eventType,
              productId: body.productId ?? null,
              productName: body.productName ?? null,
              categorySlug: body.categorySlug ?? null,
              categoryName: body.categoryName ?? null,
              searchQuery: normalizedSearch,
              quantity: body.quantity,
              pagePath: body.pagePath ?? null,
            },
          }),
    ]);

    return { ok: true };
  });
}
