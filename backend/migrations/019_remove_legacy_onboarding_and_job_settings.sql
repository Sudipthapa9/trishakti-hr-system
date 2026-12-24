BEGIN;

-- Stop if old onboarding data appeared after the preflight inspection.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.onboarding)
    OR EXISTS (SELECT 1 FROM public.employees WHERE onboarding_id IS NOT NULL)
    OR EXISTS (SELECT 1 FROM public.employee_documents WHERE onboarding_id IS NOT NULL)
    OR EXISTS (SELECT 1 FROM public.employee_documents WHERE employee_id IS NULL)
  THEN
    RAISE EXCEPTION 'Legacy onboarding data requires migration before cleanup';
  END IF;
END $$;

ALTER TABLE public.employee_documents DROP CONSTRAINT document_owner;
ALTER TABLE public.employee_documents DROP COLUMN onboarding_id;
ALTER TABLE public.employee_documents ALTER COLUMN employee_id SET NOT NULL;
ALTER TABLE public.employees DROP COLUMN onboarding_id;
DROP TABLE public.onboarding;

-- These settings are no longer exposed or read by job and screening code.
ALTER TABLE public.jobs DROP COLUMN vacancies, DROP COLUMN shortlist_multiplier;

COMMIT;
