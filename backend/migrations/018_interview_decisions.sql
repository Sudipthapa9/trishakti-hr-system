-- Interview attendance and hiring decisions are separate facts.
ALTER TABLE public.interviews
  ADD COLUMN decision TEXT CHECK (decision IN ('Passed', 'Rejected', 'Another interview')),
  ADD COLUMN decided_at TIMESTAMPTZ,
  ADD COLUMN decided_by TEXT,
  ADD CONSTRAINT interviews_decision_requires_completion
    CHECK (decision IS NULL OR status = 'Completed');
CREATE INDEX interviews_offer_decision_idx ON public.interviews(application_id)
  WHERE status = 'Completed' AND decision = 'Passed';
