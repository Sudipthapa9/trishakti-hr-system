ALTER TABLE tshr_auth.accounts
  ALTER COLUMN password_hash DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS reset_digest text UNIQUE,
  ADD COLUMN IF NOT EXISTS reset_until timestamptz;
