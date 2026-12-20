BEGIN;

ALTER TABLE public.applications
  ADD COLUMN screening_score double precision
    CHECK (screening_score IS NULL OR screening_score BETWEEN 0 AND 1),
  ADD COLUMN screened_at timestamptz,
  ADD COLUMN screening_job_updated_at timestamptz,
  ADD CONSTRAINT application_screening_metadata_complete CHECK (
    (screened_at IS NULL AND screening_job_updated_at IS NULL AND screening_score IS NULL)
    OR (screened_at IS NOT NULL AND screening_job_updated_at IS NOT NULL)
  );

COMMIT;
