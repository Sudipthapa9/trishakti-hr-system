-- Run once in a transaction. Preserve old checklist and document links for audit.
ALTER TABLE public.employees ALTER COLUMN onboarding_id DROP NOT NULL;
ALTER TABLE public.onboarding_documents RENAME TO employee_documents;
ALTER TABLE public.employee_documents
  ALTER COLUMN onboarding_id DROP NOT NULL,
  ADD COLUMN employee_id UUID REFERENCES public.employees(id) ON DELETE RESTRICT;
UPDATE public.employee_documents d SET employee_id=e.id
FROM public.employees e WHERE e.onboarding_id=d.onboarding_id;
ALTER TABLE public.employee_documents ADD CONSTRAINT document_owner
  CHECK (employee_id IS NOT NULL OR onboarding_id IS NOT NULL);
CREATE INDEX employee_documents_owner_idx ON public.employee_documents(employee_id,created_at DESC,id DESC);
CREATE INDEX interviews_application_status_idx ON public.interviews(application_id,status);
