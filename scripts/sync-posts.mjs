import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const POSTS_DIR = path.join(ROOT, "src", "content", "posts");
const DEV_VARS_PATH = path.join(ROOT, ".dev.vars");

function loadDevVars() {
  if (!fs.existsSync(DEV_VARS_PATH)) return;
  const lines = fs.readFileSync(DEV_VARS_PATH, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function walkMarkdownFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkMarkdownFiles(fullPath));
    } else if (entry.isFile() && /\.(md|mdx)$/i.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

function unquote(value) {
  const v = value.trim();
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    return v.slice(1, -1);
  }
  return v;
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};

  const data = {};
  const lines = match[1].split(/\r?\n/);
  let currentListKey = null;

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith("#")) continue;

    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch && currentListKey) {
      if (!Array.isArray(data[currentListKey])) data[currentListKey] = [];
      data[currentListKey].push(unquote(listMatch[1]));
      continue;
    }

    const kvMatch = line.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
    if (!kvMatch) continue;

    const key = kvMatch[1];
    const rawVal = kvMatch[2].trim();
    currentListKey = null;

    if (rawVal === "") {
      data[key] = [];
      currentListKey = key;
    } else if (rawVal.startsWith("[") && rawVal.endsWith("]")) {
      const inner = rawVal.slice(1, -1).trim();
      data[key] = inner
        ? inner.split(",").map((item) => unquote(item)).filter(Boolean)
        : [];
    } else if (rawVal === "true" || rawVal === "false") {
      data[key] = rawVal === "true";
    } else {
      data[key] = unquote(rawVal);
    }
  }

  return data;
}

function collectPosts(blogBaseUrl) {
  const files = walkMarkdownFiles(POSTS_DIR);
  const posts = [];

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const fm = parseFrontmatter(raw);
    if (fm.draft === true) continue;
    if (!fm.title || !fm.published) continue;

    const relPath = path
      .relative(POSTS_DIR, filePath)
      .replace(/\\/g, "/")
      .replace(/\.(md|mdx)$/i, "");
    const slug = relPath.toLowerCase();
    const publishedDate = new Date(fm.published);
    const publishedAt = Number.isNaN(publishedDate.getTime())
      ? String(fm.published)
      : publishedDate.toISOString();

    let imageUrl = typeof fm.image === "string" ? fm.image.trim() : "";
    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
      imageUrl = `${blogBaseUrl}/${imageUrl.replace(/^\/+/, "")}`;
    }

    const contentHash = crypto.createHash("sha256").update(raw).digest("hex");

    posts.push({
      id: slug,
      slug,
      title: String(fm.title),
      description: typeof fm.description === "string" ? fm.description : "",
      url: `${blogBaseUrl}/posts/${slug}/`,
      category: typeof fm.category === "string" ? fm.category : "",
      tags: Array.isArray(fm.tags) ? fm.tags.map(String) : [],
      imageUrl,
      publishedAt,
      contentHash,
    });
  }

  posts.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return posts;
}

async function main() {
  loadDevVars();

  const args = new Set(process.argv.slice(2));
  const dryRun = args.has("--dry-run");
  const shouldNotify = args.has("--notify");

  const blogBaseUrl = (
    process.env.BLOG_API_URL || "https://blog.samipshah.com.np"
  ).replace(/\/+$/, "");
  const posts = collectPosts(blogBaseUrl);

  console.log(`Found ${posts.length} published post(s).`);
  if (dryRun) {
    console.log(JSON.stringify(posts.slice(0, 3), null, 2));
    return;
  }

  const syncSecret = process.env.SYNC_SECRET;
  if (!syncSecret) {
    console.error("Missing SYNC_SECRET environment variable.");
    process.exit(1);
  }

  const syncRes = await fetch(`${blogBaseUrl}/api/sync-posts`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${syncSecret}`,
    },
    body: JSON.stringify({ posts }),
  });

  const syncJson = await syncRes.json().catch(() => ({}));
  if (!syncRes.ok || !syncJson.ok) {
    console.error("Sync failed:", syncRes.status, syncJson);
    process.exit(1);
  }

  console.log("Sync result:", syncJson);

  const newPostIds = Array.isArray(syncJson.newPostIds)
    ? syncJson.newPostIds
    : [];

  if (!shouldNotify || newPostIds.length === 0) {
    if (shouldNotify) {
      console.log("No new posts detected; skipping notifications.");
    }
    return;
  }

  for (const postId of newPostIds) {
    const notifyRes = await fetch(`${blogBaseUrl}/api/notify-new-posts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${syncSecret}`,
      },
      body: JSON.stringify({ postId }),
    });
    const notifyJson = await notifyRes.json().catch(() => ({}));
    if (!notifyRes.ok || !notifyJson.ok) {
      console.error(`Notify failed for ${postId}:`, notifyRes.status, notifyJson);
      process.exit(1);
    }
    console.log(`Notification result for ${postId}:`, notifyJson);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
