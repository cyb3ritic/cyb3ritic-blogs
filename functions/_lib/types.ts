export interface Env {
  DB: D1Database;
  SYNC_SECRET?: string;
  RESEND_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  EMAIL_FROM?: string;
  ALLOWED_ORIGINS?: string;
  SITE_URL?: string;
  BLOG_URL?: string;
}

export interface PostRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  url: string;
  category: string;
  tags: string;
  image_url: string;
  published_at: string;
  content_hash: string;
  created_at: string;
  updated_at: string;
}

export interface SubscriberRow {
  id: string;
  email: string;
  name: string;
  status: "pending" | "active" | "unsubscribed";
  confirm_token: string | null;
  unsubscribe_token: string;
  source: string;
  confirmed_at: string | null;
  created_at: string;
  updated_at: string;
}
