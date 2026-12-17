const express = require("express");
const {
  getJobs,
  getPublicJobs,
  createJob,
  updateJob,
} = require("./jobs.controller");

const requireSession = require("../../middleware/auth");
const requireRole = require("../../middleware/rbac");
const validate = require("../../middleware/validate");
const { createJobSchema, updateJobSchema } = require("./jobs.schema");

const router = express.Router();

// Public listings include only open jobs.
router.get("/public", getPublicJobs);

// HR staff can see drafts and archived jobs as well.
router.get("/", requireSession, requireRole("hr", "hr-head"), getJobs);

// Authenticate, check the role, validate input, then create a job.
router.post(
  "/",
  requireSession,
  requireRole("hr", "hr-head"),
  validate(createJobSchema),
  createJob
);

router.patch("/:id", requireSession, requireRole("hr", "hr-head"), validate(updateJobSchema), updateJob);

module.exports = router;
