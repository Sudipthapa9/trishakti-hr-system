BEGIN;
ALTER TABLE tshr_auth.accounts
  ADD COLUMN display_name text,
  ADD COLUMN approval_status text NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  ADD COLUMN reviewed_by uuid REFERENCES tshr_auth.accounts(subject),
  ADD COLUMN reviewed_at timestamptz;

UPDATE tshr_auth.accounts
SET approval_status = 'approved'
WHERE roles <> '{}';
COMMIT;