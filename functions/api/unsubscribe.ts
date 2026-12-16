import { html, renderStatusPage } from "../_lib/http";
import type { Env, SubscriberRow } from "../_lib/types";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const token = url.searchParams.get("token")?.trim();
  const blogUrl = context.env.BLOG_URL ?? "https://blog.samipshah.com.np";

  if (!token) {
    return html(
      renderStatusPage({
        title: "Invalid Unsubscribe Link",
        heading: "Invalid unsubscribe link",
        message: "The unsubscribe token is missing.",
        linkHref: blogUrl,
        linkLabel: "Go to Blog",
      }),
      400
    );
  }

  const subscriber = await context.env.DB.prepare(
    "SELECT id FROM subscribers WHERE unsubscribe_token = ?"
  )
    .bind(token)
    .first<Pick<SubscriberRow, "id">>();

  if (!subscriber) {
    return html(
      renderStatusPage({
        title: "Invalid Unsubscribe Link",
        heading: "Unsubscribe link not found",
        message: "We could not find a matching subscription for this link.",
        linkHref: blogUrl,
        linkLabel: "Go to Blog",
      }),
      400
    );
  }

  await context.env.DB.prepare(
    `UPDATE subscribers
     SET status = 'unsubscribed',
         confirm_token = NULL,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`
  )
    .bind(subscriber.id)
    .run();

  return html(
    renderStatusPage({
      title: "Unsubscribed",
      heading: "You have been unsubscribed",
      message:
        "You will no longer receive email notifications for new blog posts.",
      linkHref: blogUrl,
      linkLabel: "Visit Blog",
    })
  );
};
