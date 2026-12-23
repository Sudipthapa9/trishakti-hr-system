const { z } = require("zod");

const applicationSchema = z
  .object({
    requestId: z.string().uuid(),
    jobId: z.string().uuid(),
    fullName: z.string().trim().min(2).max(200)
      .regex(/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u),
    email: z.string().trim().toLowerCase().email().max(254),
    phone: z.string().trim().regex(/^[0-9]{10}$/),
    coverLetter: z.string().trim().max(10000).optional().default(""),
  })
  .strict();

const applicationStageSchema = z.enum([
  "Review",
  "Screening",
  "Shortlisted",
  "Interview",
  "Offer",
  "Hired",
  "Rejected",
  "Withdrawn",
]);

const updateStageSchema = z
  .object({
    stage: applicationStageSchema,
    expectedStage: applicationStageSchema,
  })
  .strict();

module.exports = {
  applicationSchema,
  applicationStageSchema,
  updateStageSchema,
};
