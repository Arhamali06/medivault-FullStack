import pytest

from app import embed as search
from app.passages import MAX_LETTERS, split
from app.redact import medical_text
from tests.conftest import KEY, Model
from tests.test_suggest import BLOOD_COUNT, DISCHARGE

has_model = pytest.mark.skipif(
    not (search.MODEL_FOLDER / "model.onnx").exists(), reason="run python -m app.setup first"
)


def source(id: str, title: str, day: str | None, overview: str = "", *texts: str, category="Blood Tests"):
    rows = search.embed(list(texts)) if texts else []
    return {
        "id": id,
        "title": title,
        "category": category,
        "record_date": day,
        "overview": overview,
        "passages": [
            {"text": text, "embedding": search.to_text(row)} for text, row in zip(texts, rows, strict=True)
        ],
    }


OLD = source("old", "CBC", "2025-02-03", "A blood test.", "Hemoglobin    13.8    13.0 - 17.0    g/dL")
NEW = source("new", "CBC", "2026-11-14", "A blood test.", "Hemoglobin    12.5    13.0 - 17.0    g/dL")
SUGAR = source("sugar", "Sugar test", "2026-01-05", "", "Fasting Glucose    98    mg/dL    70-100")
XRAY = source("xray", "Chest X-ray", "2024-05-06", "", "Impression: the lungs are clear", category="Reports")
HISTORY = source("history", "Medical history", None, "Allergy: Penicillin. Skin rash", category="History")
ALL = [OLD, NEW, SUGAR, XRAY, HISTORY]


def ask(client, question: str, sources=ALL, words=("Sample Patient",), **more):
    return client.post(
        "/ask",
        json={
            "question": question,
            "sources": sources,
            "private_words": words,
            "audience": "patient",
            **more,
        },
    )


def says(*parts: tuple[str, list[int]], is_answered=True) -> None:
    Model.answer = {
        "is_answered": is_answered,
        "parts": [{"text": text, "sources": numbers} for text, numbers in parts],
    }


def seen() -> str:
    return Model.asked[-1]["messages"][1]["content"]


# --- Passages ---------------------------------------------------------------------------------------


def test_repeats_the_top_of_a_table_and_never_cuts_a_line():
    text = medical_text([BLOOD_COUNT + "\nPlatelet Count    150000    150000 - 410000    cumm" * 15], [])
    parts = split(text)
    assert len(parts) > 1
    assert all(len(part) <= MAX_LETTERS + 200 for part in parts)
    assert all("Investigation    Result" in part for part in parts)
    for line in set(text.splitlines()):
        assert any(line in part.splitlines() for part in parts)
    assert split("") == []


@has_model
def test_gives_the_passages_of_a_document(client):
    from tests.test_summarize import table_pdf

    answer = client.post(
        "/passages", content=table_pdf(DISCHARGE), headers={"X-Private-Words": "W10="}
    ).json()
    assert "Aspirin" in str(answer["passages"])
    assert "Sample" not in str([passage["text"] for passage in answer["passages"]])
    assert search.from_text(answer["passages"][0]["embedding"]).shape == (search.SIZE,)
    assert Model.asked == []
    assert search.from_text("bm8=") is None and search.from_text("?") is None


# --- Search -----------------------------------------------------------------------------------------


@has_model
@pytest.mark.parametrize(
    ("question", "found"),
    [
        ("Do I have high sugar?", "Fasting Glucose"),
        ("How are my lungs?", "lungs are clear"),
        ("What am I allergic to?", "Penicillin"),
        ("What is my latest hemoglobin?", "Hemoglobin    12.5"),
    ],
)
def test_finds_the_passage_that_fits(client, monkeypatch, question, found):
    monkeypatch.setattr("app.ask.MAX_LETTERS", 50)  # only the best one fits
    says(is_answered=False)
    assert ask(client, question).json() == {"parts": []}
    assert found in seen()


@has_model
def test_understands_a_following_question(client, monkeypatch):
    monkeypatch.setattr("app.ask.MAX_LETTERS", 50)
    says(is_answered=False)
    ask(client, "And in 2024?", previous=["How are my lungs?"])
    assert "lungs are clear" in seen() and "Earlier question: How are my lungs?" in seen()


@has_model
def test_uses_the_summaries_for_a_question_about_everything(client):
    says(("You had blood tests and an X-ray.", [1, 2]))
    assert ask(client, "Summarize my medical history").status_code == 200
    assert seen().count("A blood test.") == 2 and "Penicillin" in seen()


# --- Answers ----------------------------------------------------------------------------------------


@has_model
def test_answers_with_the_records_it_comes_from(client):
    # The newest record is number 1
    says(
        ("Your hemoglobin was 12.5 g/dL on 2026-11-14, which is low.", [1]),
        ("In February 2025 it was 13.8 g/dL, within the normal range.", [3]),
        ("Hemoglobin carries oxygen in the blood.", []),
    )
    parts = ask(client, "How did my hemoglobin change?").json()["parts"]
    assert [part["sources"] for part in parts] == [["new"], ["old"], []]


