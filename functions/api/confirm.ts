import { html, renderStatusPage } from "../_lib/http";
import type { Env, SubscriberRow } from "../_lib/types";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const token = url.searchParams.get("token")?.trim();
  const blogUrl = context.env.BLOG_URL ?? "https://blog.samipshah.com.np";

  if (!token) {
    return html(
      renderStatusPage({
        title: "Invalid Confirmation Link",
        heading: "Invalid confirmation link",
        message: "The confirmation token is missing.",
        linkHref: blogUrl,
        linkLabel: "Go to Blog",
      }),
      400
    );
  }

  const subscriber = await context.env.DB.prepare(
    "SELECT id FROM subscribers WHERE confirm_token = ?"
  )
    .bind(token)
    .first<Pick<SubscriberRow, "id">>();

  if (!subscriber) {
    return html(
      renderStatusPage({
        title: "Link Expired",
        heading: "Confirmation link expired or invalid",
        message:
          "This confirmation link is invalid or has already been used.",
        linkHref: blogUrl,
        linkLabel: "Go to Blog",
      }),
      400
    );
  }

  await context.env.DB.prepare(
    `UPDATE subscribers
     SET status = 'active',
         confirm_token = NULL,
         confirmed_at = COALESCE(confirmed_at, CURRENT_TIMESTAMP),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`
  )
    .bind(subscriber.id)
    .run();

  return html(
    renderStatusPage({
      title: "Subscription Confirmed",
      heading: "You're subscribed!",
      message:
        "Thanks for confirming your email. You'll be notified whenever a new writeup is published.",
      linkHref: blogUrl,
      linkLabel: "Read Latest Writeups",
    })
  );
};
