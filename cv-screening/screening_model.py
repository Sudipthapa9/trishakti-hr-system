"""Standalone text similarity for one job and a batch of CVs."""

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


def make_vectorizer() -> TfidfVectorizer:
    # Each batch learns its own vocabulary with stop-word removal, bigrams,
    # and sublinear term frequency scaling to reduce noise from repeated words.
    return TfidfVectorizer(
        lowercase=True,
        stop_words="english",
        ngram_range=(1, 2),  # Individual words and two-word phrases
        sublinear_tf=True,   # Dampen repeated keyword stuffing (1 + log(tf))
        use_idf=True,        # Downweight words shared across documents
        norm="l2",           # Scale each nonzero vector to unit length
    )


def score_cvs(job_description: str, cv_texts: list[str]) -> list[float]:
    """Return one similarity per CV in input order."""
    documents = [job_description, *cv_texts]
    try:
        vectors = make_vectorizer().fit_transform(documents)
    except ValueError as error:
        if "empty vocabulary" not in str(error):
            raise
        return [0.0] * len(cv_texts)

    # Row zero represents the job. Each following row represents one CV.
    return cosine_similarity(vectors[:1], vectors[1:])[0].tolist()
