import { AppError } from '../middleware/errorHandler.js';

export interface SmsConfig {
  provider: 'console' | 'twilio' | 'msg91' | 'fast2sms';
  twilioAccountSid?: string;
  twilioAuthToken?: string;
  twilioFromNumber?: string;
  fast2smsApiKey?: string;
  msg91AuthKey?: string;
  msg91TemplateId?: string;
}

export async function dispatchOtpSms(params: {
  phone: string;
  otp: string;
  sms: SmsConfig;
}): Promise<{ deliveryMode: 'sms' | 'demo' }> {
  const { phone, otp, sms } = params;

  if (sms.provider === 'twilio') {
    const sid = sms.twilioAccountSid?.trim();
    const token = sms.twilioAuthToken?.trim();
    const from = sms.twilioFromNumber?.trim();
    if (!sid || !token || !from) {
      throw new AppError(
        'Twilio SMS is selected but TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM_NUMBER are missing.',
        503,
        'SMS_GATEWAY_NOT_CONFIGURED'
      );
    }

    const form = new URLSearchParams({
      To: phone,
      From: from,
      Body: `Your Print Zilla verification code is ${otp}. Valid for 5 minutes.`,
    });
    const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      }
    );
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new AppError(
        `Failed to send SMS via Twilio (${res.status}): ${detail.slice(0, 180)}`,
        502,
        'SMS_DELIVERY_FAILED'
      );
    }
    return { deliveryMode: 'sms' };
  }

  if (sms.provider === 'fast2sms') {
    const apiKey = sms.fast2smsApiKey?.trim();
    if (!apiKey) {
      throw new AppError(
        'Fast2SMS is selected but FAST2SMS_API_KEY is missing.',
        503,
        'SMS_GATEWAY_NOT_CONFIGURED'
      );
    }
    const localDigits = phone.replace(/^\+91/, '').replace(/\D/g, '');
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'otp',
        variables_values: otp,
        numbers: localDigits,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new AppError(
        `Failed to send SMS via Fast2SMS (${res.status}): ${detail.slice(0, 180)}`,
        502,
        'SMS_DELIVERY_FAILED'
      );
    }
    return { deliveryMode: 'sms' };
  }

  if (sms.provider === 'msg91') {
    const authKey = sms.msg91AuthKey?.trim();
    const templateId = sms.msg91TemplateId?.trim();
    if (!authKey || !templateId) {
      throw new AppError(
        'MSG91 is selected but MSG91_AUTH_KEY / MSG91_TEMPLATE_ID are missing.',
        503,
        'SMS_GATEWAY_NOT_CONFIGURED'
      );
    }
    const mobile = phone.replace(/^\+/, '');
    const res = await fetch(
      `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(templateId)}&mobile=${encodeURIComponent(mobile)}&otp=${encodeURIComponent(otp)}`,
      {
        method: 'POST',
        headers: {
          authkey: authKey,
          'Content-Type': 'application/json',
        },
      }
    );
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new AppError(
        `Failed to send SMS via MSG91 (${res.status}): ${detail.slice(0, 180)}`,
        502,
        'SMS_DELIVERY_FAILED'
      );
    }
    return { deliveryMode: 'sms' };
  }

  return { deliveryMode: 'demo' };
}

export function isSmsGatewayConfigured(sms?: SmsConfig): boolean {
  if (!sms || sms.provider === 'console') return false;
  if (sms.provider === 'twilio') {
    return Boolean(
      sms.twilioAccountSid?.trim() && sms.twilioAuthToken?.trim() && sms.twilioFromNumber?.trim()
    );
  }
  if (sms.provider === 'fast2sms') {
    return Boolean(sms.fast2smsApiKey?.trim());
  }
  if (sms.provider === 'msg91') {
    return Boolean(sms.msg91AuthKey?.trim() && sms.msg91TemplateId?.trim());
  }
  return false;
}

/**
 * Sends a non-blocking transactional order/alert SMS if an external SMS gateway is configured.
 * Falls back cleanly to a no-op when SMS_PROVIDER=console.
 */
export async function sendTransactionalSms(params: {
  phone?: string | null;
  message: string;
  sms?: SmsConfig;
}): Promise<{ sent: boolean; provider: string }> {
  const { phone, message, sms } = params;
  if (!phone || !sms || !isSmsGatewayConfigured(sms)) {
    return { sent: false, provider: sms?.provider ?? 'console' };
  }

  try {
    if (sms.provider === 'twilio') {
      const sid = sms.twilioAccountSid!.trim();
      const token = sms.twilioAuthToken!.trim();
      const from = sms.twilioFromNumber!.trim();
      const form = new URLSearchParams({
        To: phone,
        From: from,
        Body: message.slice(0, 320),
      });
      const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );
      return { sent: res.ok, provider: 'twilio' };
    }

    if (sms.provider === 'fast2sms') {
      const localDigits = phone.replace(/^\+91/, '').replace(/\D/g, '');
      if (localDigits.length < 10) return { sent: false, provider: 'fast2sms' };
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: sms.fast2smsApiKey!.trim(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'q',
          message: message.slice(0, 300),
          numbers: localDigits,
        }),
      });
      return { sent: res.ok, provider: 'fast2sms' };
    }
  } catch {
    return { sent: false, provider: sms.provider };
  }

  return { sent: false, provider: sms.provider };
}
