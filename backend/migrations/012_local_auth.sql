BEGIN;
CREATE SCHEMA IF NOT EXISTS tshr_auth;
REVOKE ALL ON SCHEMA tshr_auth FROM PUBLIC;
CREATE TABLE IF NOT EXISTS tshr_auth.accounts (
  subject uuid PRIMARY KEY,
  username text NOT NULL,
  password_hash text NOT NULL,
  roles text[] NOT NULL DEFAULT '{}' CHECK (roles <@ ARRAY['hr','hr-head','manager']),
  enabled boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS accounts_login ON tshr_auth.accounts(lower(username));
CREATE TABLE IF NOT EXISTS tshr_auth.sessions (
  digest text PRIMARY KEY,
  subject uuid NOT NULL REFERENCES tshr_auth.accounts ON DELETE CASCADE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '8 hours'
);
CREATE INDEX IF NOT EXISTS session_expiry ON tshr_auth.sessions(expires_at);
COMMIT;
