import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { enforceRateLimit } from '../middleware/rateLimit.js';
import { type VapidConfig } from '../services/notificationService.js';
import { recordTamperAttempt, rejectTamperedPayloadFields } from '../services/securityGuard.js';
import { dispatchOtpSms, type SmsConfig } from '../services/smsService.js';
import {
  getOptionalAuthUser,
  hashPassword,
  hashSha256,
  issueDeviceSession,
  normalizePhone,
  requireActiveSession,
  timingSafeHashEquals,
  verifyPassword,
} from '../utils/auth.js';

const optionalAddressSchema = z.object({
  label: z.string().trim().min(1).max(32).default('Home'),
  fullName: z.string().trim().min(2).max(160).optional(),
  phone: z.string().trim().min(6).max(32).optional(),
  street: z.string().trim().min(3).max(500),
  landmark: z.string().trim().max(255).optional().nullable(),
  city: z.string().trim().min(2).max(120),
  state: z.string().trim().min(2).max(120),
  pinCode: z.string().trim().min(4).max(16),
});

const otpRequestSchema = z.object({
  phone: z.string().trim().min(8).max(32),
  purpose: z.enum(['LOGIN', 'REGISTER']).default('LOGIN'),
});

const otpVerifySchema = z.object({
  phone: z.string().trim().min(8).max(32),
  otp: z.string().trim().length(6),
  fullName: z.string().trim().min(2).max(160).optional(),
  email: z.string().trim().email().max(255).optional(),
  password: z.string().min(8).max(128).optional(),
  address: optionalAddressSchema.optional().nullable(),
  deviceId: z.string().trim().max(128).optional(),
  deviceName: z.string().trim().max(160).optional(),
});

const registerSchema = z
  .object({
    email: z.string().trim().email().max(255).optional(),
    phone: z.string().trim().min(8).max(32).optional(),
    password: z.string().min(8).max(128),
    fullName: z.string().trim().min(2).max(160),
    address: optionalAddressSchema.optional().nullable(),
    deviceId: z.string().trim().max(128).optional(),
    deviceName: z.string().trim().max(160).optional(),
  })
  .refine((d) => Boolean(d.email || d.phone), {
    message: 'Either email or phone number is required',
  });

const loginSchema = z
  .object({
    emailOrPhone: z.string().trim().min(3).max(255).optional(),
    email: z.string().trim().email().max(255).optional(),
    phone: z.string().trim().min(8).max(32).optional(),
    password: z.string().min(1).max(128),
    deviceId: z.string().trim().max(128).optional(),
    deviceName: z.string().trim().max(160).optional(),
  })
  .refine((d) => Boolean(d.emailOrPhone || d.email || d.phone), {
    message: 'Email or phone number is required',
  });

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  phone: z.string().trim().min(8).max(32).optional(),
  email: z.string().trim().email().max(255).optional(),
});

const tamperReportSchema = z.object({
  reason: z.string().trim().min(3).max(500),
  endpoint: z.string().trim().max(255).optional(),
});

function sanitizeUser(u: {
  id: string;
  email: string | null;
  fullName: string;
  phone: string | null;
  phoneVerified: boolean;
  role: 'CUSTOMER' | 'ADMIN' | 'SUPER_ADMIN';
  tier: string;
  rewardPoints?: number;
  createdAt: Date;
}) {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    phoneVerified: u.phoneVerified,
    role: u.role,
    tier: u.tier,
    rewardPoints: u.rewardPoints ?? 0,
    createdAt: u.createdAt.toISOString(),
  };
}

const DUMMY_PASSWORD_HASH = hashPassword('printora-constant-time-dummy-password-guard');

