import json
import os
import unittest
from io import BytesIO
from unittest.mock import patch
from urllib.error import HTTPError
from uuid import UUID

from fastapi import HTTPException
from pydantic import ValidationError

from backend.main import (
    AgentNameUpdate,
    CITY_ALIASES,
    CollegeInterestPreparation,
    CollegeInterestRequestUpdate,
    CollegeInterestSubmission,
    Preferences,
    _resolve_interest_college,
    colleges,
    complete_college_interest_request,
    get_college_interest_requests,
    get_my_college_interest_requests,
    get_current_user,
    get_optional_user,
    prepare_college_interest,
    remove_student_account,
    submit_college_interest,
    update_rag_settings,
    upload_rag_document,
)
from backend.rag import (
    _embed_texts,
    _supabase_request,
    append_assistant_memory,
    delete_student_account,
    extract_pdf_chunks,
    get_assistant_memory,
    is_rag_admin,
    mark_college_interest_request_done,
    list_student_college_interest_requests,
    verify_access_token,
)


class FakePage:
    def __init__(self, text: str):
        self.text = text

    def extract_text(self) -> str:
        return self.text


class FakeReader:
    def __init__(self, pages: list[FakePage]):
        self.pages = pages


class FakeEmbeddingResponse:
    def __enter__(self):
        return self

    def __exit__(self, _exception_type, _exception, _traceback):
        return None

    def read(self) -> bytes:
        return json.dumps({"embeddings": [{"values": [0.25] * 768}]}).encode()

class FakeAuthResponse:
    def __init__(self, user: dict):
        self.user = user

    def __enter__(self):
        return self

    def __exit__(self, _exception_type, _exception, _traceback):
        return None

    def read(self) -> bytes:
        return json.dumps(self.user).encode()


class FakeJsonResponse:
    def __init__(self, value: dict):
        self.value = value

    def __enter__(self):
        return self

    def __exit__(self, _exception_type, _exception, _traceback):
        return None

    def read(self) -> bytes:
        return json.dumps(self.value).encode()


