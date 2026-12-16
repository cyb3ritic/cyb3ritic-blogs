import { json } from "../_lib/http";
import type { Env, PostRow } from "../_lib/types";

function parseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const rawLimit = Number(url.searchParams.get("limit") ?? "10");
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), 50)
    : 10;
  const category = url.searchParams.get("category")?.trim();

  const query = category
    ? context.env.DB.prepare(
        `SELECT id, slug, title, description, url, category, tags, image_url, published_at
         FROM posts
         WHERE category = ?
         ORDER BY published_at DESC
         LIMIT ?`
      ).bind(category, limit)
    : context.env.DB.prepare(
        `SELECT id, slug, title, description, url, category, tags, image_url, published_at
         FROM posts
         ORDER BY published_at DESC
         LIMIT ?`
      ).bind(limit);

  const result = await query.all<PostRow>();
  const posts = (result.results ?? []).map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    url: row.url,
    category: row.category,
    tags: parseTags(row.tags),
    imageUrl: row.image_url,
    publishedAt: row.published_at,
  }));

  return json({ ok: true, posts });
};
