import pytest

from app.illnesses import illnesses_fit


@pytest.mark.parametrize(
    ("said", "document"),
    [
        ("You have diabetes.", "Dx: T2DM"),
        ("A high blood pressure was noted.", "Diagnosis: HTN"),
        ("A gallstone was seen.", "Gall bladder: a single calculus"),
        ("You had tonsillitis.", "Dx: Acute tonsillitis"),
        ("Signs of osteoarthritis.", "Mild osteoarthritic changes"),
        ("The report mentions anemia.", "Remarks: Microcytic anaemia"),
        ("Iron deficiency was noted.", "Ferritin: Low - Iron deficiency"),
        ("The diagnosis was not written.", "Tab. Losartan 50 mg"),
        ("This is a prescription.", ""),
    ],
)
def test_accepts_an_illness_that_is_on_the_paper(said, document):
    assert illnesses_fit(said, document)


@pytest.mark.parametrize(
    ("said", "document"),
    [
        ("A prescription for a patient with diabetes.", "Tab Metformin 500 mg 1+0+1"),
        ("You take it for high blood pressure.", "Tab. Losartan 50 mg    BP 150/95"),
        ("You have an iron deficiency.", "Tab Ferrous Sulphate 200 mg"),
        ("You have an iron deficiency.", "Vitamin D deficiency"),
        ("You are prediabetic.", "Diabetes: no"),
        ("You had bronchitis.", "Syp. Salbutamol"),
        ("Signs of leukaemia.", "WBC 11.2"),
        ("Losartan was prescribed for your blood pressure management.", "Tab Losartan 50 mg"),
        ("It helps to control your cholesterol.", "Tab Atorvastatin 40 mg"),
        ("There is no record of a heart attack.", "Normal chest radiograph"),
    ],
)
def test_refuses_an_illness_that_is_not_on_the_paper(said, document):
    assert not illnesses_fit(said, document)
