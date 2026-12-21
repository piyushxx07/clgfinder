"""Provider routing, bounded Gemini retries, and privacy-conscious AI event logs."""
import json
import logging
import os
import time
import urllib.error
import urllib.request
from typing import Any

LOGGER = logging.getLogger("college_finder.ai")
TRANSIENT_HTTP_STATUSES = {408, 429, 500, 502, 503, 504}
COMPLEX_QUERY_MARKERS = (
    "compare",
    "comparison",
    "trade-off",
    "tradeoff",
    "pros and cons",
    "step by step",
    "in detail",
    "analyze",
    "analyse",
    "admission",
    "eligible",
    "eligibility",
    "cutoff",
    "admission chance",
    "scholarship",
    "placement outcome",
    "recommend",
    "rank",
    "which is best for me",
    "plan",
)


def log_ai_event(event: str, **fields: Any) -> None:
    """Write structured metadata only; never include prompts, answers, or tool arguments."""
    LOGGER.info(
        "%s",
        json.dumps(
            {"component": "college_finder_ai", "event": event, **fields},
            ensure_ascii=True,
            sort_keys=True,
            default=str,
        ),
    )


def classify_query(question: str) -> str:
    normalized = " ".join(question.casefold().split())
    if (
        len(normalized) > 320
        or normalized.count("?") > 1
        or any(marker in normalized for marker in COMPLEX_QUERY_MARKERS)
    ):
        return "complex"
    return "simple"


def configured_models(route: str) -> tuple[str, str]:
    simple = (
        os.getenv("GEMINI_MODEL_SIMPLE")
        or os.getenv("GEMINI_MODEL")
        or "gemini-2.5-flash"
    )
    complex_model = os.getenv("GEMINI_MODEL_COMPLEX", "gemini-2.5-pro")
    if route == "complex":
        return complex_model, simple
    return simple, complex_model


def _retry_limit() -> int:
    try:
        return min(max(int(os.getenv("AI_PROVIDER_RETRIES", "1")), 0), 2)
    except ValueError:
        log_ai_event("configuration_warning", setting="AI_PROVIDER_RETRIES")
        return 1


def _request_timeout() -> float:
    try:
        return min(max(float(os.getenv("AI_PROVIDER_TIMEOUT_SECONDS", "25")), 1), 60)
    except ValueError:
        log_ai_event("configuration_warning", setting="AI_PROVIDER_TIMEOUT_SECONDS")
        return 25


def generate_gemini_content(
    payload: dict[str, Any],
    *,
    api_key: str,
    route: str,
    request_id: str,
    stage: str = "answer",
) -> tuple[dict[str, Any] | None, str | None, bool]:
    """Try the routed Gemini model, retry transient failures, then try the alternate Gemini model."""
    primary, fallback = configured_models(route)
    models = list(dict.fromkeys((primary, fallback)))
    retries = _retry_limit()
    timeout = _request_timeout()

    for model_index, model in enumerate(models):
        used_fallback = model_index > 0
        for attempt in range(retries + 1):
            started = time.monotonic()
            request = urllib.request.Request(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                data=json.dumps(payload).encode(),
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": api_key,
                },
                method="POST",
            )
            try:
                with urllib.request.urlopen(request, timeout=timeout) as response:
                    result = json.loads(response.read())
                if not isinstance(result, dict):
                    raise json.JSONDecodeError("Expected a JSON object", "", 0)
                candidates = result.get("candidates")
                if (
                    not isinstance(candidates, list)
                    or not candidates
                    or not isinstance(candidates[0], dict)
                    or not isinstance(candidates[0].get("content"), dict)
                    or not isinstance(candidates[0]["content"].get("parts"), list)
                ):
                    raise json.JSONDecodeError("Gemini response has no content parts", "", 0)
                usage = result.get("usageMetadata")
                usage = usage if isinstance(usage, dict) else {}
                log_ai_event(
                    "provider_attempt",
                    request_id=request_id,
                    stage=stage,
                    provider="gemini",
                    model=model,
                    attempt=attempt + 1,
                    outcome="success",
                    latency_ms=round((time.monotonic() - started) * 1000),
                    fallback=used_fallback,
                    prompt_tokens=usage.get("promptTokenCount"),
                    output_tokens=usage.get("candidatesTokenCount"),
                )
                return result, model, used_fallback
            except urllib.error.HTTPError as error:
                retryable = error.code in TRANSIENT_HTTP_STATUSES
                log_ai_event(
                    "provider_attempt",
                    request_id=request_id,
                    stage=stage,
                    provider="gemini",
                    model=model,
                    attempt=attempt + 1,
                    outcome="http_error",
                    status=error.code,
                    retryable=retryable,
                    latency_ms=round((time.monotonic() - started) * 1000),
                    fallback=used_fallback,
                )
                if not retryable or attempt >= retries:
                    break
                retry_after = error.headers.get("Retry-After") if error.headers else None
                try:
                    delay = min(max(float(retry_after), 0), 1.5) if retry_after else 0.25 * (2 ** attempt)
                except ValueError:
                    delay = 0.25 * (2 ** attempt)
                time.sleep(delay)
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
                log_ai_event(
                    "provider_attempt",
                    request_id=request_id,
                    stage=stage,
                    provider="gemini",
                    model=model,
                    attempt=attempt + 1,
                    outcome="transport_or_json_error",
                    error_type=type(error).__name__,
                    retryable=True,
                    latency_ms=round((time.monotonic() - started) * 1000),
                    fallback=used_fallback,
                )
                if attempt >= retries:
                    break
                time.sleep(0.25 * (2 ** attempt))

    return None, None, False
