# CV Screening Service

From the project root, run `npm run dev` to launch the frontend, Express API and this local Python service. See http://127.0.0.1:8000/docs for the API and http://127.0.0.1:8000/health for readiness.

The protected Express route reads a job’s attached CVs one at a time. POST /extract accepts raw PDF or DOCX bytes up to 10 MiB. It returns text or flags a file for manual review. Scanned images without text, encrypted PDFs, PDFs over 50 pages and documents beyond the 100,000-character limit need manual review. Keep this internal service bound to loopback. It does not store files or decide which candidates advance.

## Screen candidates

Send extracted text to `POST /screen`:

```json
{
  "job_description": "Seeking a Python developer with SQL experience.",
  "candidates": [
    {
      "candidate_id": "candidate-001",
      "cv_text": "Software developer with Python and SQL experience."
    },
    {
      "candidate_id": "candidate-002",
      "cv_text": "Experienced graphic designer."
    }
  ]
}
```

Read the ranked results from `data.results` and extracted text from `data.text`. The API forwards the request ID to both operations. See [response conventions](../ERROR_CODES.md).

Each result contains a similarity score from `0` to `1` and is ordered from
highest to lowest. A score is **not** a probability or a hiring recommendation.
The service processes submitted CV text in memory and does not store or log it.
Use only approved data and keep a human reviewer responsible for hiring
decisions.
