import type { PrismaClient } from '@prisma/client';
import * as webPush from 'web-push';
import type { AppEnv } from '../config/env.js';
import {
  sendAdminAlertWebhook,
  sendTransactionalEmail,
  type EmailGatewayConfig,
} from './notificationGateway.js';
import { sendTransactionalSms, type SmsConfig } from './smsService.js';

export interface VapidConfig {
  publicKey?: string;
  privateKey?: string;
  subject?: string;
}

export interface NotificationGatewayConfig {
  vapid?: VapidConfig;
  sms?: SmsConfig;
  email?: EmailGatewayConfig;
  storefrontBaseUrl?: string;
}

export function buildNotificationGatewayFromEnv(env: AppEnv): NotificationGatewayConfig {
  const firstOrigin = env.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .find(Boolean);
  return {
    vapid: {
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
      subject: env.VAPID_SUBJECT,
    },
    sms: {
      provider: env.SMS_PROVIDER,
      twilioAccountSid: env.TWILIO_ACCOUNT_SID,
      twilioAuthToken: env.TWILIO_AUTH_TOKEN,
      twilioFromNumber: env.TWILIO_FROM_NUMBER,
      fast2smsApiKey: env.FAST2SMS_API_KEY,
      msg91AuthKey: env.MSG91_AUTH_KEY,
      msg91TemplateId: env.MSG91_TEMPLATE_ID,
    },
    email: {
      resendApiKey: env.RESEND_API_KEY,
      emailFrom: env.EMAIL_FROM,
      adminAlertWebhookUrl: env.ADMIN_ALERT_WEBHOOK_URL,
    },
    storefrontBaseUrl: firstOrigin || 'https://print-zilla.vercel.app',
  };
}

export async function dispatchUserNotification(params: {
  prisma: PrismaClient;
  userId: string;
  title: string;
  body: string;
  type?: string;
  linkUrl?: string;
  vapid?: VapidConfig;
  gateway?: NotificationGatewayConfig;
  sendSms?: boolean;
  sendEmail?: boolean;
}): Promise<void> {
  const {
    prisma,
    userId,
    title,
    body,
    type = 'ORDER_UPDATE',
    linkUrl,
    vapid: directVapid,
    gateway,
    sendSms = false,
    sendEmail = false,
  } = params;
  const vapid = gateway?.vapid ?? directVapid;

  const notification = await prisma.notification.create({
    data: {
      userId,
      title: title.slice(0, 200),
      body,
      type: type.slice(0, 40),
      linkUrl: linkUrl?.slice(0, 300) ?? null,
    },
  });

  const externalTasks: Promise<unknown>[] = [];

  if (vapid?.publicKey && vapid?.privateKey) {
    externalTasks.push(
      (async () => {
        const subs = await prisma.pushSubscription.findMany({
          where: { userId, deletedAt: null },
        });
        if (subs.length === 0) return;

        webPush.setVapidDetails(
          vapid.subject || 'mailto:concierge@printzilla.in',
          vapid.publicKey!,
          vapid.privateKey!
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
      })()
    );
  }

  if ((sendSms || sendEmail) && (gateway?.sms || gateway?.email)) {
    externalTasks.push(
      (async () => {
        const user = await prisma.user.findUnique({
          where: { id: userId },
          select: { phone: true, email: true },
        });
        if (!user) return;
        const baseUrl = (gateway?.storefrontBaseUrl ?? '').replace(/\/+$/, '');
        const ctaUrl =
          baseUrl && linkUrl ? `${baseUrl}${linkUrl.startsWith('/') ? linkUrl : `/${linkUrl}`}` : undefined;

        await Promise.allSettled([
          sendSms && user.phone
            ? sendTransactionalSms({
                phone: user.phone,
                message: `${title} - ${body}`,
                sms: gateway?.sms,
              })
            : Promise.resolve(),
          sendEmail && user.email
            ? sendTransactionalEmail({
                to: user.email,
                subject: title,
                title,
                body,
                ctaUrl,
                config: gateway?.email,
              })
            : Promise.resolve(),
        ]);
      })()
    );
  }

  if (externalTasks.length > 0) {
    await Promise.allSettled(externalTasks);
  }
}

export async function notifyStudioAdmins(params: {
  prisma: PrismaClient;
  title: string;
  body: string;
  type?: string;
  linkUrl?: string;
  gateway?: NotificationGatewayConfig;
}): Promise<void> {
  const { prisma, title, body, type = 'ADMIN_ALERT', linkUrl = '/adminlim067', gateway } = params;

  const tasks: Promise<unknown>[] = [];

  if (gateway?.email?.adminAlertWebhookUrl) {
    tasks.push(
      sendAdminAlertWebhook({
        webhookUrl: gateway.email.adminAlertWebhookUrl,
        title,
        message: body,
      })
    );
  }

  tasks.push(
    (async () => {
      const [settings, staffUsers] = await Promise.all([
        prisma.storeSetting?.findUnique?.({
          where: { id: 'default' },
          select: { orderAlertEmail: true },
        }) ?? Promise.resolve(null),
        prisma.user?.findMany?.({
          where: { role: { in: ['ADMIN', 'SUPER_ADMIN'] }, deletedAt: null },
          select: { id: true },
          take: 10,
        }) ?? Promise.resolve([]),
      ]);

      const subTasks: Promise<unknown>[] = staffUsers.map((staff) =>
        dispatchUserNotification({
          prisma,
          userId: staff.id,
          title,
          body,
          type,
          linkUrl,
          gateway,
        }).catch(() => {})
      );

      if (settings?.orderAlertEmail && gateway?.email?.resendApiKey) {
        const baseUrl = (gateway.storefrontBaseUrl ?? '').replace(/\/+$/, '');
        subTasks.push(
          sendTransactionalEmail({
            to: settings.orderAlertEmail,
            subject: `[Print Zilla Admin] ${title}`,
            title,
            body,
            ctaLabel: 'Open Admin Studio',
            ctaUrl: baseUrl ? `${baseUrl}${linkUrl}` : undefined,
            config: gateway.email,
          })
        );
      }

      await Promise.allSettled(subTasks);
    })().catch(() => {})
  );

  await Promise.allSettled(tasks);
}
