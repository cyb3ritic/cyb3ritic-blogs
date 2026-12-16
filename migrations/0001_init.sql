-- Indexed blog posts (synced from cyb3ritic-blogs Markdown files)
CREATE TABLE IF NOT EXISTS posts (
  id           TEXT PRIMARY KEY,          -- e.g. "thm/vulneversity"
  slug         TEXT NOT NULL UNIQUE,
  title        TEXT NOT NULL,
  description  TEXT DEFAULT '',
  url          TEXT NOT NULL,             -- https://blog.samipshah.com.np/posts/...
  category     TEXT DEFAULT '',
  tags         TEXT DEFAULT '[]',         -- JSON array string
  image_url    TEXT DEFAULT '',
  published_at TEXT NOT NULL,             -- ISO 8601 date
  content_hash TEXT DEFAULT '',
  created_at   TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at   TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_posts_published_at ON posts(published_at DESC);

-- Email subscribers
CREATE TABLE IF NOT EXISTS subscribers (
  id                TEXT PRIMARY KEY,
  email             TEXT NOT NULL UNIQUE, -- normalized lowercase
  name              TEXT DEFAULT '',
  status            TEXT NOT NULL DEFAULT 'pending', -- pending | active | unsubscribed
  confirm_token     TEXT,
  unsubscribe_token TEXT NOT NULL,
  source            TEXT DEFAULT 'portfolio',        -- portfolio | blog
  confirmed_at      TEXT,
  created_at        TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at        TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_subscribers_status ON subscribers(status);
CREATE INDEX IF NOT EXISTS idx_subscribers_confirm_token ON subscribers(confirm_token);
CREATE INDEX IF NOT EXISTS idx_subscribers_unsub_token ON subscribers(unsubscribe_token);

-- Idempotency log so redeploys never double-send emails
CREATE TABLE IF NOT EXISTS notifications (
  id            TEXT PRIMARY KEY,
  post_id       TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  subscriber_id TEXT NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  status        TEXT NOT NULL,            -- sent | failed
  provider_id   TEXT DEFAULT '',
  sent_at       TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(post_id, subscriber_id)
);
