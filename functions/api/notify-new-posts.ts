import { sendPostNotificationEmail } from "../_lib/email";
import { json, requireBearerSecret } from "../_lib/http";
import type { Env } from "../_lib/types";

interface NotifyBody {
  postId?: string;
  limit?: number;
}

interface PendingNotificationRow {
  post_id: string;
  post_title: string;
  post_description: string;
  post_url: string;
  post_image_url: string;
  subscriber_id: string;
  subscriber_email: string;
  subscriber_name: string;
  unsubscribe_token: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authErr = requireBearerSecret(context.request, context.env);
  if (authErr) return authErr;

  let body: NotifyBody = {};
  try {
    const raw = await context.request.text();
    if (raw.trim()) {
      body = JSON.parse(raw) as NotifyBody;
    }
  } catch {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
  }

  const rawLimit = Number(body.limit ?? 40);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), 50)
    : 40;
  const postId = body.postId?.trim();

  const query = postId
    ? context.env.DB.prepare(
        `SELECT
           p.id AS post_id,
           p.title AS post_title,
           p.description AS post_description,
           p.url AS post_url,
           p.image_url AS post_image_url,
           s.id AS subscriber_id,
           s.email AS subscriber_email,
           s.name AS subscriber_name,
           s.unsubscribe_token AS unsubscribe_token
         FROM posts p
         CROSS JOIN subscribers s
         LEFT JOIN notifications n
           ON n.post_id = p.id AND n.subscriber_id = s.id
         WHERE p.id = ?
           AND s.status = 'active'
           AND n.id IS NULL
         ORDER BY p.published_at DESC
         LIMIT ?`
      ).bind(postId, limit)
    : context.env.DB.prepare(
        `SELECT
           p.id AS post_id,
           p.title AS post_title,
           p.description AS post_description,
           p.url AS post_url,
           p.image_url AS post_image_url,
           s.id AS subscriber_id,
           s.email AS subscriber_email,
           s.name AS subscriber_name,
           s.unsubscribe_token AS unsubscribe_token
         FROM posts p
         CROSS JOIN subscribers s
         LEFT JOIN notifications n
           ON n.post_id = p.id AND n.subscriber_id = s.id
         WHERE s.status = 'active'
           AND n.id IS NULL
         ORDER BY p.published_at DESC
         LIMIT ?`
      ).bind(limit);

  const result = await query.all<PendingNotificationRow>();
  const pending = result.results ?? [];

  if (!context.env.RESEND_API_KEY) {
    return json({
      ok: true,
      attempted: 0,
      pendingCount: pending.length,
      sent: 0,
      failed: 0,
      note: "RESEND_API_KEY is not configured.",
    });
  }

  const blogUrl = (context.env.BLOG_URL ?? "https://blog.samipshah.com.np").replace(
    /\/+$/,
    ""
  );

  let sent = 0;
  let failed = 0;

  const insertStmt = context.env.DB.prepare(
    `INSERT OR IGNORE INTO notifications (id, post_id, subscriber_id, status, provider_id)
     VALUES (?, ?, ?, ?, ?)`
  );

  const logStatements: D1PreparedStatement[] = [];

  for (const row of pending) {
    const unsubscribeUrl = `${blogUrl}/api/unsubscribe?token=${row.unsubscribe_token}`;
    const res = await sendPostNotificationEmail(context.env, {
      to: row.subscriber_email,
      name: row.subscriber_name || undefined,
      post: {
        title: row.post_title,
        description: row.post_description,
        url: row.post_url,
        imageUrl: row.post_image_url || undefined,
      },
      unsubscribeUrl,
    });

    if (res.ok) {
      sent++;
      logStatements.push(
        insertStmt.bind(
          crypto.randomUUID(),
          row.post_id,
          row.subscriber_id,
          "sent",
          res.id ?? ""
        )
      );
    } else {
      failed++;
      console.error(
        `Failed to notify ${row.subscriber_email} for ${row.post_id}:`,
        res.error
      );
      logStatements.push(
        insertStmt.bind(
          crypto.randomUUID(),
          row.post_id,
          row.subscriber_id,
          "failed",
          ""
        )
      );
    }
  }

  if (logStatements.length > 0) {
    await context.env.DB.batch(logStatements);
  }

  return json({
    ok: true,
    attempted: pending.length,
    sent,
    failed,
  });
};