class CollegeInterestRequestTests(unittest.TestCase):
    def setUp(self):
        self.student = {
            "id": "student-id",
            "display_name": "Asha",
            "is_anonymous": "true",
        }

    def test_college_resolution_uses_supported_catalog_and_known_aliases(self):
        college = _resolve_interest_college("IIIT Bangalore")

        self.assertIsNotNone(college)
        self.assertEqual(college["name"], "International Institute of Information Technology Bangalore")
        self.assertIsNone(_resolve_interest_college("Indian Institute of Technology Madras"))

    @patch("backend.main.create_college_interest_request")
    def test_preparing_request_is_non_writing_and_uses_verified_student_name(self, save_request_mock):
        prepared = prepare_college_interest(
            CollegeInterestPreparation(college_name="IIIT Bangalore"),
            self.student,
        )

        self.assertEqual(prepared["student_name"], "Asha")
        self.assertEqual(prepared["college_name"], "International Institute of Information Technology Bangalore")
        save_request_mock.assert_not_called()

    @patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}, clear=True)
    @patch("backend.main.create_college_interest_request")
    @patch("backend.main.generate_gemini_content", return_value=({
        "candidates": [{
            "content": {
                "parts": [{
                    "functionCall": {
                        "name": "prepare_college_interest_request",
                        "args": {"college_name": "IIIT Bangalore"},
                    },
                }],
            },
        }],
    }, "gemini-2.5-flash", False))
    @patch("backend.main.retrieve_pdf_chunks", return_value=[])
    @patch("backend.main.retrieve_colleges", return_value=[])
    @patch("backend.main.get_assistant_memory", return_value=None)
    def test_assistant_interest_tool_only_prepares_a_review_form(
        self,
        memory_mock,
        retrieve_colleges_mock,
        retrieve_pdf_chunks_mock,
        generate_content_mock,
        save_request_mock,
    ):
        from backend.main import AssistantRequest, assistant

        response = assistant(
            AssistantRequest(message="I like IIIT Bangalore", persist_memory=False),
            self.student,
        )

        self.assertIn("confirmation form is open", response["answer"])
        self.assertEqual(response["pending_action"]["type"], "college_interest")
        self.assertEqual(
            response["pending_action"]["college_name"],
            "International Institute of Information Technology Bangalore",
        )
        memory_mock.assert_called_once_with(self.student["id"])
        retrieve_colleges_mock.assert_called_once()
        retrieve_pdf_chunks_mock.assert_called_once()
        generate_content_mock.assert_called_once()
        save_request_mock.assert_not_called()

    @patch("backend.main.create_college_interest_request", return_value={"id": "request-id", "status": "pending"})
    def test_submission_requires_approval_and_saves_normalized_phone(self, save_request_mock):
        college = _resolve_interest_college("IIIT Bangalore")
        response = submit_college_interest(
            CollegeInterestSubmission(
                college_id=str(college["id"]),
                phone_number="+91 98765 43210",
                approved=True,
            ),
            self.student,
        )

        self.assertEqual(response["request"]["status"], "pending")
        save_request_mock.assert_called_once_with(
            user_id="student-id",
            student_name="Asha",
            college_id=college["id"],
            college_name=college["name"],
            phone_number="+919876543210",
        )

    def test_submission_model_rejects_missing_approval(self):
        with self.assertRaises(ValidationError):
            CollegeInterestSubmission(
                college_id="supported-college-id",
                phone_number="9876543210",
                approved=False,
            )

    @patch("backend.main.create_college_interest_request")
    def test_invalid_phone_does_not_save_a_request(self, save_request_mock):
        college = _resolve_interest_college("IIIT Bangalore")

        with self.assertRaises(HTTPException) as error:
            submit_college_interest(
                CollegeInterestSubmission(
                    college_id=str(college["id"]),
                    phone_number="abc1234",
                    approved=True,
                ),
                self.student,
            )

        self.assertEqual(error.exception.status_code, 422)
        save_request_mock.assert_not_called()

    @patch("backend.main.is_rag_admin", return_value=False)
    @patch("backend.main.list_college_interest_requests")
    def test_student_cannot_read_admin_interest_inbox(self, list_requests_mock, is_admin_mock):
        with self.assertRaises(HTTPException) as error:
            get_college_interest_requests(self.student)

        self.assertEqual(error.exception.status_code, 403)
        list_requests_mock.assert_not_called()
        is_admin_mock.assert_called_once_with(self.student)

    @patch("backend.main.is_rag_admin", return_value=True)
    @patch("backend.main.list_college_interest_requests", return_value=[{"id": "request-id"}])
    def test_verified_admin_can_read_interest_inbox(self, list_requests_mock, is_admin_mock):
        response = get_college_interest_requests({
            "id": "admin-id",
            "email": "admin@example.com",
            "email_verified": "true",
        })

        self.assertEqual(response, {"items": [{"id": "request-id"}]})
        list_requests_mock.assert_called_once_with()
        is_admin_mock.assert_called_once()

    @patch(
        "backend.main.list_student_college_interest_requests",
        return_value=[{"id": "request-id", "college_name": "College", "status": "pending"}],
    )
    def test_student_can_read_only_their_own_inquiry_history(self, list_student_requests_mock):
        response = get_my_college_interest_requests(self.student)

        self.assertEqual(response["items"][0]["id"], "request-id")
        list_student_requests_mock.assert_called_once_with("student-id")

    @patch("backend.main.is_rag_admin", return_value=False)
    @patch("backend.main.mark_college_interest_request_done")
    def test_student_cannot_mark_an_interest_request_done(self, mark_done_mock, is_admin_mock):
        with self.assertRaises(HTTPException) as error:
            complete_college_interest_request(
                UUID("7dfb3afa-8a6e-4e50-ae3f-a40b986b82f4"),
                CollegeInterestRequestUpdate(status="done"),
                self.student,
            )

        self.assertEqual(error.exception.status_code, 403)
        mark_done_mock.assert_not_called()
        is_admin_mock.assert_called_once_with(self.student)

    @patch("backend.main.is_rag_admin", return_value=True)
    @patch("backend.main.mark_college_interest_request_done", return_value={"id": "request-id", "status": "done"})
    def test_admin_can_mark_an_interest_request_done(self, mark_done_mock, is_admin_mock):
        request_id = UUID("7dfb3afa-8a6e-4e50-ae3f-a40b986b82f4")
        response = complete_college_interest_request(
            request_id,
            CollegeInterestRequestUpdate(status="done"),
            {"id": "admin-id", "email": "admin@example.com", "email_verified": "true"},
        )

        self.assertEqual(response, {"request": {"id": "request-id", "status": "done"}})
        mark_done_mock.assert_called_once_with(str(request_id))
        is_admin_mock.assert_called_once()

    @patch(
        "backend.rag._supabase_request",
        return_value=[{
            "id": "request-id",
            "student_name": "Asha",
            "college_name": "College",
            "phone_number": "9876543210",
            "status": "done",
            "created_at": "2026-12-22T00:00:00Z",
        }],
    )
    def test_marking_interest_request_done_updates_supabase(self, request_mock):
        result = mark_college_interest_request_done("request-id")

        self.assertEqual(result["status"], "done")
        request_mock.assert_called_once()
        self.assertEqual(request_mock.call_args.kwargs["method"], "PATCH")
        self.assertEqual(request_mock.call_args.kwargs["payload"], {"status": "done"})

    @patch(
        "backend.rag._supabase_request",
        return_value=[{"id": "request-id", "college_name": "College", "status": "pending", "created_at": "2026-12-22T00:00:00Z"}],
    )
    def test_student_inquiry_history_is_filtered_by_owner(self, request_mock):
        items = list_student_college_interest_requests("student-id")

        self.assertEqual(items[0]["college_name"], "College")
        self.assertIn("user_id=eq.student-id", request_mock.call_args.args[0])


