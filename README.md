# Trishakti HR System

Trishakti HR is an AI-assisted recruitment and onboarding system for Trikshati Poly Packs. It centralizes jobs, applications, candidates, CV screening, interviews, communication, offers, onboarding, and employee records.

AI is used as decision support. HR remains responsible for the final hiring decision.

## Design

The source design is maintained in [Figma](https://www.figma.com/design/5SB0Ob4nxl1KEAqDVPz0EF/trishakti_hr).

## Repository Layout

```text
backend/                 Node.js and Express API
frontend/                React, TypeScript, and Vite application
cv-screening/            Standalone Python text-similarity API
infrastructure/          Legacy Keycloak stack configuration (see below)
keycloak-export/         Private local identity backup; ignored by Git
package.json             Root development and test commands
scripts/dev.mjs          Local process launcher
docker-compose.yml       Optional legacy development services
```

## Run locally

Install Node.js 22.13+ with npm and Python 3.12–3.14 with pip and venv. Configure backend/.env from backend/.env.example with the existing Supabase PostgreSQL connection and Brevo settings. A new database needs the numbered backend migrations in order. The launcher never runs migrations or imports users.

From the project root:

```sh
npm run dev
```

The first run installs missing npm packages and creates cv-screening/.venv. Allow time for the Python wheels to install. Subsequent starts reuse the environment. Set PYTHON to a Python executable path if it is not on PATH. Keep the default development ports free. Open http://localhost:5173/ once the ready message appears. The Express API uses port 4000 and the local Python service uses http://127.0.0.1:8000/health. Press Ctrl+C in the running terminal to stop the group.

No Docker daemon is required. Supabase and Brevo still need internet access. The optional Compose files and retired identity volumes are retained for recovery. Do not run Compose alongside the local launcher on the same ports.

## Staff accounts

Run migrations 012 and 013 in order on a fresh application database after the business migrations. For the one-time transition from the legacy realm, run `node scripts/import-accounts.js` from backend with the original project identity database running. This applies both migrations and verifies each subject, username, status and business role in one transaction. It does not copy passwords. Leave the legacy profile stopped after migration.

Apply `backend/migrations/014_recovery_email.sql` after migration 013 or the legacy import. New registrations supply a recovery address. Confirm the address belongs to the staff member before assigning privileges. For imported users, verify identity and set the address from a private terminal in backend with `node scripts/account.js email USERNAME address@example.com`.

Run `npm run email:check` to check Brevo without sending mail. Set FRONTEND_ORIGIN to the exact browser origin users can reach from their email client. The default localhost link only works on the development machine. **Forgot password?** sends a single-use link valid for 20 minutes, with a two-minute cooldown. Saving a password revokes current sessions and outstanding setup codes.

From a private terminal in backend:

- `node scripts/account.js list` shows users, roles and password setup status.
- `node scripts/account.js code USERNAME` creates a private emergency reset link valid for 20 minutes. Verify the account owner before sharing that link. Saving the new password invalidates previous sessions.
- New signups start without privileges. Verify staff identity before assigning roles with `node scripts/account.js roles USERNAME hr hr-head`. This replaces the entire role list. Use `none` to remove access. A manager alone has no HR workspace access.

Set FRONTEND_ORIGIN to the exact frontend origin. Use same-site HTTPS and NODE_ENV=production in production.

## Tests

After setup, run `npm test` at the root. Account and role tests use an in-memory PostgreSQL instance with synthetic data. Seven older business integration tests require a dedicated test database and are disabled by default. Do not enable RUN_DATABASE_TESTS against the shared application database.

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

The MVP focuses on authentication and RBAC, job management, candidate management, CV upload and metadata, TF-IDF plus cosine-similarity screening, job-specific skills, interviews, communication, offer generation, onboarding, employee record creation, security, testing, and documentation.

Payroll, attendance, performance management, contract renewal, full offboarding, external job-platform integrations, and advanced analytics remain future enhancements.

## AI Screening

The MVP uses:

- TF-IDF to represent CV and job-description text
- Cosine similarity to calculate relevance
- Vacancy title, description, responsibilities and skill names as the reference text
- HR review as the final decision step

In **CV Screening**, select a job with a description, responsibilities or skills and click **Run screening**. Each request considers up to 100 applications for a single vacancy. Unreadable or missing files require manual review. Scores are computed on demand without saving extracted text or changing stages. Scores measure word overlap, not hiring probability. Skill weights are not applied.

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
