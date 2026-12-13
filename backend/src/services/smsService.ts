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
