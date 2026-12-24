const { createHash } = require("node:crypto");
const { deliverMessage } = require("../communications/communications.delivery");
const { logger, source } = require("../../middleware/api");

const notices = {
  acknowledgement: (name, job) => ({
    subject: `Application acknowledgement — ${job}`,
    body: `Hi ${name},\n\nThank you for applying for ${job}. Our HR team will review your application.\n\nBest regards,\nTrishakti HR`,
  }),
  shortlisted: (name, job) => ({
    subject: `Application shortlisted — ${job}`,
    body: `Dear ${name},\n\nYour application for ${job} has been shortlisted. Our team will contact you about the next steps.\n\nBest regards,\nThe Trishakti Recruitment Team`,
  }),
  rejected: (name, job) => ({
    subject: `Application update — ${job}`,
    body: `Hi ${name},\n\nThank you for your interest in ${job}. We will not be progressing this application at this time.\n\nBest regards,\nTrishakti HR`,
  }),
  interview_passed: (name, job) => ({
    subject: `Interview result — ${job}`,
    body: `Hi ${name},\n\nYou passed your interview for ${job}. Our HR team will contact you with an offer and the next steps. Please wait for the formal offer before making any arrangements.\n\nBest regards,\nTrishakti HR`,
  }),
  interview_rejected: (name, job) => ({
    subject: `Interview result — ${job}`,
    body: `Hi ${name},\n\nThank you for interviewing for ${job}. After reviewing your interview, we will not be moving forward with your application. We appreciate the time you spent with us.\n\nBest regards,\nTrishakti HR`,
  }),
};

function noticeId(applicationId, kind) {
  const hex = createHash("sha256").update(`application-notice:${applicationId}:${kind}`).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}

async function queueApplicationNotice(client, application, kind) {
  if (/\.invalid$/i.test(application.email)) return null;
  const { subject, body } = notices[kind](application.fullName,
    application.jobTitle.replace(/[\r\n]+/g, " "));
  const id = noticeId(application.id, kind);
  await client.query(`
    INSERT INTO public.communications
      (id, application_id, recipient_email, recipient_name, subject, body, created_by)
    VALUES ($1, $2, $3, $4, $5, $6, 'system')
    ON CONFLICT (id) DO NOTHING
  `, [id, application.id, application.email, application.fullName, subject.slice(0, 200), body]);
  return id;
}

async function sendApplicationNotice(id) {
  if (!id) return "Skipped";
  try {
    const result = await deliverMessage(id, 1);
    return result.body.message?.status || "Failed";
  } catch (error) {
    logger.error({ code: "trishakti.applications.notice_failed", source: source(error), noticeId: id }, "application.notice_failed");
    return "Failed";
  }
}

module.exports = { queueApplicationNotice, sendApplicationNotice, noticeId };
