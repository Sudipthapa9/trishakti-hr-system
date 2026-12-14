ALTER TABLE tshr_auth.accounts
  ADD COLUMN IF NOT EXISTS recovery_email text,
  ADD COLUMN IF NOT EXISTS email_reset_digest text UNIQUE,
  ADD COLUMN IF NOT EXISTS email_reset_until timestamptz,
  ADD COLUMN IF NOT EXISTS reset_requested_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS accounts_recovery_email
  ON tshr_auth.accounts(lower(recovery_email));
