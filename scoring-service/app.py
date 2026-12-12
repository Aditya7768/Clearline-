from __future__ import annotations

import os
from functools import lru_cache
from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel

MODEL_NAME = "ProsusAI/finbert"
MODEL_REVISION = os.getenv("FINBERT_MODEL_REVISION", "4556d13015211d73dccd3fdd39d39232506f3e43")
MODEL_VERSION = f"{MODEL_NAME}@{MODEL_REVISION[:10]}"

app = FastAPI(title="Clearline FinBERT Scoring Service", version="1.0.0")


class ScoreRequest(BaseModel):
    headlines: list[str]


class ScoreResult(BaseModel):
    headline: str
    positive: float
    negative: float
    neutral: float
    model_name: str
    model_version: str


@lru_cache(maxsize=1)
def load_finbert_pipeline():
    """Loads pinned ProsusAI/finbert sentiment pipeline when transformers is installed."""
    from transformers import pipeline

    return pipeline(
        "sentiment-analysis",
        model=MODEL_NAME,
        revision=MODEL_REVISION,
        top_k=None,
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "model": MODEL_VERSION}


@app.post("/score", response_model=list[ScoreResult])
def score_headlines(req: ScoreRequest) -> list[ScoreResult]:
    pipe = load_finbert_pipeline()
    outputs = pipe(req.headlines)
    results: list[ScoreResult] = []
    for text, scores in zip(req.headlines, outputs):
        probs: dict[Literal["positive", "negative", "neutral"], float] = {
            "positive": 0.0,
            "negative": 0.0,
            "neutral": 0.0,
        }
        for item in scores:
            label = str(item["label"]).lower()
            if label in probs:
                probs[label] = round(float(item["score"]), 4)
        results.append(
            ScoreResult(
                headline=text,
                positive=probs["positive"],
                negative=probs["negative"],
                neutral=probs["neutral"],
                model_name=MODEL_NAME,
                model_version=MODEL_VERSION,
            )
        )
    return results
