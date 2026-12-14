export interface EmailGatewayConfig {
  resendApiKey?: string;
  emailFrom?: string;
  adminAlertWebhookUrl?: string;
}

export function isEmailGatewayConfigured(config?: EmailGatewayConfig): boolean {
  return Boolean(config?.resendApiKey?.trim());
}

export function isAdminWebhookConfigured(config?: EmailGatewayConfig): boolean {
  return Boolean(config?.adminAlertWebhookUrl?.trim());
}

export async function sendTransactionalEmail(params: {
  to?: string | null;
  subject: string;
  title: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  config?: EmailGatewayConfig;
}): Promise<{ sent: boolean; provider: 'resend' | 'disabled' }> {
  const to = params.to?.trim();
  const apiKey = params.config?.resendApiKey?.trim();
  if (!to || !apiKey) {
    return { sent: false, provider: 'disabled' };
  }

  const from = params.config?.emailFrom?.trim() || 'Print Zilla <orders@printzilla.in>';
  const safeCta = params.ctaUrl
    ? `<p style="margin:20px 0"><a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background:#111111;color:#EAD28B;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700">${escapeHtml(params.ctaLabel ?? 'View Order')}</a></p>`
    : '';

  const html = `
    <div style="font-family:Inter,system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#FAF9F6;border:1px solid #E6E2D8;border-radius:12px;color:#111111">
      <div style="font-size:12px;font-weight:800;letter-spacing:0.15em;color:#9E7722;text-transform:uppercase">Print Zilla Atelier</div>
      <h2 style="margin:10px 0 8px;font-size:18px">${escapeHtml(params.title)}</h2>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#3F3F46">${escapeHtml(params.body)}</p>
      ${safeCta}
      <hr style="border:none;border-top:1px solid #E6E2D8;margin:20px 0" />
      <p style="margin:0;font-size:11px;color:#71717A">Precision 50-Micron 3D Prints • Print Zilla Studio</p>
    </div>
  `.trim();

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: params.subject.slice(0, 180),
        html,
        text: `${params.title}\n\n${params.body}${params.ctaUrl ? `\n\n${params.ctaUrl}` : ''}`,
      }),
    });
    return { sent: res.ok, provider: 'resend' };
  } catch {
    return { sent: false, provider: 'resend' };
  }
}

export async function sendAdminAlertWebhook(params: {
  webhookUrl?: string;
  title: string;
  message: string;
}): Promise<{ sent: boolean }> {
  const url = params.webhookUrl?.trim();
  if (!url) return { sent: false };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: `*${params.title}*\n${params.message}`,
        content: `**${params.title}**\n${params.message}`,
        title: params.title,
        message: params.message,
        timestamp: new Date().toISOString(),
      }),
    });
    return { sent: res.ok };
  } catch {
    return { sent: false };
  }
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