function assertLoginAllowed(user: {
  permanentlyBanned: boolean;
  blockedUntil: Date | null;
  isActive: boolean;
  deletedAt: Date | null;
}) {
  if (user.deletedAt) {
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }
  if (user.permanentlyBanned) {
    throw new AppError(
      'This account has been permanently blocked due to repeated tampering attempts.',
      403,
      'ACCOUNT_PERMANENTLY_BANNED'
    );
  }
  if (user.blockedUntil && user.blockedUntil > new Date()) {
    throw new AppError(
      `Account is temporarily blocked for 30 days until ${user.blockedUntil.toISOString()} due to unauthorized tampering.`,
      403,
      'ACCOUNT_TEMPORARILY_BLOCKED',
      { blockedUntil: user.blockedUntil.toISOString() }
    );
  }
  if (!user.isActive) {
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  options: {
    jwtSecret: string;
    nodeEnv?: string;
    smsProvider?: string;
    smsConfig?: SmsConfig;
    vapid?: VapidConfig;
    googleClientId?: string;
    googleClientSecret?: string;
    redis?: Redis;
  }
) {
  const {
    jwtSecret,
    nodeEnv = 'development',
    smsProvider = 'console',
    smsConfig,
    googleClientId,
    googleClientSecret,
    redis,
  } = options;

  app.get('/api/v1/auth/google/config', async () => {
    const cid = googleClientId?.trim() || '';
    const secret = googleClientSecret?.trim() || '';
    return {
      enabled: Boolean(cid),
      clientId: cid || null,
      redirectEnabled: Boolean(cid && secret),
    };
  });

  app.post('/api/v1/auth/google', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'auth_google',
      max: 20,
      windowMs: 15 * 60 * 1000,
    });
    const cid = googleClientId?.trim();
    if (!cid) {
      throw new AppError(
        'Google Sign-In is not configured on this server yet.',
        503,
        'GOOGLE_AUTH_NOT_CONFIGURED'
      );
    }

    const body = z
      .object({
        idToken: z.string().min(20).optional(),
        code: z.string().min(8).optional(),
        redirectUri: z.string().url().optional(),
        deviceId: z.string().trim().max(128).optional(),
        deviceName: z.string().trim().max(160).optional(),
      })
      .refine((d) => Boolean(d.idToken || d.code), {
        message: 'Either idToken or authorization code is required',
      })
      .parse(request.body);

    let resolvedIdToken = body.idToken;
    if (!resolvedIdToken && body.code) {
      const secret = googleClientSecret?.trim();
      if (!secret) {
        throw new AppError(
          'GOOGLE_CLIENT_SECRET is not configured for redirect login on this server.',
          503,
          'GOOGLE_REDIRECT_NOT_CONFIGURED'
        );
      }

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: body.code,
          client_id: cid,
          client_secret: secret,
          redirect_uri: body.redirectUri ?? 'https://printoraofficial.vercel.app/account',
          grant_type: 'authorization_code',
        }).toString(),
      });
      if (!tokenRes.ok) {
        const errBody = await tokenRes.text().catch(() => '');
        throw new AppError(
          `Google authorization code exchange failed (${tokenRes.status}): ${errBody.slice(0, 140)}`,
          401,
          'INVALID_GOOGLE_CODE'
        );
      }
      const tokenPayload = (await tokenRes.json()) as { id_token?: string };
      if (!tokenPayload.id_token) {
        throw new AppError('Google did not return an ID token.', 401, 'INVALID_GOOGLE_CODE');
      }
      resolvedIdToken = tokenPayload.id_token;
    }

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(resolvedIdToken!)}`
    );
    if (!verifyRes.ok) {
      throw new AppError('Invalid Google sign-in token.', 401, 'INVALID_GOOGLE_TOKEN');
    }
    const tokenInfo = (await verifyRes.json()) as {
      aud?: string;
      email?: string;
      name?: string;
    };

    if (tokenInfo.aud !== cid || !tokenInfo.email) {
      throw new AppError('Google token audience or email mismatch.', 401, 'INVALID_GOOGLE_TOKEN');
    }

    const email = tokenInfo.email.toLowerCase();
    let user = await prisma.user.findUnique({
      where: { email },
      include: {
        addresses: {
          where: { deletedAt: null },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          fullName: tokenInfo.name?.trim() || email.split('@')[0],
          passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
          phoneVerified: false,
          tier: 'Standard',
        },
        include: {
          addresses: {
            where: { deletedAt: null },
            orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
          },
        },
      });
    } else {
      assertLoginAllowed(user);
    }

    const session = await issueDeviceSession({
      prisma,
      user,
      jwtSecret,
      deviceId: body.deviceId,
      deviceName: body.deviceName,
    });

    return reply.status(200).send({
      token: session.token,
      sessionExpiresAt: session.expiresAt.toISOString(),
      user: sanitizeUser(user),
      addresses: user.addresses,
    });
  });

  app.post('/api/v1/auth/otp/request', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'auth_otp_request',
      max: 6,
      windowMs: 10 * 60 * 1000,
      message: 'Too many OTP requests. Please wait a few minutes before retrying.',
    });
    const body = otpRequestSchema.parse(request.body);
    const phone = normalizePhone(body.phone);
    const otp = String(crypto.randomInt(100_000, 1_000_000));
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await prisma.phoneOtp.create({
      data: {
        phone,
        otpHash: hashSha256(otp),
        purpose: body.purpose,
        expiresAt,
      },
    });

    const effectiveSms: SmsConfig = smsConfig ?? {
      provider:
        smsProvider === 'twilio' || smsProvider === 'msg91' || smsProvider === 'fast2sms'
          ? smsProvider
          : 'console',
    };

    const { deliveryMode } = await dispatchOtpSms({
      phone,
      otp,
      sms: effectiveSms,
    });

    const exposeDemoOtp =
      deliveryMode === 'demo' && nodeEnv !== 'production' && !process.env.VERCEL;

    if (exposeDemoOtp) {
      request.log.info({ phone, otpDelivery: 'console' }, 'Demo SMS OTP generated for non-production env');
    }

    return {
      sent: true,
      phone,
      expiresInSeconds: 300,
      deliveryMode: nodeEnv === 'production' || process.env.VERCEL ? 'sms' : deliveryMode,
      ...(exposeDemoOtp ? { devOtp: otp } : {}),
    };
  });

  app.post('/api/v1/auth/otp/verify', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'auth_otp_verify',
      max: 12,
      windowMs: 10 * 60 * 1000,
      message: 'Too many OTP verification attempts. Please wait before trying again.',
    });
    const body = otpVerifySchema.parse(request.body);
    const phone = normalizePhone(body.phone);

    const [otpRecord, existingUser] = await Promise.all([
      prisma.phoneOtp.findFirst({
        where: { phone, usedAt: null },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.findFirst({
        where: { phone, deletedAt: null },
        include: {
          addresses: {
            where: { deletedAt: null },
            orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
          },
        },
      }),
    ]);

    if (!otpRecord || otpRecord.expiresAt < new Date()) {
      throw new AppError('OTP has expired or was not requested', 400, 'OTP_EXPIRED');
    }
    if (otpRecord.attempts >= 5) {
      throw new AppError('Too many invalid OTP attempts; request a new OTP', 429, 'OTP_LOCKED');
    }
    if (!timingSafeHashEquals(body.otp, otpRecord.otpHash)) {
      await prisma.phoneOtp.update({
        where: { id: otpRecord.id },
        data: { attempts: { increment: 1 } },
      });
      throw new AppError('Invalid OTP code', 400, 'INVALID_OTP');
    }

    const now = new Date();

    if (!existingUser) {
      if (!body.fullName) {
        throw new AppError(
          'Full name is required to create your new Printora account',
          400,
          'NAME_REQUIRED'
        );
      }
      const normalizedEmail = body.email ? body.email.toLowerCase() : null;
      if (normalizedEmail) {
        const emailTaken = await prisma.user.findUnique({
          where: { email: normalizedEmail },
          select: { id: true },
        });
        if (emailTaken) {
          throw new AppError(
            'Unable to complete registration with provided details',
            409,
            'REGISTRATION_CONFLICT'
          );
        }
      }

      const rawPassword = body.password || crypto.randomBytes(24).toString('hex');
      const userId = crypto.randomUUID();
      const sessionId = crypto.randomUUID();
      const deviceId = (body.deviceId?.trim() || crypto.randomUUID()).slice(0, 128);
      const { SIX_MONTHS_MS, SIX_MONTHS_SECONDS, signJwtToken } = await import('../utils/auth.js');
      const expiresAt = new Date(now.getTime() + SIX_MONTHS_MS);
      const token = signJwtToken(
        {
          userId,
          sessionId,
          email: normalizedEmail ?? '',
          role: 'CUSTOMER',
        },
        jwtSecret,
        SIX_MONTHS_SECONDS
      );

      const [createdUser] = await Promise.all([
        prisma.user.create({
          data: {
            id: userId,
            fullName: body.fullName,
            phone,
            phoneVerified: true,
            email: normalizedEmail,
            passwordHash: hashPassword(rawPassword),
            role: 'CUSTOMER',
            sessions: {
              create: {
                id: sessionId,
                deviceId,
                deviceName: body.deviceName?.slice(0, 160) ?? 'Web Browser',
                tokenHash: hashSha256(token),
                lastActiveAt: now,
                expiresAt,
              },
            },
            ...(body.address
              ? {
                  addresses: {
                    create: {
                      label: body.address.label,
                      fullName: body.address.fullName ?? body.fullName,
                      phone: body.address.phone ? normalizePhone(body.address.phone) : phone,
                      street: body.address.street,
                      landmark: body.address.landmark ?? null,
                      city: body.address.city,
                      state: body.address.state,
                      pinCode: body.address.pinCode,
                      isDefault: true,
                    },
                  },
                }
              : {}),
            notifications: {
              create: {
                title: 'Welcome to Printora!',
                body: 'Your account is active on this device for 6 months without re-login.',
                type: 'ACCOUNT_WELCOME',
                linkUrl: '/shop',
              },
            },
          },
          include: {
            addresses: {
              where: { deletedAt: null },
              orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
            },
          },
        }),
        prisma.phoneOtp.update({
          where: { id: otpRecord.id },
          data: { usedAt: now },
        }),
      ]);

      return reply.status(201).send({
        token,
        sessionExpiresAt: expiresAt.toISOString(),
        user: sanitizeUser(createdUser),
        addresses: createdUser.addresses,
      });
    }

    assertLoginAllowed(existingUser);

    const [, session] = await Promise.all([
      prisma.phoneOtp.update({
        where: { id: otpRecord.id },
        data: { usedAt: now },
      }),
      issueDeviceSession({
        prisma,
        user: existingUser,
        jwtSecret,
        deviceId: body.deviceId,
        deviceName: body.deviceName,
      }),
      !existingUser.phoneVerified
        ? prisma.user.update({
            where: { id: existingUser.id },
            data: { phoneVerified: true },
          })
        : Promise.resolve(null),
    ]);

    return reply.status(200).send({
      token: session.token,
      sessionExpiresAt: session.expiresAt.toISOString(),
      user: sanitizeUser({ ...existingUser, phoneVerified: true }),
      addresses: existingUser.addresses,
    });
  });

  app.post('/api/v1/auth/register', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'auth_register',
      max: 10,
      windowMs: 15 * 60 * 1000,
      message: 'Too many registration attempts. Please try again later.',
    });
    await rejectTamperedPayloadFields({
      prisma,
      ipAddress: request.ip,
      endpoint: '/api/v1/auth/register',
      body: request.body,
      forbiddenFields: ['role', 'tier', 'permanentlyBanned', 'blockedUntil', 'tamperStrikeCount'],
    });

    const body = registerSchema.parse(request.body);
    const normalizedEmail = body.email ? body.email.toLowerCase() : null;
    const normalizedPhone = body.phone ? normalizePhone(body.phone) : null;

    if (normalizedEmail) {
      const existingEmail = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });
      if (existingEmail) {
        throw new AppError(
          'Unable to create account with the provided details',
          409,
          'REGISTRATION_CONFLICT'
        );
      }
    }
    if (normalizedPhone) {
      const existingPhone = await prisma.user.findUnique({
        where: { phone: normalizedPhone },
        select: { id: true },
      });
      if (existingPhone) {
        throw new AppError(
          'Unable to create account with the provided details',
          409,
          'REGISTRATION_CONFLICT'
        );
      }
    }

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: normalizedEmail,
          phone: normalizedPhone,
          phoneVerified: false,
          passwordHash: hashPassword(body.password),
          fullName: body.fullName,
          role: 'CUSTOMER',
        },
      });

      if (body.address) {
        await tx.address.create({
          data: {
            userId: created.id,
            label: body.address.label,
            fullName: body.address.fullName ?? body.fullName,
            phone: body.address.phone
              ? normalizePhone(body.address.phone)
              : normalizedPhone ?? '0000000000',
            street: body.address.street,
            landmark: body.address.landmark ?? null,
            city: body.address.city,
            state: body.address.state,
            pinCode: body.address.pinCode,
            isDefault: true,
          },
        });
      }

      return created;
    });

    const session = await issueDeviceSession({
      prisma,
      user,
      jwtSecret,
      deviceId: body.deviceId,
      deviceName: body.deviceName,
    });

    const addresses = await prisma.address.findMany({
      where: { userId: user.id, deletedAt: null },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });

    return reply.status(201).send({
      token: session.token,
      sessionExpiresAt: session.expiresAt.toISOString(),
      user: sanitizeUser(user),
      addresses,
    });
  });

  app.post('/api/v1/auth/login', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'auth_login',
      max: 15,
      windowMs: 15 * 60 * 1000,
      message: 'Too many login attempts. Please wait before trying again.',
    });
    const body = loginSchema.parse(request.body);
    const identifier = (body.emailOrPhone ?? body.email ?? body.phone ?? '').trim();

    const user = await prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [
          { email: identifier.toLowerCase() },
          { phone: normalizePhone(identifier) },
        ],
      },
      include: {
        addresses: {
          where: { deletedAt: null },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });

    const passwordValid = verifyPassword(
      body.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH
    );
    if (!user || !passwordValid) {
      throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
    }

    assertLoginAllowed(user);

    const session = await issueDeviceSession({
      prisma,
      user,
      jwtSecret,
      deviceId: body.deviceId,
      deviceName: body.deviceName,
    });

    return {
      token: session.token,
      sessionExpiresAt: session.expiresAt.toISOString(),
      user: sanitizeUser(user),
      addresses: user.addresses,
    };
  });

  app.post('/api/v1/auth/logout', async (request) => {
    const auth = getOptionalAuthUser(request, jwtSecret);
    if (auth?.sessionId) {
      await prisma.userSession.updateMany({
        where: { id: auth.sessionId, userId: auth.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { loggedOut: true };
  });

  app.get('/api/v1/auth/me', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const user = await prisma.user.findFirst({
      where: { id: auth.userId, deletedAt: null },
      include: {
        addresses: {
          where: { deletedAt: null },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });
    if (!user || !user.isActive) {
      throw new AppError('User account not found or inactive', 401, 'UNAUTHORIZED');
    }

    return {
      user: sanitizeUser(user),
      addresses: user.addresses,
    };
  });

  app.patch('/api/v1/auth/me', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    await rejectTamperedPayloadFields({
      prisma,
      userId: auth.userId,
      ipAddress: request.ip,
      endpoint: '/api/v1/auth/me',
      body: request.body,
      forbiddenFields: [
        'role',
        'tier',
        'permanentlyBanned',
        'blockedUntil',
        'tamperStrikeCount',
        'isActive',
        'passwordHash',
      ],
    });

    const body = updateProfileSchema.parse(request.body);
    const updated = await prisma.user.update({
      where: { id: auth.userId },
      data: {
        ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
        ...(body.phone !== undefined ? { phone: normalizePhone(body.phone) } : {}),
        ...(body.email !== undefined ? { email: body.email.toLowerCase() } : {}),
      },
    });

    return {
      user: sanitizeUser(updated),
    };
  });

  // Soft delete current user account (never hard deletes)
  app.delete('/api/v1/auth/me', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: auth.userId },
        data: { deletedAt: now, isActive: false },
      });
      await tx.userSession.updateMany({
        where: { userId: auth.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.address.updateMany({
        where: { userId: auth.userId, deletedAt: null },
        data: { deletedAt: now, isDefault: false },
      });
    });

    return { softDeleted: true, deletedAt: now.toISOString() };
  });

  // Security endpoint to enforce 1st-strike 30-day block / 2nd-strike permanent ban on tamper
  app.post('/api/v1/security/tamper-report', async (request) => {
    const auth = getOptionalAuthUser(request, jwtSecret);
    const body = tamperReportSchema.parse(request.body);
    await recordTamperAttempt({
      prisma,
      userId: auth?.userId ?? null,
      ipAddress: request.ip,
      endpoint: body.endpoint ?? 'client-integrity',
      reason: body.reason,
    });
  });
}
