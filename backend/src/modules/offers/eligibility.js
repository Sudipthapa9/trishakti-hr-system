module.exports = `a.stage='Interview' AND EXISTS (SELECT 1 FROM public.interviews i WHERE i.application_id=a.id AND i.status='Completed')
      AND NOT EXISTS (SELECT 1 FROM public.interviews i WHERE i.application_id=a.id AND i.status='Scheduled')`;
