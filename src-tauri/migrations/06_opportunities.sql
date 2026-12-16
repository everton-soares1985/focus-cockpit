CREATE TABLE opportunities (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  kind TEXT NOT NULL CHECK (kind IN ('client', 'job')),
  status TEXT NOT NULL CHECK (status IN ('idea', 'scheduled', 'waiting', 'later', 'closed')),
  next_action TEXT NOT NULL DEFAULT '',
  follow_up_on TEXT,
  notes TEXT NOT NULL DEFAULT ''
);
