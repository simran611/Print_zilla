import type { PrismaClient } from '@prisma/client';
import { AppError } from '../middleware/errorHandler.js';

export const ONE_MONTH_MS = 30 * 24 * 60 * 60 * 1000;

export async function recordTamperAttempt(params: {
  prisma: PrismaClient;
  userId?: string | null;
  ipAddress?: string;
  endpoint: string;
  reason: string;
}): Promise<never> {
  const { prisma, userId, ipAddress, endpoint, reason } = params;

  if (!userId) {
    await prisma.securityViolationLog.create({
      data: {
        userId: null,
        ipAddress: ipAddress?.slice(0, 80) ?? null,
        reason: reason.slice(0, 1000),
        endpoint: endpoint.slice(0, 255),
        strikeNumber: 1,
        actionTaken: 'REJECTED_ANONYMOUS_TAMPER',
      },
    });
    throw new AppError(
      'Unauthorized tampering attempt detected and rejected.',
      403,
      'TAMPER_DETECTED'
    );
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) {
    throw new AppError('Account not found', 401, 'UNAUTHORIZED');
  }

  const nextStrike = user.tamperStrikeCount + 1;
  const isPermanent = user.permanentlyBanned || nextStrike >= 2;
  const blockedUntil = isPermanent ? null : new Date(Date.now() + ONE_MONTH_MS);
  const actionTaken = isPermanent ? 'PERMANENTLY_BANNED' : 'BLOCKED_30_DAYS';

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        tamperStrikeCount: nextStrike,
        blockedUntil: isPermanent ? null : blockedUntil,
        permanentlyBanned: isPermanent,
        isActive: !isPermanent,
        banReason: reason.slice(0, 500),
      },
    });

    await tx.userSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await tx.securityViolationLog.create({
      data: {
        userId: user.id,
        ipAddress: ipAddress?.slice(0, 80) ?? null,
        reason: reason.slice(0, 1000),
        endpoint: endpoint.slice(0, 255),
        strikeNumber: nextStrike,
        actionTaken,
      },
    });

    await tx.notification.create({
      data: {
        userId: user.id,
        title: isPermanent
          ? 'Account Permanently Blocked'
          : 'Account Blocked for 30 Days',
        body: isPermanent
          ? 'Repeat inspect/modification tampering detected. Your account has been permanently blocked.'
          : 'Unauthorized inspect/modification tampering detected. Your account has been blocked for 1 month (30 days).',
        type: 'SECURITY_ALERT',
      },
    });
  });

  if (isPermanent) {
    throw new AppError(
      'Repeat tampering attempt detected. This account is now permanently blocked.',
      403,
      'ACCOUNT_PERMANENTLY_BANNED',
      { strikeNumber: nextStrike }
    );
  }

  throw new AppError(
    `Tampering attempt detected. Your account is blocked for 30 days (until ${blockedUntil!.toISOString()}). Another attempt will result in a permanent ban.`,
    403,
    'ACCOUNT_TEMPORARILY_BLOCKED',
    { blockedUntil: blockedUntil!.toISOString(), strikeNumber: nextStrike }
  );
}

/**
 * Checks whether a request body contains server-controlled or tampered fields
 * (prices, discounts, roles, ban flags, userId overrides) and triggers strike escalation.
 */
export async function rejectTamperedPayloadFields(params: {
  prisma: PrismaClient;
  userId?: string | null;
  ipAddress?: string;
  endpoint: string;
  body: unknown;
  forbiddenFields: string[];
}): Promise<void> {
  if (!params.body || typeof params.body !== 'object' || Array.isArray(params.body)) {
    return;
  }
  const obj = params.body as Record<string, unknown>;
  const found = params.forbiddenFields.filter((f) =>
    Object.prototype.hasOwnProperty.call(obj, f)
  );
  if (found.length > 0) {
    await recordTamperAttempt({
      prisma: params.prisma,
      userId: params.userId,
      ipAddress: params.ipAddress,
      endpoint: params.endpoint,
      reason: `Client attempted to inject restricted field(s): ${found.join(', ')}`,
    });
  }
}
