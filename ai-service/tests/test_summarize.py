import base64
import json

import pytest

from app.config import Settings, get_settings
from app.redact import medical_text
from app.results import read_result
from app.setup import add_missing
from tests.conftest import KEY, MODEL_KEY, Model
from tests.samples import LAB_REPORT, PRESCRIPTION, as_file, letter_by_letter_pdf, scan, text_pdf
from tests.test_suggest import BLOOD_COUNT, DISCHARGE, SPUTUM


def ask(client, content: bytes, words=("Sample Patient",)):
    header = base64.b64encode(json.dumps(list(words)).encode()).decode()
    return client.post("/summarize", content=content, headers={"X-Private-Words": header})


def table_pdf(text: str) -> bytes:
    return letter_by_letter_pdf(text, "")


def says(summary: str, *findings: tuple[int, str]) -> None:
    Model.answer = {"summary": summary, "findings": [{"line": n, "text": text} for n, text in findings]}


def line_of(text: str, words: str) -> int:
    lines = medical_text([text], []).splitlines()
    return next(number for number, line in enumerate(lines, 1) if words in line)


# --- What leaves this computer ----------------------------------------------------------------------


@pytest.mark.parametrize("paper", [LAB_REPORT, PRESCRIPTION, SPUTUM, BLOOD_COUNT, DISCHARGE])
def test_says_nothing_about_who_the_document_is_about(paper):
    text = medical_text([paper], [])
    for private in ("Sample Patient", "SAMPLE DOCTOR", "Sample Doctor", "250521", "48213", "Bhimber"):
        assert private not in text
    for private in ("0123456789", "@", "2001", "1990", "Bungalow", "MUMBAI", "555"):
        assert private not in text


def test_keeps_the_medical_part():
    text = medical_text([BLOOD_COUNT], [])
    assert text.splitlines()[:3] == ["Complete Blood Count (CBC)", "Age: 21 years", "Sex: male"]
    assert "Hemoglobin (Hb)    12.5    Low 13.0 - 17.0    g/dL" in text
    assert "Investigations:\nHemoglobin 9" in medical_text(["Name: Ali\nInvestigations:\nHemoglobin 9"], [])
    assert "Sample: sputum" in medical_text([SPUTUM], [])
    assert "Tab. Aspirin 75 mg once daily" in medical_text([DISCHARGE], [])


def test_removes_private_details_between_the_results():
    paper = """Findings: Mr. Ali Raza Khan was seen by Dr. Sana Malik. AYESHA feels better.
Phone: 0300-1234567    CNIC    34201-1234567-1    Pulse    72
Call +92 300 1234567 or write to someone@example.com
Patient Name    Ali Raza
Name    Lina Hassan
S/O Raza Khan
Platelet Count    150000    150000 - 410000
Smart Pathology Laboratory
Drlogy.com    Glucose    98
Lab Technician    Consultant Pathologist
Lina Hassan    Dr. Ahmed Khalid
Test    Result    Reference Range
WBC    9000    4000 - 11000"""
    text = medical_text([paper], ["Ayesha Noor"])
    for private in (
        "Ali",
        "Raza",
        "Sana",
        "Malik",
        "AYESHA",
        "1234567",
        "example.com",
        "Lina",
        "Khalid",
        "Smart",
        "Drlogy",
    ):
        assert private not in text
    for medical in (
        "feels better",
        "Glucose    98",
        "Pulse    72",
        "150000 - 410000",
        "WBC    9000    4000 - 11000",
    ):
        assert medical in text


def test_recognises_a_table_with_narrow_columns():
    text = medical_text(["Name: Ali Raza\nTest Result Unit Normal Range\nGlucose 98 mg/dL 70 - 100"], [])
    assert text == "Test Result Unit Normal Range\nGlucose 98 mg/dL 70 - 100"


@pytest.mark.parametrize(
    "line",
    [
        "TSH    8.4    uIU/mL    0.4 - 4.0",
        "ALT 87 U/L",
        "Fasting    118 mg/dL",
        "HBsAg: Positive",
        "Dengue IgM    NEGATIVE",
        "Left Kidney: 9.2 cm, no cysts",
        "Both kidneys are normal in size",
        "Blood Group: B",
        "Rate 82/min    PR 168 ms",
        "BP 150/95    Pulse 82",
        "Medicine 1: Metformin 500 mg 1+0+1",
        "Moxifloxacin eye drops    1 drop 4 times a day",
        "Dx: Acute tonsillitis",
        "LFT Results:",
    ],
)
def test_recognises_a_medical_line_without_a_table_heading(line):
    assert medical_text([f"City Lab\nName: Ali Raza\nMR 55120\n{line}"], []) == line


