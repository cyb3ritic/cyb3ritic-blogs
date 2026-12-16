import { isValidEmail, normalizeEmail, randomToken } from "../_lib/crypto";
import { sendConfirmEmail } from "../_lib/email";
import { json } from "../_lib/http";
import { verifyTurnstile } from "../_lib/turnstile";
import type { Env, SubscriberRow } from "../_lib/types";

interface SubscribeBody {
  email?: string;
  name?: string;
  source?: string;
  turnstileToken?: string;
  "cf-turnstile-response"?: string;
}

const GENERIC_SUCCESS_MESSAGE =
  "Check your inbox to confirm your subscription.";

export const onRequestPost: PagesFunction<Env> = async (context) => {
  let body: SubscribeBody;
  try {
    body = await context.request.json<SubscribeBody>();
  } catch {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
  }

  if (context.env.TURNSTILE_SECRET_KEY) {
    const token =
      body.turnstileToken?.trim() ||
      body["cf-turnstile-response"]?.trim() ||
      "";
    if (!token) {
      return json(
        { ok: false, error: "Please complete the verification challenge." },
        400
      );
    }
    const remoteIp = context.request.headers.get("CF-Connecting-IP");
    const check = await verifyTurnstile(
      token,
      remoteIp,
      context.env.TURNSTILE_SECRET_KEY
    );
    if (!check.ok) {
      return json(
        { ok: false, error: "Verification failed. Please try again." },
        400
      );
    }
  }

  const email = normalizeEmail(body.email ?? "");
  if (!isValidEmail(email)) {
    return json({ ok: false, error: "Please enter a valid email address." }, 400);
  }

  const name = (body.name ?? "").trim().slice(0, 120);
  const source = body.source === "blog" ? "blog" : "portfolio";

  const existing = await context.env.DB.prepare(
    "SELECT id, status, unsubscribe_token FROM subscribers WHERE email = ?"
  )
    .bind(email)
    .first<Pick<SubscriberRow, "id" | "status" | "unsubscribe_token">>();

  // Avoid leaking whether an address is already subscribed
  if (existing?.status === "active") {
    return json({ ok: true, message: GENERIC_SUCCESS_MESSAGE });
  }

  const confirmToken = randomToken();
  const unsubscribeToken = existing?.unsubscribe_token ?? randomToken();
  const id = existing?.id ?? crypto.randomUUID();

  if (existing) {
    await context.env.DB.prepare(
      `UPDATE subscribers
       SET name = ?, status = 'pending', confirm_token = ?, source = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    )
      .bind(name, confirmToken, source, id)
      .run();
  } else {
    await context.env.DB.prepare(
      `INSERT INTO subscribers (id, email, name, status, confirm_token, unsubscribe_token, source)
       VALUES (?, ?, ?, 'pending', ?, ?, ?)`
    )
      .bind(id, email, name, confirmToken, unsubscribeToken, source)
      .run();
  }

  const blogUrl = (context.env.BLOG_URL ?? "https://blog.samipshah.com.np").replace(
    /\/+$/,
    ""
  );
  const confirmUrl = `${blogUrl}/api/confirm?token=${confirmToken}`;

  if (context.env.RESEND_API_KEY) {
    const emailRes = await sendConfirmEmail(context.env, {
      to: email,
      name: name || undefined,
      confirmUrl,
    });
    if (!emailRes.ok) {
      console.error("Resend confirm email failed:", emailRes.error);
      return json(
        { ok: false, error: "Unable to send confirmation email right now. Please try again." },
        502
      );
    }
  } else {
    console.log(`[Dev] Confirm subscription for ${email}: ${confirmUrl}`);
  }

  return json({ ok: true, message: GENERIC_SUCCESS_MESSAGE });
};
