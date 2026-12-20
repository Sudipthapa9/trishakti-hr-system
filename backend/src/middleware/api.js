const { randomUUID } = require("node:crypto");
const logger = require("pino")({ base: null });

const modules = new Set("auth jobs screening applications candidates communications offers employees interviews dashboard".split(" "));
const errors = {
  400: ["bad_request", "invalid_request", "Check the request and try again."],
  401: ["authentication_failed", "session_invalid", "Please sign in again."],
  403: ["access_denied", "forbidden", "You do not have permission for this action."],
  404: ["not_found", "not_found", "The requested resource was not found."],
  409: ["conflict", "conflict", "The record changed or already exists. Refresh and try again."],
  413: ["payload_too_large", "payload_too_large", "The upload or request is too large."],
  415: ["unsupported_media_type", "unsupported_format", "This format is not supported."],
  422: ["validation_failed", "invalid_input", "Check the submitted fields and try again."],
  429: ["rate_limited", "rate_limit_exceeded", "Too many requests. Please try again later."],
  500: ["internal_error", "unexpected_error", "Something went wrong. Please try again later."],
  502: ["delivery_failed", "delivery_failed", "Delivery could not be confirmed. Check the delivery status before retrying."],
  503: ["service_unavailable", "unavailable", "The service is temporarily unavailable. Please try again later."],
};

const messages = {
  already_hired: "An employee record already exists for this candidate.",
  interview_required: "Complete an interview before preparing an offer.",
  invalid_transition: "This action is no longer available. Refresh the application.",
  job_closed: "This job is no longer accepting applications.",
  job_changed: "The job changed during screening. Run screening again for current scores.",
  stage_changed: "The stage changed elsewhere. Review the current stage and save again.",
  profile_changed: "This profile changed elsewhere. Review the latest details before saving.",
  description_required: "Add a description, responsibilities or skills before screening.",
  batch_limit: "Screening supports up to 100 applications per job. Review this job manually.",
  offer_required: "Reload the offer and verify candidate acceptance before hiring.",
  offer_expired: "Update and save the offer dates before sending.",
  invalid_response_date: "Use a response date between sending and today. Acceptance must be within the offer expiry date.",
  placeholders_remaining: "Replace all template placeholders before sending.",
  future_time_required: "Choose a future interview time.",
  invalid_upload: "Upload a valid PDF or DOCX up to 10 MB.",
  invalid_email: "Enter a valid email address.",
  invalid_name: "Enter a name with 2-100 letters and spaces only.",
  invalid_password: "Use a password of 8-256 characters.",
  demo_recipient: "Demo email addresses cannot receive messages. Choose a real test recipient.",
  invalid_registration: "Use a 3-80 character username starting with a letter or number and a password of 8-256 characters.",
};

// Only server-owned strings and metadata enter the logs.
function source(error) {
  return error?.stack?.split("\n").filter(line => line.trimStart().startsWith("at ")).join("\n").match(/[\\/]src[\\/](?:[\w.-]+[\\/])*(?!api\.js)([\w.-]+\.js:\d+)/)?.[1];
}

function api(req, res, next) {
  const start = performance.now();
  const request_id = "srv-" + randomUUID().replaceAll("-", "");
  const [, prefix, area, , child] = req.path.split("/");
  let moduleName = prefix === "api" && modules.has(area) ? area : "system";
  if (area === "employees" && child === "documents") moduleName = "documents";
  const meta = { request_id, module: moduleName, method: req.method };
  res.locals.trace = meta;
  res.set({ "X-Request-Id": request_id, "Cache-Control": "no-store" });
  res.on("finish", () => {
    const status = res.statusCode;
    const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
    logger[level]({
      ...meta, status, route: req.route?.path || "unmatched",
      duration_ms: Math.round(performance.now() - start)
    }, "http.request");
  });

  const json = res.json.bind(res);
  res.sendStatus = status => status === 204 ? res.status(status).end() : res.status(status).json(null);
  res.json = body => {
    const status = res.statusCode;
    if (status < 400) {
      const message = status === 202 ? "Request accepted." : status === 201 ? "Created." : "Success.";
      return json({ success: true, message, data: body, request_id });
    }
    let [error, reason, message] = errors[status] || errors[500];
    if (moduleName === "auth") {
      if (status === 401 && req.route?.path === "/login") {
        reason = "invalid_credentials";
        message = "Invalid username or password.";
      } else if (status === 400 && req.route?.path === "/reset" && !meta.parseFailure) {
        reason = "invalid_reset_link";
        message = "This reset link is invalid or expired.";
      } else if (status === 409) {
        reason = "account_conflict";
        message = "These account details are unavailable.";
      }
    }
    if (status < 500 && typeof body?.reason === "string" && Object.hasOwn(messages, body.reason)) {
      reason = body.reason;
      message = messages[reason];
    }
    const code = "trishakti." + moduleName + "." + reason;
    meta.code = code;
    meta.source ||= source(new Error());
    const result = { error, code, message, request_id, fields: res.locals.fields };
    if (moduleName === "applications" && status === 409 &&
      ["Review", "Screening", "Shortlisted", "Interview", "Offer", "Hired", "Rejected", "Withdrawn"].includes(body?.currentStage))
      result.currentStage = body.currentStage;
    return json(result);
  };
  next();
}

module.exports = { api, logger, source };
