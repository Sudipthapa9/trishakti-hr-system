# HTTP responses and troubleshooting

Express serves the browser API. The loopback CV service uses the same JSON envelope. Use HTTP status for the outcome and the stable code for decisions. Message text can change.

## Successful requests

```json
{
  "success": true,
  "message": "Success.",
  "data": { "jobs": [] },
  "request_id": "srv-00e173e1a1d24cc083d1e4332945e10d"
}
```

Read the original payload from `data`. A creation returns 201. Reset requests return 202 with the same message for known and unknown mailboxes. An accepted request does not guarantee delivery. Sign-in, logout and completed password resets return 204 with an empty body. Downloads retain their binary format. Read `X-Request-Id` even when there is no JSON.

## Failed requests

```json
{
  "error": "authentication_failed",
  "code": "trishakti.auth.invalid_credentials",
  "message": "Invalid username or password.",
  "request_id": "srv-00e173e1a1d24cc083d1e4332945e10d"
}
```

Codes follow `trishakti.<module>.<reason>`. Schema validation may include a `fields` map of field names to hints. A conflicting stage update may include the current stage. Reload protected records using authenticated GET requests.

| HTTP | Common reason | Client action |
| --- | --- | --- |
| 400 | invalid_request, invalid_reset_link | Correct the request or request a fresh link |
| 401 | invalid_credentials, session_invalid | Check credentials or sign in again |
| 403 | forbidden | Check access and origin |
| 404 | not_found | Check the resource or route |
| 405 | method_not_allowed | Check the screening method |
| 409 | conflict, account_conflict, profile_changed, stage_changed, job_closed, offer_expired, invalid_transition, interview_required, offer_required, already_hired | Review current state before resubmitting |
| 413 | payload_too_large | Reduce the request size |
| 415 | unsupported_format | Check request encoding |
| 422 | invalid_input, invalid_email, invalid_registration, invalid_upload, description_required, batch_limit | Correct the submitted fields |
| 429 | rate_limit_exceeded | Wait for Retry-After |
| 500 | unexpected_error | Report the request ID |
| 502 | delivery_failed | Check delivery history before another send |
| 503 | unavailable | Retry later |

Interview and offer rules can return 400 with `future_time_required`, `placeholders_remaining` or `invalid_response_date`. Internal Python errors use `bad_request`, `validation_failed` and `internal_error` for 400, 422 and 500. An unreadable CV goes to manual review.

## Tracing

Search the API process output for the request ID. Pino records method, module, route template, status, duration in milliseconds and, when available, the failure code and source file with line number. A password reset can log a later `trishakti.auth.reset_delivery_failed` event. The CV process writes JSON to stderr with the same ID for each extraction and ranking operation.

Keep logs private. Never add request bodies, raw URLs, credentials, cookies, CV text, database errors or provider responses. Use the fixed messages in `backend/src/middleware/api.js` for new reasons and test both the response and log output. Run `npm test` from the root. Set `TEST_SCREENING=1` with the local screening service running for the full screening integration.
