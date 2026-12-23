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

router.get("/:jobId", authenticate, requireRole("hr","hr-head"), async (req,res) => {
  const id = req.params.jobId;
  if (!z.string().uuid().safeParse(id).success) return res.sendStatus(400);
  const {rows:[job]} = await db.query("SELECT id FROM public.jobs WHERE id=$1",[id]);
  if (!job) return res.sendStatus(404);
  const {rows} = await db.query(
    `SELECT a.id,a.stage,a.full_name AS "fullName",a.candidate_id AS "candidateId",
       a.resume_original_name AS "resumeName",r.application_id IS NOT NULL AS "hasResume",
       a.screening_score AS score,a.screened_at AS "screenedAt",
       a.screened_at IS NOT NULL AND a.screening_job_updated_at IS DISTINCT FROM j.updated_at AS "screeningStale"
     FROM public.applications a JOIN public.jobs j ON j.id=a.job_id
       LEFT JOIN public.application_resumes r ON r.application_id=a.id
     WHERE a.job_id=$1 AND a.stage <> 'Hired' ORDER BY a.created_at,a.id LIMIT 101`,[id]);
  if (rows.length > 100) return res.status(422).json({reason:"batch_limit"});
  const ranked = rows.filter(row => row.score !== null).sort((a,b) => b.score-a.score);
  const manual = rows.filter(row => row.screenedAt && row.score === null)
    .map(row => ({...row,reason:"CV needs manual review"}));
  const notScored = rows.filter(row => !row.screenedAt)
    .map(row => ({...row,reason:"Not screened yet"}));
  res.json({ranked,manual,notScored,totalApplications:rows.length});
});

router.post("/:jobId", authenticate, requireRole("hr","hr-head"), async (req,res) => {
  const id = req.params.jobId;
  if (!z.string().uuid().safeParse(id).success) return res.status(400).json({error:"Invalid job."});
  const {rows:[job]} = await db.query(
    `SELECT title,description,responsibilities,required_skills,preferred_skills,updated_at,
       (SELECT count(*)::int FROM public.applications WHERE job_id=$1 AND stage <> 'Hired') AS "totalApplications"
     FROM public.jobs WHERE id=$1`, [id]);
  if (!job) return res.status(404).json({error:"Job not found."});
  const skills = [...job.required_skills,...job.preferred_skills].map(skill => skill.name);
  const details = [job.description,job.responsibilities,...skills].filter(Boolean).join(" ").trim();
  if (!details) return res.status(422).json({reason: "description_required"});
  const {rows} = await db.query(
    `SELECT a.id, a.stage, a.full_name AS "fullName", a.candidate_id AS "candidateId",
       a.resume_original_name AS "resumeName", r.application_id IS NOT NULL AS "hasResume"
     FROM public.applications a LEFT JOIN public.application_resumes r ON r.application_id=a.id
     WHERE a.job_id=$1 AND a.stage <> 'Hired' ORDER BY a.created_at,a.id LIMIT 101`, [id]);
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
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      const {rows:[lockedJob]} = await client.query(
        "SELECT updated_at FROM public.jobs WHERE id=$1 FOR SHARE", [id]);
      if (!lockedJob || new Date(lockedJob.updated_at).getTime() !== new Date(job.updated_at).getTime()) {
        await client.query("ROLLBACK");
        return res.status(409).json({reason:"job_changed"});
      }
      const saved = {ranked:[],manual:[]};
      for (const [kind, entries] of [["ranked",ranked],["manual",manual]]) {
        for (const row of entries) {
          const score = kind === "ranked" ? row.score : null;
          if (score !== null && (!Number.isFinite(score) || score < 0 || score > 1))
            throw new Error("Invalid screening score");
          const {rows: [updated]} = await client.query(
            `UPDATE public.applications SET stage=CASE WHEN stage='Review' THEN 'Screening' ELSE stage END,
               screening_score=$1,
               screened_at=now(), screening_job_updated_at=$2, updated_at=now()
             WHERE id=$3 AND job_id=$4 RETURNING stage`,
            [score,job.updated_at,row.id,id]);
          if (updated) saved[kind].push({...row,stage:updated.stage});
        }
      }
      await client.query("COMMIT");
      return res.json({...saved,notScored:[],totalApplications:job.totalApplications});
    } catch (error) {
      await client.query("ROLLBACK").catch(()=>{});
      throw error;
    } finally {
      client.release();
    }
  }
  if (!candidates.length) return finish([]);
  try {
    const result = await post("screen",JSON.stringify({
      job_description: job.title + " " + details, candidates,
    }),"application/json",res.locals.trace.request_id);
    const ranked = result.results.map(item => {
      const raw = item.similarity_score;
      if (!Number.isFinite(raw) || raw < -0.000001 || raw > 1.000001)
        throw new Error("Invalid screening score");
      return {...byId.get(item.candidate_id), score:Math.min(1,Math.max(0,raw))};
    });
    return finish(ranked);
  } catch {
    return res.status(503).json({error:"Scoring unavailable. Check the screening service and retry."});
  }
});
module.exports = router;
