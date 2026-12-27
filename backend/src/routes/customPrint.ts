import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { enforceRateLimit } from '../middleware/rateLimit.js';
import { dispatchUserNotification, type VapidConfig } from '../services/notificationService.js';
import { rejectTamperedPayloadFields } from '../services/securityGuard.js';
import { requireActiveSession } from '../utils/auth.js';
import { resolveStorageDir } from '../utils/storagePath.js';

const CUSTOM_MODEL_DIR = resolveStorageDir('custom-models');
const MAX_CUSTOM_MODEL_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_MODEL_EXTENSIONS = new Set(['.stl', '.obj', '.3mf']);

const MATERIAL_MULTIPLIERS: Record<string, { label: string; multiplier: number }> = {
  pla: { label: 'PLA+ Satin', multiplier: 1.0 },
  silk: { label: 'Silk Metallic Gold PLA', multiplier: 1.25 },
  resin: { label: '8K Tough Photopolymer Resin', multiplier: 1.65 },
  marble: { label: 'Carrara Marble PLA', multiplier: 1.35 },
};

const SIZE_BASES_PAISE: Record<string, { label: string; basePaise: number }> = {
  sm: { label: 'Compact (up to 10 cm)', basePaise: 44_900 },
  md: { label: 'Standard (11 – 18 cm)', basePaise: 89_900 },
  lg: { label: 'Gallery (19 – 28 cm)', basePaise: 169_900 },
  xl: { label: 'Architectural (29 – 40 cm)', basePaise: 299_900 },
};

const submitQuoteSchema = z.object({
  fileName: z.string().trim().min(3).max(255),
  dataBase64: z.string().max(35 * 1024 * 1024).optional(),
  fileSizeBytes: z.coerce.number().int().min(0).max(MAX_CUSTOM_MODEL_BYTES).optional(),
  materialId: z.enum(['pla', 'silk', 'resin', 'marble']),
  colorName: z.string().trim().min(2).max(80),
  sizeId: z.enum(['sm', 'md', 'lg', 'xl']),
  quantity: z.coerce.number().int().min(1).max(100).default(1),
  instructions: z.string().trim().max(2000).optional(),
});

