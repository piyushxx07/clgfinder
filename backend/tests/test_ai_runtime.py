import json
import os
import unittest
from io import BytesIO
from urllib.error import HTTPError
from unittest.mock import patch

from backend.ai_quality import evaluate_answer, is_safe_public_evaluation_context, should_sample_llm_judge
from backend.ai_runtime import classify_query, configured_models, generate_gemini_content, log_ai_event


class FakeModelResponse:
    def __init__(self, value: dict):
        self.value = value

    def __enter__(self):
        return self

    def __exit__(self, _exception_type, _exception, _traceback):
        return None

    def read(self) -> bytes:
        return json.dumps(self.value).encode()


class GeminiRoutingTests(unittest.TestCase):
    def test_routes_short_questions_to_simple_and_complex_questions_to_complex(self):
        self.assertEqual(classify_query("What are the branches at IIIT Delhi?"), "simple")
        self.assertEqual(classify_query("Compare fees and placement tradeoffs for these colleges"), "complex")

    @patch.dict(os.environ, {
        "GEMINI_MODEL": "legacy-flash",
        "GEMINI_MODEL_SIMPLE": "fast-model",
        "GEMINI_MODEL_COMPLEX": "deep-model",
    }, clear=True)
    def test_model_configuration_keeps_legacy_simple_model_override(self):
        self.assertEqual(configured_models("simple"), ("fast-model", "deep-model"))
        self.assertEqual(configured_models("complex"), ("deep-model", "fast-model"))

    @patch.dict(os.environ, {
        "GEMINI_MODEL_SIMPLE": "fast-model",
        "GEMINI_MODEL_COMPLEX": "deep-model",
        "AI_PROVIDER_RETRIES": "0",
    }, clear=True)
    @patch("backend.ai_runtime.urllib.request.urlopen")
    def test_unavailable_primary_model_fails_over_to_other_gemini_model(self, urlopen_mock):
        rejected = HTTPError(
            "https://generativelanguage.googleapis.com/v1beta/models/fast-model:generateContent",
            404,
            "Not Found",
            {},
            BytesIO(b"model unavailable"),
        )
        self.addCleanup(rejected.close)
        urlopen_mock.side_effect = [
            rejected,
            FakeModelResponse({"candidates": [{"content": {"parts": [{"text": "fallback answer"}]}}]}),
        ]

        result, model, fallback_used = generate_gemini_content(
            {"contents": []},
            api_key="test-key",
            route="simple",
            request_id="request-id",
        )

        self.assertEqual(model, "deep-model")
        self.assertTrue(fallback_used)
        self.assertEqual(result["candidates"][0]["content"]["parts"][0]["text"], "fallback answer")
        self.assertEqual(urlopen_mock.call_count, 2)

    @patch.dict(os.environ, {
        "GEMINI_MODEL_SIMPLE": "fast-model",
        "GEMINI_MODEL_COMPLEX": "fast-model",
        "AI_PROVIDER_RETRIES": "1",
    }, clear=True)
    @patch("backend.ai_runtime.time.sleep")
    @patch("backend.ai_runtime.urllib.request.urlopen")
    def test_transient_timeout_retries_the_selected_gemini_model(
        self,
        urlopen_mock,
        sleep_mock,
    ):
        urlopen_mock.side_effect = [
            TimeoutError("provider timed out"),
            FakeModelResponse({"candidates": [{"content": {"parts": [{"text": "recovered"}]}}]}),
        ]

        result, model, fallback_used = generate_gemini_content(
            {"contents": []},
            api_key="test-key",
            route="simple",
            request_id="request-id",
        )

        self.assertEqual(model, "fast-model")
        self.assertFalse(fallback_used)
        self.assertEqual(result["candidates"][0]["content"]["parts"][0]["text"], "recovered")
        self.assertEqual(urlopen_mock.call_count, 2)
        sleep_mock.assert_called_once()

    @patch.dict(os.environ, {
        "GEMINI_MODEL_SIMPLE": "fast-model",
        "GEMINI_MODEL_COMPLEX": "deep-model",
        "AI_PROVIDER_RETRIES": "0",
    }, clear=True)
    @patch("backend.ai_runtime.urllib.request.urlopen", side_effect=TimeoutError("down"))
    def test_returns_none_after_both_models_fail(self, urlopen_mock):
        result, model, fallback_used = generate_gemini_content(
            {"contents": []},
            api_key="test-key",
            route="complex",
            request_id="request-id",
        )

        self.assertIsNone(result)
        self.assertIsNone(model)
        self.assertFalse(fallback_used)
        self.assertEqual(urlopen_mock.call_count, 2)

    def test_structured_ai_logs_do_not_include_raw_prompt_text(self):
        prompt = "My private question must not appear in logs"
        with self.assertLogs("college_finder.ai", level="INFO") as captured:
            log_ai_event("request_started", question_hash="hashed-value")

        self.assertIn("request_started", captured.output[0])
        self.assertNotIn(prompt, captured.output[0])


class AnswerQualityTests(unittest.TestCase):
    def test_deterministic_evaluation_flags_unsafe_claims_and_unlisted_urls(self):
        result = evaluate_answer(
            "You are guaranteed admission. Apply at https://unknown.example/apply",
            [],
        )

        self.assertFalse(result["passed"])
        self.assertIn("no_admission_guarantee", result["issues"])
        self.assertIn("source_urls_supported", result["issues"])

    def test_public_eval_context_rejects_personal_history_profile_and_contact_data(self):
        safe = is_safe_public_evaluation_context(
            question="What branches are listed at IIIT Delhi?",
            history=[],
            student_profile=None,
            private_pdf_chunks=[],
        )
        private = is_safe_public_evaluation_context(
            question="What branches are listed at IIIT Delhi?",
            history=[{"role": "user", "text": "My name is Asha"}],
            student_profile=None,
            private_pdf_chunks=[],
        )
        personal_contact = is_safe_public_evaluation_context(
            question="Can you call me at 9876543210?",
            history=[],
            student_profile=None,
            private_pdf_chunks=[],
        )
        saved_memory = is_safe_public_evaluation_context(
            question="Which colleges are in Delhi?",
            history=[],
            saved_memory="The student prefers colleges near their home.",
            student_profile=None,
            private_pdf_chunks=[],
        )

        self.assertTrue(safe)
        self.assertFalse(private)
        self.assertFalse(personal_contact)
        self.assertFalse(saved_memory)

    @patch.dict(os.environ, {"AI_EVAL_SAMPLE_RATE": "0"})
    def test_sampled_judge_can_be_disabled(self):
        self.assertFalse(should_sample_llm_judge("request-id", eligible=True))

    @patch.dict(os.environ, {"AI_EVAL_SAMPLE_RATE": "1"})
    def test_sampled_judge_can_run_on_every_eligible_public_response(self):
        self.assertTrue(should_sample_llm_judge("request-id", eligible=True))
        self.assertFalse(should_sample_llm_judge("request-id", eligible=False))


if __name__ == "__main__":
    unittest.main()
