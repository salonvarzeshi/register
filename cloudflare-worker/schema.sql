CREATE TABLE IF NOT EXISTS registrations (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  national_id TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  team_name TEXT NOT NULL,
  has_sports_insurance INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS registrations_created_at_idx ON registrations(created_at);
CREATE INDEX IF NOT EXISTS registrations_team_name_idx ON registrations(team_name);
CREATE INDEX IF NOT EXISTS registrations_status_idx ON registrations(status);
