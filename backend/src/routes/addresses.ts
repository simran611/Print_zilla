import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { rejectTamperedPayloadFields } from '../services/securityGuard.js';
import { normalizePhone, requireActiveSession } from '../utils/auth.js';

const addressBodySchema = z.object({
  label: z.string().trim().min(1).max(32).default('Home'),
  fullName: z.string().trim().min(2).max(160),
  phone: z.string().trim().min(6).max(32),
  street: z.string().trim().min(3).max(500),
  landmark: z.string().trim().max(255).optional().nullable(),
  city: z.string().trim().min(2).max(120),
  state: z.string().trim().min(2).max(120),
  pinCode: z.string().trim().min(4).max(16),
  isDefault: z.boolean().optional().default(false),
});

const addressPatchSchema = addressBodySchema.partial();

const idParamSchema = z.object({
  id: z.string().uuid(),
});

export async function registerAddressRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  jwtSecret: string
) {
  app.get('/api/v1/addresses', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const items = await prisma.address.findMany({
      where: { userId: auth.userId, deletedAt: null },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return { items };
  });

  app.post('/api/v1/addresses', async (request, reply) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    await rejectTamperedPayloadFields({
      prisma,
      userId: auth.userId,
      ipAddress: request.ip,
      endpoint: '/api/v1/addresses',
      body: request.body,
      forbiddenFields: ['userId', 'deletedAt'],
    });

    const body = addressBodySchema.parse(request.body);
    let shouldBeDefault = body.isDefault;
    if (!shouldBeDefault) {
      const existingAny = await prisma.address.findFirst({
        where: { userId: auth.userId, deletedAt: null },
        select: { id: true },
      });
      shouldBeDefault = !existingAny;
    }

    const addressData = {
      userId: auth.userId,
      label: body.label,
      fullName: body.fullName,
      phone: normalizePhone(body.phone),
      street: body.street,
      landmark: body.landmark ?? null,
      city: body.city,
      state: body.state,
      pinCode: body.pinCode,
      isDefault: shouldBeDefault,
    };

    const created = shouldBeDefault
      ? (
          await prisma.$transaction([
            prisma.address.updateMany({
              where: { userId: auth.userId, isDefault: true, deletedAt: null },
              data: { isDefault: false },
            }),
            prisma.address.create({ data: addressData }),
          ])
        )[1]
      : await prisma.address.create({ data: addressData });

    return reply.status(201).send({ address: created });
  });

  app.patch('/api/v1/addresses/:id', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { id } = idParamSchema.parse(request.params);
    await rejectTamperedPayloadFields({
      prisma,
      userId: auth.userId,
      ipAddress: request.ip,
      endpoint: `/api/v1/addresses/${id}`,
      body: request.body,
      forbiddenFields: ['userId', 'deletedAt'],
    });
    const body = addressPatchSchema.parse(request.body);

    const existing = await prisma.address.findFirst({
      where: { id, userId: auth.userId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError('Address not found', 404, 'ADDRESS_NOT_FOUND');
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (body.isDefault) {
        await tx.address.updateMany({
          where: { userId: auth.userId, deletedAt: null },
          data: { isDefault: false },
        });
      }
      return tx.address.update({
        where: { id: existing.id },
        data: {
          ...(body.label !== undefined ? { label: body.label } : {}),
          ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
          ...(body.phone !== undefined ? { phone: normalizePhone(body.phone) } : {}),
          ...(body.street !== undefined ? { street: body.street } : {}),
          ...(body.landmark !== undefined ? { landmark: body.landmark } : {}),
          ...(body.city !== undefined ? { city: body.city } : {}),
          ...(body.state !== undefined ? { state: body.state } : {}),
          ...(body.pinCode !== undefined ? { pinCode: body.pinCode } : {}),
          ...(body.isDefault !== undefined ? { isDefault: body.isDefault } : {}),
        },
      });
    });

    return { address: updated };
  });

  app.post('/api/v1/addresses/:id/default', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { id } = idParamSchema.parse(request.params);

    const existing = await prisma.address.findFirst({
      where: { id, userId: auth.userId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError('Address not found', 404, 'ADDRESS_NOT_FOUND');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.address.updateMany({
        where: { userId: auth.userId, deletedAt: null },
        data: { isDefault: false },
      });
      return tx.address.update({
        where: { id: existing.id },
        data: { isDefault: true },
      });
    });

    return { address: updated };
  });

  // Soft delete address
  app.delete('/api/v1/addresses/:id', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { id } = idParamSchema.parse(request.params);

    const existing = await prisma.address.findFirst({
      where: { id, userId: auth.userId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError('Address not found', 404, 'ADDRESS_NOT_FOUND');
    }

    await prisma.address.update({
      where: { id: existing.id },
      data: { deletedAt: new Date(), isDefault: false },
    });
    return { deleted: true, softDeleted: true, id: existing.id };
  });
}