@has_model
def test_leaves_out_what_the_records_do_not_support(client):
    says(
        ("Your hemoglobin is low.", [1]),
        ("Your hemoglobin is 11.9.", [1]),  # an invented number
        ("Your hemoglobin is 13.8.", [1]),  # the number of another record
        ("Your hemoglobin is high.", [1]),
        ("Your sugar is fine.", [9]),  # a record that does not exist
        ("You have anemia.", []),  # about the patient, without a record
        ("Take 65 mg of iron.", []),
    )
    parts = ask(client, "Is my hemoglobin low?").json()["parts"]
    assert parts == [{"text": "Your hemoglobin is low.", "sources": ["new"]}]

    says(("Your hemoglobin is 11.9.", [1]))
    answer = ask(client, "Is my hemoglobin low?")
    assert (answer.status_code, answer.json()["error"]["code"]) == (502, "UNSURE")


@has_model
def test_compares_the_results_itself_when_asked_what_is_abnormal(client):
    low = "Hemoglobin: 12.5 g/dL, low (normal range 13.0 - 17.0)"
    says(("Your hemoglobin is normal in one report.", [1]), is_answered=False)
    parts = ask(client, "Which results are outside their normal range?").json()["parts"]
    assert parts == [
        {"text": f"Outside or at the edge of the printed range: {low}.", "sources": ["new"]},
        {
            "text": "Every result that could be compared is inside its printed range.",
            "sources": ["sugar", "old"],
        },
    ]
    says(("Your hemoglobin is low.", [1]), ("Your lungs are clear.", [4]))
    parts = ask(client, "Is anything abnormal?").json()["parts"]
    assert [part["sources"] for part in parts] == [["new"], ["sugar", "old"], ["xray"]]


@has_model
def test_does_not_believe_a_judgement_that_the_record_does_not_hold(client):
    note = source("n", "Medical history", None, "Diagnosis: Borderline high cholesterol. Monitored")
    says(("Your cholesterol was borderline high.", [1]), ("It is now within normal limits.", [1]))
    parts = ask(client, "How is my cholesterol?", [note]).json()["parts"]
    assert [part["text"] for part in parts] == ["Your cholesterol was borderline high."]


@has_model
def test_always_sends_questions_about_treatment_to_the_doctor(client):
    says(("Your hemoglobin is low.", [1]))
    parts = ask(client, "Should I take iron tablets?").json()["parts"]
    assert len(parts) == 2 and "Ask your doctor first" in parts[1]["text"] and parts[1]["sources"] == []
    says(is_answered=False)
    assert "Ask your doctor" in str(ask(client, "Can I stop my tablets?").json())
    assert ask(client, "When was my last test?").json() == {"parts": []}


@has_model
def test_does_not_say_that_an_old_prescription_is_taken_today(client):
    old = source("rx", "Prescription", "2025-01-02", "", "Tab. Aspirin 75 mg", category="Prescriptions")
    says(("You are taking Aspirin 75 mg.", [1]), ("You take Aspirin.", [1]))
    parts = ask(client, "What do I take?", [old]).json()["parts"]
    assert [part["text"] for part in parts] == [
        "You were prescribed Aspirin 75 mg.",
        "You were prescribed Aspirin.",
    ]


@has_model
def test_does_not_repeat_an_illness_that_only_the_summary_names(client):
    record = source(
        "rx", "Prescription", "2025-01-02", "For a patient with diabetes.", "Tab Metformin 500 mg"
    )
    says(
        ("A diabetes diagnosis was noted.", [1]),
        ("Metformin 500 mg was prescribed.", [1]),
        ("These medicines are used to treat diabetes.", []),
    )
    parts = ask(client, "Do I have diabetes?", [record]).json()["parts"]
    assert [part["text"] for part in parts] == ["Metformin 500 mg was prescribed."]


@has_model
def test_never_sends_who_it_is_about(client):
    record = source("a", "CBC of Sample Patient", "2026-01-01", "Seen by Dr. Ahmed Khalid.", "Glucose    98")
    says(is_answered=False)
    ask(client, "What is the glucose of sample patient, phone 0300-1234567?", [record])
    for private in ("Sample Patient", "sample patient", "Khalid", "1234567"):
        assert private not in str(Model.asked)
    assert "Glucose    98" in seen()


@has_model
def test_speaks_to_a_doctor_about_the_patient(client):
    says(is_answered=False)
    ask(client, "Any allergies?", audience="doctor")
    assert "You speak to a doctor" in Model.asked[0]["messages"][0]["content"]


def test_refuses_what_it_cannot_do(client, monkeypatch, tmp_path):
    assert ask(client, "x" * 501).status_code == 422
    assert ask(client, "").status_code == 422
    assert ask(client, "Anything?", []).json() == {"parts": []}
    assert Model.asked == []
    assert client.post("/ask", json={}, headers={"X-Service-Key": f"{KEY}x"}).status_code == 401

    monkeypatch.setattr(search, "MODEL_FOLDER", tmp_path)
    search._model.cache_clear()
    answer = ask(client, "Is it low?", [{**NEW, "passages": []}])
    assert (answer.status_code, answer.json()["error"]["code"]) == (503, "SEARCH_OFF")
    search._model.cache_clear()
