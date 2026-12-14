# Baseline CV/JD text similarity service.
from fastapi import FastAPI, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from documents import extract_text
from pydantic import BaseModel, Field
from screening_model import score_cvs


# Create the standalone API application; this module does not call the Node backend.
app = FastAPI(title="Trishakti CV Screening", version="0.1.0")


# Validate each identifier and its already-extracted CV text at the API boundary.
class CandidateText(BaseModel):
    # Bound identifier size independently of the submitted document.
    candidate_id: str = Field(min_length=1, max_length=100)
    # Limit text size; PDF/DOCX extraction must occur before this API is called.
    cv_text: str = Field(min_length=1, max_length=100_000)


# Require a job description and between one and 100 candidate documents.
class ScreeningRequest(BaseModel):
    # Use this document as the reference for every candidate comparison.
    job_description: str = Field(min_length=1, max_length=100_000)
    # Bound batch size to limit the work performed in one screening request.
    candidates: list[CandidateText] = Field(min_length=1, max_length=100)


# Associate each similarity measurement with its original candidate identifier.
class CandidateScore(BaseModel):
    candidate_id: str
    # Return similarity rather than a calibrated probability of hiring success.
    similarity_score: float


# Describe the scoring method and make the score interpretation explicit.
class ScreeningResponse(BaseModel):
    # Identify the algorithm so consuming interfaces can label the result correctly.
    scoring_method: str
    # Keep clients informed that the score is not a probability.
    scores_are_probabilities: bool
    # Return candidate-score pairs in ranking order.
    results: list[CandidateScore]


# Expose a lightweight health endpoint without processing any CV text.
@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


# Validate input and serialize output with the declared response model.
@app.post("/screen", response_model=ScreeningResponse)
def screen_candidates(request: ScreeningRequest) -> ScreeningResponse:
    scores = score_cvs(request.job_description, [c.cv_text for c in request.candidates])

    # Pair scores with candidates and sort from highest similarity to lowest.
    ranked_candidates = sorted(
        zip(request.candidates, scores),
        key=lambda candidate_and_score: candidate_and_score[1],
        reverse=True,
    )

    # Return identifiers and scores only; this function does not persist CV text.
    return ScreeningResponse(
        scoring_method="tfidf_cosine_similarity",
        scores_are_probabilities=False,
        results=[
            CandidateScore(
                candidate_id=candidate.candidate_id,
                similarity_score=score,
            )
            for candidate, score in ranked_candidates
        ],
    )


@app.post("/extract")
async def extract_resume(request: Request) -> dict[str, str]:
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > 10 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="File too large")
        content.extend(chunk)
    try:
        text = await run_in_threadpool(extract_text, bytes(content))
    except Exception as exc:
        # Malformed, encrypted and image-only resumes need human review.
        raise HTTPException(status_code=422, detail="Manual review required") from exc
    return {"text": text}