class PdfChunkingTests(unittest.TestCase):
    @patch("backend.rag._supabase_request", return_value=[])
    def test_new_account_memory_is_enabled_by_default(self, supabase_request_mock):
        memory = get_assistant_memory("student-id")

        self.assertEqual(memory, {"enabled": True, "summary": "", "recent_history": []})
        supabase_request_mock.assert_called_once()

    @patch("backend.rag.get_assistant_memory", return_value={
        "enabled": False,
        "summary": "saved summary",
        "recent_history": [{"role": "user", "text": "old question"}],
    })
    @patch("backend.rag._save_assistant_memory")
    def test_paused_memory_is_not_updated(self, save_memory_mock, get_memory_mock):
        memory = append_assistant_memory("student-id", [
            {"role": "user", "text": "new question"},
            {"role": "assistant", "text": "new answer"},
        ])

        self.assertFalse(memory["enabled"])
        self.assertEqual(len(memory["recent_history"]), 1)
        save_memory_mock.assert_not_called()

    @patch("backend.rag.get_assistant_memory", return_value={
        "enabled": True,
        "summary": "earlier summary",
        "recent_history": [
            {"role": "user" if index % 2 == 0 else "assistant", "text": f"turn {index}"}
            for index in range(16)
        ],
    })
    @patch("backend.rag._summarize_chat_memory", return_value="updated summary")
    @patch("backend.rag._save_assistant_memory", side_effect=lambda _user_id, memory: memory)
    def test_long_memory_summarizes_old_turns_and_keeps_recent_eight(
        self, save_memory_mock, summarize_mock, get_memory_mock
    ):
        memory = append_assistant_memory("student-id", [
            {"role": "user", "text": "new question"},
            {"role": "assistant", "text": "new answer"},
        ])

        self.assertEqual(memory["summary"], "updated summary")
        self.assertEqual(len(memory["recent_history"]), 8)
        self.assertEqual(memory["recent_history"][-2]["text"], "new question")
        self.assertEqual(memory["recent_history"][-1]["text"], "new answer")
        summarize_mock.assert_called_once()
        save_memory_mock.assert_called_once()

    @patch("backend.rag.get_assistant_memory", return_value={
        "enabled": True,
        "summary": "earlier summary",
        "recent_history": [
            {"role": "user" if index % 2 == 0 else "assistant", "text": f"turn {index}"}
            for index in range(16)
        ],
    })
    @patch("backend.rag._summarize_chat_memory", side_effect=HTTPException(status_code=502, detail="Gemini unavailable"))
    @patch("backend.rag._save_assistant_memory", side_effect=lambda _user_id, memory: memory)
    def test_summary_failure_still_saves_latest_turns_with_warning(
        self, save_memory_mock, summarize_mock, get_memory_mock
    ):
        memory = append_assistant_memory("student-id", [
            {"role": "user", "text": "My name is Asha"},
            {"role": "assistant", "text": "Nice to meet you, Asha"},
        ])

        self.assertEqual(len(memory["recent_history"]), 16)
        self.assertEqual(memory["recent_history"][-2]["text"], "My name is Asha")
        self.assertIn("could not be summarized", memory["memory_warning"])
        save_memory_mock.assert_called_once()

    @patch.dict(os.environ, {
        "SUPABASE_URL": "https://example.supabase.co",
        "SUPABASE_PUBLISHABLE_KEY": "test-publishable",
        "SUPABASE_SECRET_KEY": "sb_secret_test",
    }, clear=True)
    @patch("backend.rag.urlopen")
    def test_missing_memory_table_returns_migration_guidance(self, urlopen_mock):
        upstream_error = HTTPError(
            "https://example.supabase.co/rest/v1/rag_chat_memory",
            404,
            "Not Found",
            {},
            BytesIO(b'{"code":"PGRST205"}'),
        )
        self.addCleanup(upstream_error.close)
        urlopen_mock.side_effect = upstream_error

        with self.assertRaises(HTTPException) as error:
            _supabase_request("/rest/v1/rag_chat_memory?select=enabled")

        self.assertIn("Apply the assistant chat-memory migration", error.exception.detail)

    def test_college_catalog_supports_delhi_and_all_four_cities(self):
        self.assertIn("new delhi", CITY_ALIASES["delhi"])
        self.assertTrue(colleges(search="Delhi")["items"])

        preferences = Preferences(
            academic_status="12th Passed",
            branches=["Computer Science Engineering (CSE)"],
            cities=["Pune", "Bengaluru", "Noida", "Delhi"],
        )
        self.assertEqual(len(preferences.cities), 4)

    def test_chat_can_remain_anonymous_but_library_requires_sign_in(self):
        self.assertIsNone(get_optional_user(None))

        with self.assertRaises(HTTPException) as error:
            get_current_user(None)

        self.assertEqual(error.exception.status_code, 401)

    @patch("backend.rag.PdfReader")
    def test_chunks_keep_page_numbers_and_overlapping_context(self, reader_factory):
        reader_factory.return_value = FakeReader([FakePage("college facts " * 150)])

        chunks = extract_pdf_chunks(b"%PDF-1.7 test document")

        self.assertGreater(len(chunks), 1)
        self.assertTrue(all(chunk["page_number"] == 1 for chunk in chunks))
        self.assertIn(chunks[1]["content"][:100], chunks[0]["content"])

    def test_rejects_non_pdf_upload(self):
        with self.assertRaises(HTTPException) as error:
            extract_pdf_chunks(b"not a PDF")

        self.assertEqual(error.exception.status_code, 415)

    @patch("backend.rag.PdfReader")
    def test_rejects_scanned_or_empty_pdf_without_ocr(self, reader_factory):
        reader_factory.return_value = FakeReader([FakePage("")])

        with self.assertRaises(HTTPException) as error:
            extract_pdf_chunks(b"%PDF-1.7 test document")

        self.assertEqual(error.exception.status_code, 422)
        self.assertIn("OCR is not supported", error.exception.detail)

    @patch.dict(os.environ, {
        "SUPABASE_URL": "https://example.supabase.co",
        "SUPABASE_PUBLISHABLE_KEY": "test-publishable",
        "SUPABASE_SECRET_KEY": "test-secret",
        "GEMINI_API_KEY": "test-gemini",
    })
    @patch("backend.rag.urlopen", return_value=FakeEmbeddingResponse())
    def test_embedding_request_uses_retrieval_task_and_768_dimensions(self, urlopen_mock):
        vectors = _embed_texts(["A college fee question"], "QUESTION_ANSWERING")

        payload = json.loads(urlopen_mock.call_args.args[0].data)
        self.assertEqual(payload["requests"][0]["taskType"], "QUESTION_ANSWERING")
        self.assertEqual(payload["requests"][0]["outputDimensionality"], 768)
        self.assertEqual(len(vectors[0]), 768)
        self.assertEqual(urlopen_mock.call_args.args[0].headers["X-goog-api-key"], "test-gemini")

    @patch.dict(os.environ, {"RAG_ADMIN_EMAILS": "admin@example.com"})
    def test_admin_requires_a_verified_allowlisted_email(self):
        self.assertFalse(is_rag_admin({"email": "admin@example.com", "email_verified": "false"}))
        self.assertTrue(is_rag_admin({"email": "admin@example.com", "email_verified": "true"}))

    @patch.dict(os.environ, {"RAG_ADMIN_EMAILS": ""}, clear=True)
    def test_requested_admin_email_is_the_default_allowlist(self):
        self.assertTrue(is_rag_admin({
            "email": "piyushkumaryadav2027@gmail.com",
            "email_verified": "true",
        }))

    @patch.dict(os.environ, {
        "SUPABASE_URL": "https://example.supabase.co",
        "SUPABASE_PUBLISHABLE_KEY": "test-publishable",
    }, clear=True)
    @patch("backend.rag.urlopen", return_value=FakeAuthResponse({
        "id": "student-user-id",
        "is_anonymous": True,
        "user_metadata": {"display_name": "Asha"},
    }))
    def test_verifies_name_only_anonymous_student_identity(self, urlopen_mock):
        user = verify_access_token("valid-anonymous-token")
        request_headers = {key.lower(): value for key, value in urlopen_mock.call_args.args[0].headers.items()}

        self.assertEqual(user["id"], "student-user-id")
        self.assertEqual(user["email"], "")
        self.assertEqual(user["display_name"], "Asha")
        self.assertEqual(user["is_anonymous"], "true")
        self.assertEqual(request_headers["apikey"], "test-publishable")

    @patch.dict(os.environ, {
        "SUPABASE_URL": "https://example.supabase.co",
        "SUPABASE_PUBLISHABLE_KEY": "test-publishable",
        "SUPABASE_SECRET_KEY": "sb_secret_test",
    }, clear=True)
    @patch("backend.rag.urlopen", return_value=FakeAuthResponse({"agent_name": "Asha"}))
    def test_new_supabase_secret_key_is_not_sent_as_a_bearer_token(self, urlopen_mock):
        response = _supabase_request("/rest/v1/rag_settings")
        request = urlopen_mock.call_args.args[0]
        request_headers = {key.lower(): value for key, value in request.headers.items()}

        self.assertEqual(response, {"agent_name": "Asha"})
        self.assertEqual(request_headers["apikey"], "sb_secret_test")
        self.assertNotIn("authorization", request_headers)

    @patch.dict(os.environ, {
        "SUPABASE_URL": "https://example.supabase.co",
        "SUPABASE_PUBLISHABLE_KEY": "test-publishable",
        "SUPABASE_SECRET_KEY": "test-secret",
    })
    @patch("backend.rag._supabase_request")
    @patch("backend.rag.delete_document")
    @patch("backend.rag.list_documents", return_value=[
        {"id": "private-pdf", "scope": "private"},
        {"id": "shared-pdf", "scope": "shared"},
    ])
    def test_account_deletion_removes_private_documents_before_auth_user(
        self, list_documents_mock, delete_document_mock, supabase_request_mock
    ):
        user = {"id": "student-id", "is_anonymous": "true"}

        delete_student_account(user)

        list_documents_mock.assert_called_once_with(user)
        delete_document_mock.assert_called_once_with("private-pdf", user)
        supabase_request_mock.assert_called_once_with(
            "/auth/v1/admin/users/student-id",
            method="DELETE",
        )

    def test_account_deletion_rejects_non_anonymous_users(self):
        with self.assertRaises(HTTPException) as error:
            delete_student_account({"id": "admin-id", "is_anonymous": "false"})

        self.assertEqual(error.exception.status_code, 403)

    @patch("backend.main.delete_student_account")
    def test_account_delete_endpoint_rejects_non_anonymous_users(self, delete_account_mock):
        with self.assertRaises(HTTPException) as error:
            remove_student_account({"id": "admin-id", "is_anonymous": "false"})

        self.assertEqual(error.exception.status_code, 403)
        delete_account_mock.assert_not_called()

    @patch("backend.main.is_rag_admin", return_value=False)
    def test_student_cannot_upload_college_pdfs(self, is_admin_mock):
        with self.assertRaises(HTTPException) as error:
            upload_rag_document(
                file=None,
                title="Student upload",
                scope="private",
                academic_year="2026-27",
                college_id=None,
                source_url=None,
                user={"id": "student-id", "is_anonymous": "true"},
            )

        self.assertEqual(error.exception.status_code, 403)
        is_admin_mock.assert_called_once()

    @patch.dict(os.environ, {"RAG_ADMIN_EMAILS": "admin@example.com"})
    @patch("backend.main.set_agent_name", return_value="Alex")
    def test_only_verified_admin_can_update_agent_name(self, set_agent_name_mock):
        response = update_rag_settings(
            AgentNameUpdate(agent_name="  Alex  "),
            {"email": "admin@example.com", "email_verified": "true"},
        )

        self.assertEqual(response, {"agent_name": "Alex"})
        set_agent_name_mock.assert_called_once_with("Alex")

        with self.assertRaises(HTTPException) as error:
            update_rag_settings(
                AgentNameUpdate(agent_name="Alex"),
                {"email": "admin@example.com", "email_verified": "false"},
            )
        self.assertEqual(error.exception.status_code, 403)
        set_agent_name_mock.assert_called_once()

    @patch.dict(os.environ, {"SUPABASE_URL": ""}, clear=True)
    def test_chat_keeps_existing_catalog_path_when_rag_is_not_configured(self):
        from backend.rag import retrieve_pdf_chunks

        self.assertEqual(retrieve_pdf_chunks("What are the fees?", None), [])


if __name__ == "__main__":
    unittest.main()
