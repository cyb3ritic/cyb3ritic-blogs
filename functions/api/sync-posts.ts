import { json, requireBearerSecret } from "../_lib/http";
import type { Env } from "../_lib/types";

interface SyncPostInput {
  id: string;
  slug: string;
  title: string;
  description?: string;
  url: string;
  category?: string;
  tags?: string[];
  imageUrl?: string;
  publishedAt: string;
  contentHash?: string;
}

interface SyncPostsBody {
  posts?: SyncPostInput[];
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authErr = requireBearerSecret(context.request, context.env);
  if (authErr) return authErr;

  let body: SyncPostsBody;
  try {
    body = await context.request.json<SyncPostsBody>();
  } catch {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
  }

  if (!Array.isArray(body.posts) || body.posts.length === 0) {
    return json({ ok: false, error: "posts array is required" }, 400);
  }

  const existingRows = await context.env.DB.prepare("SELECT id FROM posts").all<{
    id: string;
  }>();
  const existingIds = new Set((existingRows.results ?? []).map((r) => r.id));
  const newPostIds = body.posts
    .filter((post) => !existingIds.has(post.id))
    .map((post) => post.id);

  const stmt = context.env.DB.prepare(
    `INSERT INTO posts (id, slug, title, description, url, category, tags, image_url, published_at, content_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       slug = excluded.slug,
       title = excluded.title,
       description = excluded.description,
       url = excluded.url,
       category = excluded.category,
       tags = excluded.tags,
       image_url = excluded.image_url,
       published_at = excluded.published_at,
       content_hash = excluded.content_hash,
       updated_at = CURRENT_TIMESTAMP`
  );

  const batch = body.posts.map((post) =>
    stmt.bind(
      post.id,
      post.slug,
      post.title,
      post.description ?? "",
      post.url,
      post.category ?? "",
      JSON.stringify(post.tags ?? []),
      post.imageUrl ?? "",
      post.publishedAt,
      post.contentHash ?? ""
    )
  );

  await context.env.DB.batch(batch);
  return json({ ok: true, synced: body.posts.length, newPostIds });
};
