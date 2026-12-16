import { escapeHtml, safeEqual } from "./crypto";
import type { Env } from "./types";

const DEFAULT_ORIGINS = [
  "https://samipshah.com.np",
  "https://blog.samipshah.com.np",
  "http://localhost:5173",
  "http://localhost:8080",
  "http://localhost:4321",
];

export function getCorsHeaders(request: Request, env: Env): Headers {
  const headers = new Headers();
  const origin = request.headers.get("Origin");
  const allowed = (env.ALLOWED_ORIGINS ?? DEFAULT_ORIGINS.join(","))
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  if (origin && allowed.includes(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
  }
  headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  headers.set("Vary", "Origin");
  return headers;
}

export function json(
  data: unknown,
  status = 200,
  extraHeaders?: HeadersInit
): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(data), { status, headers });
}

export function html(
  body: string,
  status = 200,
  extraHeaders?: HeadersInit
): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "text/html; charset=utf-8");
  return new Response(body, { status, headers });
}

export function requireBearerSecret(
  request: Request,
  env: Env
): Response | null {
  if (!env.SYNC_SECRET) {
    return json({ ok: false, error: "SYNC_SECRET is not configured" }, 500);
  }
  const auth = request.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }
  const token = auth.slice("Bearer ".length).trim();
  if (!safeEqual(token, env.SYNC_SECRET)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }
  return null;
}

export function renderStatusPage(opts: {
  title: string;
  heading: string;
  message: string;
  linkHref: string;
  linkLabel: string;
}): string {
  const title = escapeHtml(opts.title);
  const heading = escapeHtml(opts.heading);
  const message = escapeHtml(opts.message);
  const linkHref = escapeHtml(opts.linkHref);
  const linkLabel = escapeHtml(opts.linkLabel);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0b0f17;
      color: #e2e8f0;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      padding: 1.5rem;
    }
    .card {
      max-width: 460px;
      width: 100%;
      background: #111827;
      border: 1px solid #1f2937;
      border-radius: 12px;
      padding: 2rem;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
    }
    h1 { margin: 0 0 0.75rem; font-size: 1.4rem; color: #34d399; }
    p { margin: 0 0 1.5rem; line-height: 1.6; color: #cbd5e1; }
    a.btn {
      display: inline-block;
      padding: 0.65rem 1.1rem;
      border-radius: 8px;
      background: #10b981;
      color: #06281e;
      font-weight: 600;
      text-decoration: none;
    }
    a.btn:hover { background: #34d399; }
  </style>
</head>
<body>
  <main class="card">
    <h1>${heading}</h1>
    <p>${message}</p>
    <a class="btn" href="${linkHref}">${linkLabel}</a>
  </main>
</body>
</html>`;
}
