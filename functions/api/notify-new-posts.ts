import { json, requireBearerSecret } from "../_lib/http";
import type { Env } from "../_lib/types";

interface PendingNotificationRow {
  post_id: string;
  post_title: string;
  post_url: string;
  subscriber_id: string;
  subscriber_email: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authErr = requireBearerSecret(context.request, context.env);
  if (authErr) return authErr;

  const result = await context.env.DB.prepare(
    `SELECT
       p.id AS post_id,
       p.title AS post_title,
       p.url AS post_url,
       s.id AS subscriber_id,
       s.email AS subscriber_email
     FROM posts p
     CROSS JOIN subscribers s
     LEFT JOIN notifications n
       ON n.post_id = p.id AND n.subscriber_id = s.id
     WHERE s.status = 'active'
       AND n.id IS NULL
     ORDER BY p.published_at DESC`
  ).all<PendingNotificationRow>();

  const pending = result.results ?? [];

  if (!context.env.RESEND_API_KEY) {
    return json({
      ok: true,
      pendingCount: pending.length,
      sent: 0,
      note: "RESEND_API_KEY is not configured yet (email sending is wired in Phase 2).",
    });
  }

  return json({
    ok: true,
    pendingCount: pending.length,
    sent: 0,
  });
};