@pytest.mark.parametrize(
    "line",
    ["100% correct results since 1990", "Suite 12 Ms Khan", "Wt 11 kg", "Open 5 pm to 9 pm", "Room 4 M"],
)
def test_does_not_begin_at_a_letterhead_or_the_patient(line):
    assert medical_text([f"{line}\nAli Raza\nThank you"], []) == ""


def test_keeps_the_story_below_the_patient():
    paper = """Mother Hospital
Discharge Card
Name: Sadia Noor    Age: 27
Sadia Noor
Healthy boy born on 2 October 2026.
Signature
Lina Hassan"""
    text = medical_text([paper], [])
    assert text == "Healthy boy born on 2 October 2026."


def test_sends_nothing_when_it_is_not_clear_what_is_medical():
    assert medical_text(["Ali Raza\n12 Hospital Road\nThank you for your visit"], []) == ""
    second_page = "Creatinine    0.9    0.6 - 1.2"
    assert second_page in medical_text([LAB_REPORT, second_page], [])


# --- Results outside their range ---------------------------------------------------------------------


@pytest.mark.parametrize(
    ("row", "status"),
    [
        ("Hemoglobin    12.5    Low 13.0 - 17.0    g/dL", "low"),
        ("Hemoglobin    12.5    g/dL    13.0 - 17.0", "low"),
        ("Hemoglobin    12.5 g/dL    13.0 - 17.0", "low"),
        ("PCV    57.5    40 - 50    %", "high"),
        ("Total Cholesterol    187    mg/dL    < 200", "normal"),
        ("Total Cholesterol    230    mg/dL    < 200", "high"),
        ("HDL    35    mg/dL    > 40", "low"),
        ("Platelet Count    1,50,000    1,50,000 - 4,10,000", "normal"),
        ("Platelet Count    150000    Borderline 150000 - 410000    cumm", "borderline"),
        # Better nothing than a wrong word
        ("Hemoglobin    12.5    High 13.0 - 17.0", None),
        ("Hemoglobin    12.5    M: 13.0 - 17.0    F: 12.0 - 15.0", None),
        ("Hemoglobin    12.5    170 - 13.0", None),
        ("WBC    15-20/HPF    0-5/HPF", None),
        ("Levofloxacin    0.5    Sensitive", None),
        ("Penicillin    ≤ 0.06    Sensitive", None),
        ("Hemoglobin    13.5", None),
    ],
)
def test_compares_a_result_with_its_range(row, status):
    result = read_result(row)
    assert (result and result.status) == status


# --- Summaries ---------------------------------------------------------------------------------------


def test_writes_a_summary_without_private_details(client):
    says("This is a blood test. Your hemoglobin of 12.5 is below its normal range.")
    answer = ask(client, table_pdf(BLOOD_COUNT)).json()
    assert any("Hemoglobin" in passage["text"] for passage in answer.pop("passages"))
    assert answer == {
        "summary": "This is a blood test. Your hemoglobin of 12.5 is below its normal range.",
        "findings": ["Hemoglobin (Hb): 12.5 g/dL, low (normal range 13.0 - 17.0)"],
        "is_complete": True,
    }
    (asked,) = Model.asked
    assert asked["path"] == "/v1/chat/completions"
    assert asked["key"] == f"Bearer {MODEL_KEY}"
    assert asked["response_format"]["json_schema"]["strict"] is True
    assert "Hemoglobin" in str(asked) and "0123456789" not in str(asked)
    assert "Sample Patient" not in str(asked) and "Sample Doctor" not in str(asked)


