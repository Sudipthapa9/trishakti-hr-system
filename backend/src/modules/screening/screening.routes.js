const router = require("express").Router();
const { z } = require("zod");
const db = require("../../config/db");
const authenticate = require("../../middleware/auth");
const requireRole = require("../../middleware/rbac");

async function post(path, body, type, requestId) {
  const response = await fetch("http://127.0.0.1:8000/" + path, {
    method: "POST", headers: { "Content-Type": type, "X-Request-Id": requestId }, body,
    signal: AbortSignal.timeout(30000), redirect: "error",
  });
  if (path === "extract" && [413,422].includes(response.status)) return null;
  if (!response.ok) throw Error("Screening service error");
  return (await response.json()).data;
}

router.post("/:jobId", authenticate, requireRole("hr","hr-head"), async (req,res) => {
  const id = req.params.jobId;
  if (!z.string().uuid().safeParse(id).success) return res.status(400).json({error:"Invalid job."});
  const {rows:[job]} = await db.query(
    "SELECT title,description,responsibilities,required_skills,preferred_skills FROM public.jobs WHERE id=$1", [id]);
  if (!job) return res.status(404).json({error:"Job not found."});
  const skills = [...job.required_skills,...job.preferred_skills].map(skill => skill.name);
  const details = [job.description,job.responsibilities,...skills].filter(Boolean).join(" ").trim();
  if (!details) return res.status(422).json({reason: "description_required"});
  const {rows} = await db.query(
    `SELECT a.id, a.stage, a.full_name AS "fullName", a.candidate_id AS "candidateId",
       a.resume_original_name AS "resumeName", r.application_id IS NOT NULL AS "hasResume"
     FROM public.applications a LEFT JOIN public.application_resumes r ON r.application_id=a.id
     WHERE a.job_id=$1 AND a.stage IN ('Review','Screening') ORDER BY a.created_at,a.id LIMIT 101`, [id]);
  if (rows.length > 100) return res.status(422).json({reason: "batch_limit"});
  const candidates = [];
  const manual = [];
  const byId = new Map(rows.map(row => [row.id,row]));
  // Load one file at a time so a batch never buffers 100 large attachments.
  for (const row of rows) {
    if (!row.hasResume) {
      manual.push({...row,reason:"No CV attached"});
      continue;
    }
    const {rows:[file]} = await db.query("SELECT content FROM public.application_resumes WHERE application_id=$1",[row.id]);
    let extracted;
    try {
      extracted = file && await post("extract",file.content,"application/octet-stream",res.locals.trace.request_id);
    } catch {
      return res.status(503).json({error:"CV extraction unavailable. Check the screening service and retry."});
    }
    if (extracted?.text) candidates.push({candidate_id:row.id,cv_text:extracted.text});
    else manual.push({...row,reason:"CV requires manual review"});
  }
  async function finish(ranked) {
    const {rows: active} = await db.query("UPDATE public.applications SET stage='Screening',updated_at=now() WHERE id=ANY($1::uuid[]) AND stage IN ('Review','Screening') RETURNING id",[rows.map(r=>r.id)]);
    const ids = new Set(active.map(r=>r.id));
    const current = list => list.filter(r=>ids.has(r.id)).map(r=>({...r,stage:"Screening"}));
    return res.json({ranked:current(ranked),manual:current(manual)});
  }
  if (!candidates.length) return finish([]);
  try {
    const result = await post("screen",JSON.stringify({
      job_description: job.title + " " + details, candidates,
    }),"application/json",res.locals.trace.request_id);
    const ranked = result.results.map(item => ({
      ...byId.get(item.candidate_id), score:item.similarity_score,
    }));
    return finish(ranked);
  } catch {
    return res.status(503).json({error:"Scoring unavailable. Check the screening service and retry."});
  }
});
module.exports = router;
