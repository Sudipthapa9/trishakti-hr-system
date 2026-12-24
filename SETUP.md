# Trishakti HR development guide

## Design

The source design is maintained in [Figma](https://www.figma.com/design/5SB0Ob4nxl1KEAqDVPz0EF/trishakti_hr).

## Repository Layout

```text
backend/                 Node.js and Express API
frontend/                React, TypeScript, and Vite application
cv-screening/            Standalone Python text-similarity API
package.json             Root development and test commands
scripts/dev.mjs          Local process launcher
```

## Run locally

Install Node.js 22.13 or later with npm and Python 3.12–3.14 with pip and venv. Configure backend/.env from backend/.env.example with the existing Supabase PostgreSQL connection and Brevo settings. A new database needs the numbered backend migrations in order. The launcher never runs migrations or imports users.

From the project root:

```sh
npm run dev
```

The first run installs missing npm packages and creates cv-screening/.venv. Allow time for the Python wheels to install. Subsequent starts reuse the environment. Set PYTHON to a Python executable path if it is not on PATH. Keep the default development ports free. Open http://localhost:5173/ once the ready message appears. The Express API uses port 4000 and the local Python service uses http://127.0.0.1:8000/health. Press Ctrl+C in the running terminal to stop the group.

Supabase and Brevo require internet access. The local services run without Docker.

## Supabase activity check

The `Supabase activity` GitHub Actions workflow runs daily at 06:00 UTC and can also be started manually. It makes one read-only query against `public.jobs` and records only whether the check succeeded. Add a repository Actions secret named `SUPABASE_ACTIVITY_DATABASE_URL` containing a PostgreSQL connection string for a database user with read access to that table. Do not put the connection string in the workflow file.

Scheduled workflows run only after the workflow is on the repository's default branch. Run it manually once after adding the secret to confirm that the connection works. A daily check may help keep a Supabase Free project active, but Supabase does not guarantee that it prevents automatic pausing.

## Staff accounts

New registrations supply a recovery address. Confirm the address belongs to the staff member before assigning privileges. To update an address, verify identity and run `node scripts/account.js email USERNAME address@example.com` from a private terminal in backend.

Run `npm --prefix backend run email:check` from the repository root to check Brevo without sending mail. Set FRONTEND_ORIGIN to the exact browser origin users can reach from their email client. The default localhost link only works on the development machine. **Forgot password?** sends a single-use link valid for 20 minutes, with a two-minute cooldown. Saving a password revokes current sessions and outstanding setup codes.

From a private terminal in backend:

- `node scripts/account.js list` shows users, roles and password setup status.
- `node scripts/account.js code USERNAME` creates a private emergency reset link valid for 20 minutes. Verify the account owner before sharing that link. Saving the new password invalidates previous sessions.
- New signups start without privileges. Verify staff identity before assigning roles with `node scripts/account.js roles USERNAME hr hr-head`. This replaces the entire role list. Use `none` to remove access. A manager alone has no HR workspace access.

Set FRONTEND_ORIGIN to the exact frontend origin. Use same-site HTTPS and NODE_ENV=production in production.

## Tests

After setup, run `npm test` at the root. Account and role tests use an in-memory PostgreSQL instance with synthetic data. Database integration tests requiring a dedicated test database are disabled by default. Do not enable RUN_DATABASE_TESTS against the shared application database.

With the local services running, run `npm run test:screening` from another terminal to exercise the authenticated Express route against the Python service with synthetic PDF, DOCX, blank and missing CVs.

## Secret Safety

Never commit passwords, tokens, private keys, client secrets, database credentials, or personal HR records.

- Keep `.env` and nested `.env` files local.
- Commit only `.env.example` files containing placeholder values.
- Do not place credentials in README files, screenshots, Figma descriptions, seed data, or exported realm files.
- Do not paste access tokens into issues, commits, chat messages, or logs.
- Review `git diff --cached` before every commit.

Useful checks before committing:

```bash
git status --short
git diff --cached --check
git grep -n -I -E "(password|secret|token|api[_-]?key|private[_-]?key)" -- ':!package-lock.json'
```

The last command is a review aid, not proof that a value is safe. Inspect every match before committing.

## Current Scope

The MVP focuses on authentication and RBAC, job management, application review, CV upload and metadata, TF-IDF plus cosine-similarity screening, job-specific skills, interviews, communication, offer generation, hire confirmation, employee record creation, security, testing, and documentation. Recruitment is managed through applications; the former standalone candidate profile API and Pipeline page have been removed.

Payroll, attendance, performance management, contract renewal, full offboarding, external job-platform integrations, and advanced analytics remain future enhancements.

## AI Screening

The MVP uses:

- TF-IDF to represent CV and job-description text
- Cosine similarity to calculate relevance
- Vacancy title, description, responsibilities and skill names as the reference text
- HR review as the final decision step

In **CV Screening**, select a job with a description, responsibilities or skills. Missing or outdated scores are screened automatically when the view opens; **Rescreen CVs** runs them again. Each request considers up to 100 applications for a single vacancy. Unreadable or missing files require manual review. Scores are saved per application, while extracted CV text is not saved. Screening can move newly applied records to Screening; later HR decisions remain unchanged. Scores measure word overlap, not hiring probability. Skill weights are not applied.

The MVP does not train or call a GPT, BERT, Llama, or other generative model for candidate decisions.

## Git Workflow

Use focused commits with a clear validation note. Never force-push shared branches without explicit agreement.

```bash
git status
git add README.md
git diff --cached --check
git commit -m "Update project setup instructions"
git push origin HEAD
```

## Recruitment and direct hiring

Apply migrations through 019 in numeric order to a new database. Keep the historical onboarding migrations because they establish the schema before migration 019 removes its unused parts. Migration 015 connects existing documents to employees; 016 adds account approval; 017 saves screening scores; 018 records interview decisions; 019 removes unused onboarding structures and retired job fields. Deploy the matching API and database schema together.

Use Recruitment to review applications and screening scores. Shortlist a candidate, schedule and complete the interview, then record Passed, Rejected, or Another interview. Passed candidates become eligible for an offer. Review the saved PDF before sending: the candidate email includes that PDF and instructions to sign and return it. Record the candidate's response in Offers. Email provider acceptance alone never creates an employee. HR or HR Head can confirm a recorded acceptance. The hire and application stage update commit together. Employees own new documents directly.