def test_throws_away_what_does_not_agree_with_the_document(client):
    says(
        "This is a blood test. Your hemoglobin is 11.2. Your hemoglobin is high. All results are normal. "
        "Your WBC count is low. Your hemoglobin is low.",
        (line_of(BLOOD_COUNT, "Total WBC"), "Total WBC count is 9000, which is within its range"),
        (line_of(BLOOD_COUNT, "Total WBC"), "Total WBC count is 900"),
        (line_of(BLOOD_COUNT, "Total WBC"), "Total WBC count is high"),
        (line_of(BLOOD_COUNT, "Hemoglobin (Hb)"), "Said twice"),
        (99, "From nowhere"),
    )
    answer = ask(client, table_pdf(BLOOD_COUNT)).json()
    assert answer["summary"] == "This is a blood test. Your hemoglobin is low."
    assert answer["findings"] == [
        "Hemoglobin (Hb): 12.5 g/dL, low (normal range 13.0 - 17.0)",
        "Total WBC count is 9000, which is within its range",
    ]


def test_does_not_name_an_illness_the_paper_does_not_name(client):
    paper = table_pdf("Rx\nTab Metformin 500 mg    1+0+1")
    says("This is a prescription. It is for a patient with diabetes.", (2, "Metformin 500 mg twice a day"))
    assert ask(client, paper).json()["summary"] == "This is a prescription."
    says("This is a plan for diabetes.", (2, "Metformin 500 mg twice a day"))
    answer = ask(client, paper).json()
    assert answer["summary"] == "The main points of this document are listed below."
    assert answer["findings"] == ["Metformin 500 mg twice a day"]


def test_lets_everything_be_normal_when_it_is(client):
    says("This is a blood test. All values are within the normal range.")
    answer = ask(client, table_pdf(LAB_REPORT)).json()
    assert answer["summary"].endswith("normal range.")
    assert answer["findings"] == []


def test_says_when_a_document_was_too_long(client):
    says("This is a prescription.")
    long = PRESCRIPTION + "\nTab. Amlodipine 5 mg    once daily    30 days" * 25
    assert ask(client, text_pdf(*[long] * 15)).json()["is_complete"] is False
    assert len(Model.asked[0]["messages"][1]["content"]) < 15_000


def code(answer) -> tuple[int, str]:
    return answer.status_code, answer.json()["error"]["code"]


def test_says_why_there_is_no_summary(client, monkeypatch):
    says("This is a blood test.")
    assert code(ask(client, as_file(scan(""), "PNG"))) == (422, "NO_TEXT")
    assert code(ask(client, text_pdf("Hello, this is only a letter to a friend of mine."))) == (
        422,
        "UNCLEAR",
    )
    assert code(client.post("/summarize", content=b"x", headers={"X-Private-Words": "?"})) == (
        400,
        "INVALID",
    )
    wrong_key = {"X-Service-Key": "wrong", "X-Private-Words": "W10="}
    assert code(client.post("/summarize", content=b"x", headers=wrong_key)) == (401, "WRONG_KEY")
    assert Model.asked == []

    for status, name in ((401, "LLM_KEY"), (429, "LLM_BUSY"), (500, "LLM_BUSY"), (400, "LLM_FAILED")):
        Model.status = status
        assert code(ask(client, table_pdf(LAB_REPORT))) == (502, name)
    Model.status = 200
    for nonsense in ("not JSON", {"summary": 1}, {"summary": "It is 77.", "findings": []}):
        Model.answer = nonsense
        assert code(ask(client, table_pdf(LAB_REPORT))) == (502, "LLM_FAILED")

    monkeypatch.setenv("LLM_API_KEY", "")
    monkeypatch.setenv("LLM_URL", "https://api.example.com/v1")
    get_settings.cache_clear()
    assert code(ask(client, table_pdf(LAB_REPORT))) == (503, "LLM_OFF")


def test_never_sends_text_unprotected_to_another_computer():
    with pytest.raises(ValueError, match="https"):
        Settings(ai_service_key=KEY, llm_url="http://api.example.com/v1")
    assert Settings(ai_service_key=KEY, llm_url="http://localhost:11434/v1", llm_api_key="").can_summarize


def test_setup_only_adds_what_is_missing():
    text = add_missing('AI_SERVICE_KEY="mine"\n')
    assert text.startswith('AI_SERVICE_KEY="mine"\n') and 'LLM_API_KEY=""' in text
    assert add_missing(text) == text
    assert "AI_SERVICE_KEY=" in add_missing("")
