import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import type { VapidConfig } from '../services/notificationService.js';
import { requireActiveSession } from '../utils/auth.js';

const pushSubscribeSchema = z.object({
  deviceId: z.string().trim().max(128).optional(),
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(8),
      auth: z.string().min(8),
    }),
  }),
});

export async function registerNotificationRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  options: { jwtSecret: string; vapid: VapidConfig }
) {
  const { jwtSecret, vapid } = options;

  app.get('/api/v1/notifications/vapid-public-key', async () => {
    return {
      publicKey: vapid.publicKey || null,
      enabled: Boolean(vapid.publicKey && vapid.privateKey),
    };
  });

  app.post('/api/v1/notifications/push-subscribe', async (request, reply) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const body = pushSubscribeSchema.parse(request.body);

    const sub = await prisma.pushSubscription.upsert({
      where: { endpoint: body.subscription.endpoint },
      create: {
        userId: auth.userId,
        deviceId: body.deviceId ?? null,
        endpoint: body.subscription.endpoint,
        p256dh: body.subscription.keys.p256dh,
        auth: body.subscription.keys.auth,
      },
      update: {
        userId: auth.userId,
        deviceId: body.deviceId ?? null,
        p256dh: body.subscription.keys.p256dh,
        auth: body.subscription.keys.auth,
        deletedAt: null,
      },
    });

    return reply.status(201).send({ subscribed: true, id: sub.id });
  });

  app.get('/api/v1/notifications', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const items = await prisma.notification.findMany({
      where: { userId: auth.userId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
    const unreadCount = items.filter((n) => !n.isRead).length;
    return { items, unreadCount };
  });

  app.post('/api/v1/notifications/:id/read', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);

    const existing = await prisma.notification.findFirst({
      where: { id, userId: auth.userId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
    }

    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true },
    });
    return { notification: updated };
  });

  app.post('/api/v1/notifications/read-all', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    await prisma.notification.updateMany({
      where: { userId: auth.userId, isRead: false, deletedAt: null },
      data: { isRead: true },
    });
    return { markedRead: true };
  });

  app.delete('/api/v1/notifications/:id', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);

    const existing = await prisma.notification.findFirst({
      where: { id, userId: auth.userId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
    }

    await prisma.notification.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });
    return { softDeleted: true, id: existing.id };
  });
}
