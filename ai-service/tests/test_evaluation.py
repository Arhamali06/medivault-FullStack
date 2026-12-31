import pytest

from evaluation.papers import BY_ID, PAPERS
from evaluation.questions import HINA, NEW_QUESTIONS, NEW_RECORDS, QUESTIONS, SUMMARY_FACTS
from evaluation.run import NEW_PAPERS, judge, new_text


@pytest.mark.parametrize(
    ("paper", "field", "value", "verdict"),
    [
        ("lipid", "title", "LIPID PROFILE", "right"),
        ("lipid", "title", "Lipids", "wrong"),
        ("lipid", "category", None, "empty"),
        ("lipid", "record_date", "2026-04-17", "right"),
        ("bill", "category", None, "right"),  # "Other" is chosen by the patient
        ("bill", "category", "BLOOD_TESTS", "wrong"),
        ("vaccination", "record_date", None, "right"),
        ("vaccination", "provider", "Somebody", "wrong"),
    ],
)
def test_judges_a_detail(paper, field, value, verdict):
    assert judge(BY_ID[paper], field, value) == verdict


def test_asks_only_about_papers_that_exist():
    assert len(BY_ID) == len(PAPERS)
    assert set(SUMMARY_FACTS) == set(HINA) <= set(BY_ID)
    assert all(set(question.sources) <= set(HINA) for question in QUESTIONS)
    assert set(NEW_RECORDS) == {paper["id"] for paper in NEW_PAPERS}
    assert all(set(question.sources) <= set(NEW_RECORDS) for question in NEW_QUESTIONS)


@pytest.mark.parametrize("paper", NEW_PAPERS, ids=lambda paper: paper["id"])
def test_keeps_the_facts_of_a_paper_but_nobodys_name(paper):
    def plain(text: str) -> str:
        return "".join(filter(str.isalnum, text.lower()))

    text = plain(new_text(paper))
    assert [fact for fact in paper["facts"] if plain(fact) not in text] == []
    assert [private for private in paper["private"] if plain(private) in text] == []
