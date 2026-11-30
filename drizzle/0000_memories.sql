CREATE TABLE memories (
  id TEXT PRIMARY KEY NOT NULL,
  caption TEXT NOT NULL,
  nickname TEXT NOT NULL,
  city TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  fingerprint TEXT NOT NULL,
  rate_key TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX posted_memories ON memories (published, created_at DESC, id DESC);
--> statement-breakpoint
CREATE INDEX submission_rate ON memories (rate_key, created_at);
