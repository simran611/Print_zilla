import type { PrismaClient } from '@prisma/client';
import * as webPush from 'web-push';

export interface VapidConfig {
  publicKey?: string;
  privateKey?: string;
  subject?: string;
}

export async function dispatchUserNotification(params: {
  prisma: PrismaClient;
  userId: string;
  title: string;
  body: string;
  type?: string;
  linkUrl?: string;
  vapid?: VapidConfig;
}): Promise<void> {
  const { prisma, userId, title, body, type = 'ORDER_UPDATE', linkUrl, vapid } = params;

  const notification = await prisma.notification.create({
    data: {
      userId,
      title: title.slice(0, 200),
      body,
      type: type.slice(0, 40),
      linkUrl: linkUrl?.slice(0, 300) ?? null,
    },
  });

  if (!vapid?.publicKey || !vapid?.privateKey) {
    return;
  }

  const subs = await prisma.pushSubscription.findMany({
    where: { userId, deletedAt: null },
  });
  if (subs.length === 0) return;

  webPush.setVapidDetails(
    vapid.subject || 'mailto:concierge@printzilla.in',
    vapid.publicKey,
    vapid.privateKey
  );

  const payload = JSON.stringify({
    id: notification.id,
    title: notification.title,
    body: notification.body,
    type: notification.type,
    url: notification.linkUrl ?? '/',
  });

  let pushedAny = false;
  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webPush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload,
          { TTL: 86_400 }
        );
        pushedAny = true;
      } catch (err) {
        const statusCode =
          err && typeof err === 'object' && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription.update({
            where: { id: sub.id },
            data: { deletedAt: new Date() },
          });
        }
      }
    })
  );

  if (pushedAny) {
    await prisma.notification.update({
      where: { id: notification.id },
      data: { pushedViaWebPush: true },
    });
  }
}
