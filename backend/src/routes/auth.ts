import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import {
  hashPassword,
  requireAuthUser,
  signJwtToken,
  verifyPassword,
} from '../utils/auth.js';

const registerSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
  fullName: z.string().trim().min(2).max(160),
  phone: z.string().trim().min(6).max(32).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  phone: z.string().trim().min(6).max(32).nullable().optional(),
});

function sanitizeUser(u: {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: 'CUSTOMER' | 'ADMIN' | 'SUPER_ADMIN';
  tier: string;
  createdAt: Date;
}) {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    role: u.role,
    tier: u.tier,
    createdAt: u.createdAt.toISOString(),
  };
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  jwtSecret: string
) {
  app.post('/api/v1/auth/register', async (request, reply) => {
    const body = registerSchema.parse(request.body);
    const normalizedEmail = body.email.toLowerCase();

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing) {
      throw new AppError(
        'An account with this email already exists',
        409,
        'EMAIL_ALREADY_EXISTS'
      );
    }

    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash: hashPassword(body.password),
        fullName: body.fullName,
        phone: body.phone ?? null,
        role: 'CUSTOMER',
      },
    });

    const token = signJwtToken(
      { userId: user.id, email: user.email, role: user.role },
      jwtSecret
    );

    return reply.status(201).send({
      token,
      user: sanitizeUser(user),
    });
  });

  app.post('/api/v1/auth/login', async (request) => {
    const body = loginSchema.parse(request.body);
    const normalizedEmail = body.email.toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (!user || !user.isActive || !verifyPassword(body.password, user.passwordHash)) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const token = signJwtToken(
      { userId: user.id, email: user.email, role: user.role },
      jwtSecret
    );

    return {
      token,
      user: sanitizeUser(user),
    };
  });

  app.get('/api/v1/auth/me', async (request) => {
    const auth = requireAuthUser(request, jwtSecret);
    const user = await prisma.user.findUnique({
      where: { id: auth.userId },
      include: {
        addresses: {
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
    const auth = requireAuthUser(request, jwtSecret);
    const body = updateProfileSchema.parse(request.body);

    const updated = await prisma.user.update({
      where: { id: auth.userId },
      data: {
        ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
      },
    });

    return {
      user: sanitizeUser(updated),
    };
  });
}
