import pytest

from app.doses import doses_fit, explain


@pytest.mark.parametrize(
    ("line", "explained"),
    [
        ("Tab X 1+0+1", "Tab X 1+0+1 (1 in the morning, none at noon, 1 in the evening)"),
        ("Tab X 0 + 0 + 1", "Tab X 0 + 0 + 1 (none in the morning, none at noon, 1 in the evening)"),
        ("Tab X ½-0-½", "Tab X ½-0-½ (½ in the morning, none at noon, ½ in the evening)"),
        ("1+1+1+1", "1+1+1+1 (1 in the morning, 1 at noon, 1 in the evening, 1 at night)"),
        ("Cap Y TDS", "Cap Y TDS (three times a day)"),
        ("500 mg q8h", "500 mg q8h (every 8 hours)"),
        # Not a dose
        ("Eye drops OD", "Eye drops OD"),
        ("02-01-2027", "02-01-2027"),
        ("1-2-26", "1-2-26"),
        ("RBC 0-1 /HPF", "RBC 0-1 /HPF"),
        ("Phone 0-1-2-3-4", "Phone 0-1-2-3-4"),
        ("Protein 1+", "Protein 1+"),
        ("0+0+0", "0+0+0"),
    ],
)
def test_explains_a_dose(line, explained):
    assert explain(line) == explained


RX = """1. Tab Metformin 500 mg    1+0+1    after meals
2. Tab Losartan 50 mg    1+0+0
Cap Omeprazole 20 mg    0+0+1    before dinner"""


@pytest.mark.parametrize(
    ("said", "fits"),
    [
        ("You were prescribed Metformin 500 mg in the morning and in the evening.", True),
        ("Metformin twice a day after meals.", True),
        ("Metformin 1+0+1 (1 in the morning, none at noon, 1 in the evening).", True),
        ("Take one tablet each morning and night of Metformin.", True),
        ("Metformin in the morning and evening, and Losartan in the morning.", True),
        ("Omeprazole in the evening before dinner.", True),
        ("Metformin 500 mg was prescribed.", True),
        ("Paracetamol in the morning.", True),  # not on this paper, so it is not for this check
        ("Metformin once in the morning, once at lunch, and once in the evening after meals.", False),
        ("Metformin in the morning.", False),
        ("Metformin three times a day.", False),
        ("Metformin in the morning and evening, and Losartan at night.", False),
    ],
)
def test_checks_a_dose(said, fits):
    assert doses_fit(said, RX) is fits
    assert doses_fit(said, explain(RX)) is fits


def test_does_not_mix_up_two_medicines():
    paper = "Inj Insulin 10 units    at bedtime\nTab Metformin 1000 mg    1+0+1"
    assert doses_fit("Insulin 10 units at bedtime and Metformin 1000 mg 1+0+1.", paper)
    assert doses_fit("Insulin at bedtime, and Metformin in the morning and evening.", paper)
    assert not doses_fit("Insulin at bedtime, and Metformin at lunch.", paper)
