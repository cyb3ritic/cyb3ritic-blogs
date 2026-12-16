import { escapeHtml } from "./crypto";
import type { Env } from "./types";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const DEFAULT_FROM = "Cyb3ritic <newsletter@samipshah.com.np>";

interface SendEmailResult {
  ok: boolean;
  id?: string;
  error?: string;
}

async function sendResendEmail(
  env: Env,
  payload: {
    to: string;
    subject: string;
    html: string;
    text: string;
    headers?: Record<string, string>;
  }
): Promise<SendEmailResult> {
  if (!env.RESEND_API_KEY) {
    return { ok: false, error: "RESEND_API_KEY is not configured" };
  }

  const res = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM || DEFAULT_FROM,
      to: [payload.to],
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
      headers: payload.headers,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return { ok: false, error: `Resend ${res.status}: ${errText}` };
  }

  const data = (await res.json()) as { id?: string };
  return { ok: true, id: data.id };
}

export async function sendConfirmEmail(
  env: Env,
  opts: { to: string; name?: string; confirmUrl: string }
): Promise<SendEmailResult> {
  const greeting = opts.name ? `Hi ${escapeHtml(opts.name)},` : "Hi there,";
  const safeUrl = escapeHtml(opts.confirmUrl);

  const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#0b0f17;color:#e2e8f0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
  <div style="max-width:540px;margin:0 auto;background:#111827;border:1px solid #1f2937;border-radius:12px;padding:28px;">
    <h2 style="margin:0 0 12px;color:#34d399;">Confirm your subscription</h2>
    <p style="line-height:1.6;color:#cbd5e1;">${greeting}</p>
    <p style="line-height:1.6;color:#cbd5e1;">
      Thanks for subscribing to <strong>Cyb3ritic</strong> writeups and security research. Click the button below to confirm your email address:
    </p>
    <p style="margin:24px 0;">
      <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#10b981;color:#06281e;font-weight:700;text-decoration:none;border-radius:8px;">
        Confirm Subscription
      </a>
    </p>
    <p style="font-size:13px;color:#94a3b8;line-height:1.5;">
      If you didn't request this, you can safely ignore this email.
    </p>
  </div>
</body>
</html>`;

  const text = `${opts.name ? `Hi ${opts.name},` : "Hi there,"}\n\nThanks for subscribing to Cyb3ritic writeups.\nConfirm your email here:\n${opts.confirmUrl}\n\nIf you didn't request this, you can ignore this email.`;

  return sendResendEmail(env, {
    to: opts.to,
    subject: "Confirm your subscription to Cyb3ritic",
    html,
    text,
  });
}

export async function sendPostNotificationEmail(
  env: Env,
  opts: {
    to: string;
    name?: string;
    post: {
      title: string;
      description: string;
      url: string;
      imageUrl?: string;
    };
    unsubscribeUrl: string;
  }
): Promise<SendEmailResult> {
  const safeTitle = escapeHtml(opts.post.title);
  const safeDesc = escapeHtml(opts.post.description || "A new writeup has just been published on Cyb3ritic.");
  const safePostUrl = escapeHtml(opts.post.url);
  const safeUnsubUrl = escapeHtml(opts.unsubscribeUrl);
  const imageBlock = opts.post.imageUrl
    ? `<img src="${escapeHtml(opts.post.imageUrl)}" alt="${safeTitle}" style="width:100%;max-height:240px;object-fit:cover;border-radius:8px;margin-bottom:16px;" />`
    : "";

  const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#0b0f17;color:#e2e8f0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;background:#111827;border:1px solid #1f2937;border-radius:12px;padding:28px;">
    <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#34d399;">New Writeup Published</p>
    <h2 style="margin:0 0 16px;color:#f8fafc;">${safeTitle}</h2>
    ${imageBlock}
    <p style="line-height:1.6;color:#cbd5e1;margin:0 0 24px;">${safeDesc}</p>
    <p style="margin:0 0 28px;">
      <a href="${safePostUrl}" style="display:inline-block;padding:12px 20px;background:#10b981;color:#06281e;font-weight:700;text-decoration:none;border-radius:8px;">
        Read Writeup →
      </a>
    </p>
    <hr style="border:none;border-top:1px solid #1f2937;margin:20px 0;" />
    <p style="font-size:12px;color:#94a3b8;margin:0;">
      You are receiving this because you subscribed to Cyb3ritic.
      <a href="${safeUnsubUrl}" style="color:#34d399;">Unsubscribe</a>
    </p>
  </div>
</body>
</html>`;

  const text = `New Writeup: ${opts.post.title}\n\n${opts.post.description || ""}\n\nRead here: ${opts.post.url}\n\nUnsubscribe: ${opts.unsubscribeUrl}`;

  return sendResendEmail(env, {
    to: opts.to,
    subject: `New Writeup: ${opts.post.title}`,
    html,
    text,
    headers: {
      "List-Unsubscribe": `<${opts.unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });
}