export async function registerCustomPrintRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  options: { jwtSecret: string; vapid?: VapidConfig; redis?: Redis }
) {
  const { jwtSecret, vapid, redis } = options;

  // Submitting custom print quote ("add to ask") requires login
  app.post(
    '/api/v1/custom-prints/quotes',
    { bodyLimit: 36 * 1024 * 1024 },
    async (request, reply) => {
      await enforceRateLimit(request, reply, redis, {
        namespace: 'custom_print_upload',
        max: 12,
        windowMs: 10 * 60 * 1000,
        message: 'Too many custom file uploads. Please wait a few minutes before retrying.',
      });
      const auth = await requireActiveSession(request, prisma, jwtSecret);
      await rejectTamperedPayloadFields({
        prisma,
        userId: auth.userId,
        ipAddress: request.ip,
        endpoint: '/api/v1/custom-prints/quotes',
        body: request.body,
        forbiddenFields: ['estimatedUnitPaise', 'estimatedTotalPaise', 'price', 'total', 'status', 'userId'],
      });

      const body = submitQuoteSchema.parse(request.body);
      const ext = path.extname(body.fileName).toLowerCase();
      if (!ALLOWED_MODEL_EXTENSIONS.has(ext)) {
        throw new AppError(
          'Unsupported 3D file format. Only .stl, .obj, and .3mf files are allowed.',
          400,
          'INVALID_MODEL_FORMAT'
        );
      }

      let storedFileKey: string | null = null;
      let fileSizeBytes = body.fileSizeBytes ?? 0;

      if (body.dataBase64) {
        const cleanB64 = body.dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
        const buf = Buffer.from(cleanB64, 'base64');
        if (buf.byteLength > MAX_CUSTOM_MODEL_BYTES) {
          throw new AppError(
            '3D model file exceeds 25 MB limit',
            400,
            'MODEL_FILE_TOO_LARGE'
          );
        }
        await fs.mkdir(CUSTOM_MODEL_DIR, { recursive: true });
        storedFileKey = `${crypto.randomUUID()}${ext}`;
        await fs.writeFile(path.join(CUSTOM_MODEL_DIR, storedFileKey), buf);
        fileSizeBytes = buf.byteLength;
      }

      const mat = MATERIAL_MULTIPLIERS[body.materialId];
      const size = SIZE_BASES_PAISE[body.sizeId];
      const estimatedUnitPaise = Math.round(size.basePaise * mat.multiplier);
      const estimatedTotalPaise = estimatedUnitPaise * body.quantity;
      const quoteNumber = `PZ-Q${10000 + crypto.randomInt(89999)}`;

      const created = await prisma.customPrintQuote.create({
        data: {
          quoteNumber,
          userId: auth.userId,
          fileName: path.basename(body.fileName).slice(0, 255),
          storedFileKey,
          fileSizeBytes,
          material: mat.label,
          colorName: body.colorName,
          sizeLabel: size.label,
          quantity: body.quantity,
          instructions: body.instructions ?? null,
          estimatedUnitPaise,
          estimatedTotalPaise,
          status: 'SUBMITTED',
        },
      });

      await dispatchUserNotification({
        prisma,
        userId: auth.userId,
        title: `Custom Quote ${created.quoteNumber} Submitted`,
        body: `File ${created.fileName} (${created.material}) queued for engineering review.`,
        type: 'QUOTE_UPDATE',
        linkUrl: '/custom-printing',
        vapid,
      });

      return reply.status(201).send({
        quote: {
          id: created.id,
          quoteNumber: created.quoteNumber,
          fileName: created.fileName,
          fileSizeBytes: created.fileSizeBytes,
          material: created.material,
          colorName: created.colorName,
          sizeLabel: created.sizeLabel,
          quantity: created.quantity,
          estimatedUnitInr: Math.round(created.estimatedUnitPaise / 100),
          estimatedTotalInr: Math.round(created.estimatedTotalPaise / 100),
          status: created.status,
          createdAt: created.createdAt.toISOString(),
        },
      });
    }
  );

  app.get('/api/v1/custom-prints/quotes/:quoteNumber', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { quoteNumber } = z.object({ quoteNumber: z.string().min(3) }).parse(request.params);
    const quote = await prisma.customPrintQuote.findFirst({
      where: { quoteNumber, userId: auth.userId, deletedAt: null },
    });
    if (!quote) {
      throw new AppError('Custom print quote not found', 404, 'QUOTE_NOT_FOUND');
    }

    return {
      quote: {
        id: quote.id,
        quoteNumber: quote.quoteNumber,
        fileName: quote.fileName,
        fileSizeBytes: quote.fileSizeBytes,
        material: quote.material,
        colorName: quote.colorName,
        sizeLabel: quote.sizeLabel,
        quantity: quote.quantity,
        estimatedUnitInr: Math.round(quote.estimatedUnitPaise / 100),
        estimatedTotalInr: Math.round(quote.estimatedTotalPaise / 100),
        status: quote.status,
        createdAt: quote.createdAt.toISOString(),
      },
    };
  });

  // Soft delete custom print quote
  app.delete('/api/v1/custom-prints/quotes/:quoteNumber', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { quoteNumber } = z.object({ quoteNumber: z.string().min(3) }).parse(request.params);
    const quote = await prisma.customPrintQuote.findFirst({
      where: { quoteNumber, userId: auth.userId, deletedAt: null },
    });
    if (!quote) {
      throw new AppError('Custom print quote not found', 404, 'QUOTE_NOT_FOUND');
    }
    await prisma.customPrintQuote.update({
      where: { id: quote.id },
      data: { deletedAt: new Date() },
    });
    return { softDeleted: true, quoteNumber: quote.quoteNumber };
  });
}
