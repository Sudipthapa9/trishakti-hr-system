# Trishakti HR System

Trishakti HR is a recruitment and employee records application for Trikshati Poly Packs. It includes a public careers page and a staff workspace for jobs, applications, CV screening, interviews, candidate communication, offers, and confirmed hires.

The current screening service compares CV text with a job using TF-IDF and cosine similarity. Its score is a review aid, **not** a hiring decision. HR chooses who advances.

## Run locally

You need Node.js 22.13 or later, npm, Python 3.12–3.14 with `pip` and `venv`, and a configured PostgreSQL database. The project runs without Docker.

1. Copy `backend/.env.example` to `backend/.env`. Set `DATABASE_URL` to the PostgreSQL connection string. Add the Brevo settings if you want email delivery.
2. If this is a new database, apply the numbered SQL files in `backend/migrations/` in order, from `001` through `019`. Startup does not apply migrations or create staff accounts. Migration `019` removes the unused onboarding schema and retired job settings.
3. From the repository root, run:

   ```sh
   npm run dev
   ```

Open <http://localhost:5173/> after the ready message. The launcher starts the React frontend on port 5173, the Express API on port 4000, and the local Python screening service on port 8000. On first run it installs missing dependencies and creates `cv-screening/.venv`. Press Ctrl+C in that terminal to stop them. If a port is already in use, stop the previous project process before starting another one.

See [SETUP.md](SETUP.md) for account administration, environment details, and testing commands.
For a step-by-step Windows handoff, see [Trishakti-Setup.txt](Trishakti-Setup.txt).

## How recruitment works

1. HR creates and opens a job. Applicants submit a form and CV through the public careers page. The application acknowledgement is submitted by email for real addresses.
2. In **Recruitment**, HR reviews applications and their private CVs. Screening runs automatically for missing or outdated scores when a job's screening view opens; HR can also rescreen. Missing or unreadable CV text is marked for manual review.
3. HR shortlists or rejects an applicant. Those decisions submit the matching email. A shortlisted applicant can be scheduled for an interview.
4. HR schedules or reschedules an interview and sends its details by email. After the interview ends, HR marks it complete and records **Passed**, **Rejected**, or **Another interview**. Passed and rejected decisions submit result emails; another interview returns the application to scheduling.
5. Passed candidates appear as ready for an offer. HR reviews the saved offer PDF and confirms **Send offer**. The email includes that PDF and asks the candidate to review, sign, and return it by the expiry date.
6. HR records the candidate's offer response. A recorded acceptance can be confirmed as a hire, creating an employee record. A Brevo acceptance or a screening score alone never hires anyone.

The **Communication** page keeps candidate email history and delivery checks. Brevo accepting a message means it accepted the send request; check delivery history for later delivery or bounce events. Demo addresses ending in `.invalid` do not receive email.

Recruitment uses application records directly. The former standalone candidate profile API and Pipeline page are no longer part of the active workflow. Old database migrations remain in place because existing data may depend on them.

## Staff access

Staff sign in with the application's own account system. New signups require approval before HR access. The approver can accept or reject the request; approved accounts receive the `hr` role. The `hr-head` role is assigned separately by an administrator. Password reset links are sent through Brevo to the account's recovery email. HR routes enforce roles on the API as well as in the interface.

Keep `DATABASE_URL`, Brevo keys, passwords, CVs, and employee records out of Git. Only the placeholder `.env.example` files should be committed.

## Tests

From the repository root:

```sh
npm test
npm run test:screening
npm --prefix frontend run build
npm --prefix frontend run lint
npm --prefix backend run email:check
```

`npm test` runs backend and frontend tests plus the Python screening tests. Some database integration tests are skipped unless `RUN_DATABASE_TESTS=1` is set; use only a dedicated test database for those. `test:screening` exercises the Express-to-Python integration with synthetic CVs. `email:check` verifies the Brevo connection and sender without sending mail.

## Repository map

| Path | Purpose |
| --- | --- |
| `frontend/` | React, TypeScript, Vite, public pages, and staff workspace |
| `backend/` | Express API, account and role checks, PostgreSQL queries, migrations, and Brevo delivery |
| `cv-screening/` | Local Python CV text extraction and similarity scoring service |
| `scripts/dev.mjs` | Starts and checks all three local services |
| `SETUP.md` | Detailed local setup and administration guide |

## Remaining work

The end-to-end recruitment workflow is ready for manual QA. CV screening still needs focused work on extraction quality, score usefulness, and review of real-world CV formats. Scores must continue to support HR review rather than automatically accept or reject candidates.
