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
docker-compose.yml       Main stack: databases, Keycloak, and screening
```

## Prerequisites

- Node.js 20 or newer
- npm
- Docker Desktop with Docker Compose
- A local Keycloak development configuration

## Local Setup

Run Docker Compose commands from the repository root using the root `docker-compose.yml`. Install npm dependencies separately in `backend/` and `frontend/`; there is no root npm application.

`infrastructure/keycloak/docker-compose.yml` belongs to an older, separate stack. Its `keycloak-keycloak-1` and `keycloak-postgres-1` containers were still running during the 2 November 2026 cleanup. Keep that configuration until its users and database have been reviewed for retirement. Do not remove its volumes merely to tidy the project.

1. Create local environment files from the documented variable names. Keep real values only in ignored `.env` files.
2. Start the local infrastructure:

   ```bash
   docker compose up -d postgres app-postgres keycloak
   ```

3. Start the backend:

   ```bash
   cd backend
   npm install
   npm run dev
   ```

4. Start the frontend in a second terminal:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

The development services use these local addresses:

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:4000`
- Keycloak: `http://localhost:8080`

The ports and URLs are development defaults. Do not expose them as production configuration.

## Review local sign-in before switching

Keycloak remains the default. To preview the local form in PowerShell, run these commands in a new terminal.

```powershell
cd frontend
$env:VITE_AUTH_MODE = "local"
npm run dev
```

Open http://localhost:5173/ and inspect the form. Close this terminal to discard the override. Signing in and saving a password require migration 012. Do not activate accounts during a preview.

### Permission checks

With the local Compose app database running on port 5433, run the integration test from the repository root. It uses a temporary schema inside a rolled-back transaction and a test signing key.

```powershell
cd backend
$env:TEST_LOCAL_AUTH = "1"
node --env-file=../.env --test tests/local-auth.test.js
```

### Rollout after review

1. Apply `backend/migrations/012_local_auth.sql` to the approved application database. Keep the private schema outside the public API. Set `FRONTEND_ORIGIN` to the exact browser origin. Use same-site HTTPS and `NODE_ENV=production` in production.
2. Set `LOCAL_AUTH_ENABLED=true` and restart the backend. Set `VITE_AUTH_MODE=local` and restart or rebuild the frontend. Keep Keycloak running with `ALLOW_KEYCLOAK=true`. Each existing user verifies their account once and sets a new password. Their subject ID and effective app roles come from the signed token. Existing accounts cannot be overwritten through activation.
3. Compare each user's access with Keycloak. HR and HR Head have workspace access. A manager alone or an account without an HR role sees pending access. The HR-only and manager-only test endpoints require their exact roles.
4. Roles are copied once. During coexistence, apply role changes and suspensions in both systems and revoke affected local sessions. Local passwords and accounts currently require administrator support for recovery and provisioning. Verify those procedures and real user logins before retiring Keycloak.
5. After verification, disable token access with `ALLOW_KEYCLOAK=false` and hide activation with `VITE_ALLOW_ACTIVATION=false`. Keep the original identity database for rollback. To restore the old UI, enable Keycloak on the backend and set `VITE_AUTH_MODE=keycloak` on the frontend.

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

The MVP focuses on authentication and RBAC, job management, candidate management, CV upload and metadata, TF-IDF plus cosine-similarity screening, required-skill checks, interviews, communication, offer generation, onboarding, employee record creation, security, testing, and documentation.

Payroll, attendance, performance management, contract renewal, full offboarding, external job-platform integrations, and advanced analytics remain future enhancements.

## AI Screening

The MVP uses:

- TF-IDF to represent CV and job-description text
- Cosine similarity to calculate relevance
- Explicit required-skill checks and configurable business weighting
- HR review as the final decision step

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
