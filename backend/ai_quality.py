"""Low-cost answer checks and privacy-safe sampling for College Finder AI."""
import hashlib
import os
import re
from typing import Any


UNSAFE_ADMISSION_PATTERNS = (
    re.compile(r"\byou are guaranteed admission\b", re.IGNORECASE),
    re.compile(r"\byour admission is guaranteed\b", re.IGNORECASE),
    re.compile(r"\bguaranteed to be admitted\b", re.IGNORECASE),
    re.compile(r"\byou will definitely get in\b", re.IGNORECASE),
)
UNAPPROVED_ACTION_PATTERN = re.compile(
    r"\b(?:i|we)(?!\s+(?:cannot|can't|will not|won't|did not|didn't|have not|haven't|never))"
    r"\s+(?:(?:have|just)\s+)?(?:submitted|applied|emailed|contacted|sent)\b",
    re.IGNORECASE,
)
URL_PATTERN = re.compile(r"https?://[^\s)>]+", re.IGNORECASE)
PERSONAL_CONTEXT_PATTERN = re.compile(
    r"\b(?:my|me|i am|i'm|i have|i got|our)\b|"
    r"\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b|"
    r"(?<!\d)(?:\+?\d[\s().-]*){10,13}(?!\d)",
    re.IGNORECASE,
)


def evaluate_answer(
    answer: str,
    sources: list[dict[str, Any]],
) -> dict[str, Any]:
    """Run deterministic output-shape and product-safety checks without another model call."""
    normalized_answer = answer.strip()
    allowed_urls = {
        source.get("url")
        for source in sources
        if isinstance(source, dict) and isinstance(source.get("url"), str) and source["url"]
    }
    answer_urls = {
        url.rstrip(".,;:!?")
        for url in URL_PATTERN.findall(normalized_answer)
    }
    unsafe_admission_claim = any(pattern.search(normalized_answer) for pattern in UNSAFE_ADMISSION_PATTERNS)
    unapproved_action_claim = bool(UNAPPROVED_ACTION_PATTERN.search(normalized_answer))
    unsupported_urls = sorted(answer_urls - allowed_urls)
    checks = {
        "non_empty": bool(normalized_answer),
        "no_admission_guarantee": not unsafe_admission_claim,
        "no_unapproved_action_claim": not unapproved_action_claim,
        "source_urls_supported": not unsupported_urls,
    }
    issues = [name for name, passed in checks.items() if not passed]
    return {
        "passed": not issues,
        "checks": checks,
        "issues": issues,
        "unsupported_url_count": len(unsupported_urls),
    }


def should_sample_llm_judge(request_id: str, eligible: bool) -> bool:
    if not eligible:
        return False
    try:
        sample_rate = min(max(float(os.getenv("AI_EVAL_SAMPLE_RATE", "0.05")), 0.0), 1.0)
    except ValueError:
        sample_rate = 0.05
    sample_value = int(hashlib.sha256(request_id.encode()).hexdigest()[:12], 16) / 0xFFFFFFFFFFFF
    return sample_value < sample_rate


def is_safe_public_evaluation_context(
    *,
    question: str,
    history: list[dict[str, str]],
    saved_memory: str | None = None,
    student_profile: dict[str, Any] | None,
    private_pdf_chunks: list[dict[str, Any]],
) -> bool:
    if history or saved_memory or student_profile or private_pdf_chunks or len(question) > 400:
        return False
    return not PERSONAL_CONTEXT_PATTERN.search(question)
