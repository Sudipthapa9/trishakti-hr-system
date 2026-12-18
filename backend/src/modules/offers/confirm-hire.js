const pool = require("../../config/db");

module.exports = async function confirmHire(req, res, next) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [record],
    } = await client.query(
      `
      SELECT o.application_id, o.status, o.send_status, o.version, a.stage,
        EXISTS (SELECT 1 FROM public.offer_responses r WHERE r.offer_id=o.id AND outcome='Accepted') accepted
      FROM public.offers o JOIN public.applications a ON a.id=o.application_id
      WHERE o.id=$1 FOR UPDATE OF o,a`,
      [req.params.id],
    );
    if (!record) {
      await client.query("ROLLBACK");
      return res.sendStatus(404);
    }
    const {
      rows: [existing],
    } = await client.query(
      "SELECT id FROM public.employees WHERE application_id=$1",
      [record.application_id],
    );
    if (existing) {
      await client.query("COMMIT");
      return res.json({ employeeId: existing.id });
    }
    if (
      record.version !== req.body.expectedVersion ||
      record.stage !== "Offer" ||
      record.status !== "Accepted" ||
      record.send_status !== "Accepted" ||
      !record.accepted
    ) {
      await client.query("ROLLBACK");
      return res.status(409).json({ reason: "offer_required" });
    }
    const {
      rows: [employee],
    } = await client.query(
      `
      INSERT INTO public.employees(candidate_id,application_id,full_name,email,phone,
        position,department,location,joining_date,created_by)
      SELECT a.candidate_id,a.id,a.full_name,a.email,a.phone,o.position,j.department,j.location,o.joining_date,$2
      FROM public.offers o JOIN public.applications a ON a.id=o.application_id
      JOIN public.jobs j ON j.id=a.job_id WHERE o.id=$1 RETURNING id`,
      [req.params.id, req.auth.sub],
    );
    await client.query(
      "UPDATE public.applications SET stage='Hired',updated_at=now() WHERE id=$1",
      [record.application_id],
    );
    // Link documents from any unfinished legacy checklist without changing its history.
    await client.query(
      `UPDATE public.employee_documents d SET employee_id=$1
      FROM public.onboarding n WHERE n.offer_id=$2 AND n.id=d.onboarding_id AND d.employee_id IS NULL`,
      [employee.id, req.params.id],
    );
    await client.query("COMMIT");
    res.status(201).json({ employeeId: employee.id });
  } catch (err) {
    await client.query("ROLLBACK");
    if (err.code === "23505")
      return res.status(409).json({ reason: "already_hired" });
    next(err);
  } finally {
    client.release();
  }
};
