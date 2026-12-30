from datetime import date

import pytest

from app.suggest import Suggestion, suggest
from tests.samples import LAB_REPORT, PRESCRIPTION

TODAY = date(2026, 12, 30)

SPUTUM = """Al Noor Medical Laboratory    LABORATORY REPORT
Respiratory Diagnosis Center
Sample ID    250521-078
Patient Name    : Sample Patient    Sample Type    Sputum
Patient ID    : SR-250521    Collection Date    21 May 2025
Age / Gender    : 24 Years / Male    Report Date    22 May 2025
Date of Birth    : 21 May 2001    Ref. Doctor    Dr. Sample Doctor
RESPIRATORY ANALYSIS REPORT
1. MICROSCOPIC EXAMINATION
Test    Result    Reference Range
WBC (White Blood Cells)    15-20/HPF    0-5/HPF
RBC (Red Blood Cells)    0-1 /HPF    0- 2 /HPF"""

BLOOD_COUNT = """SAMPLE PATHOLOGY LAB    0123456789 | 0912345678
Accurate | Caring | Instant    lab@example.com
105 -108, SMART VISION COMPLEX, HEALTHCARE ROAD, MUMBAI - 689578
Sample Patient    Sample Collected At:
Age : 21 Years    125, Sample Bungalow, S G Road,
Mumbai    Registered on: 02:31 PM 02 Dec, 2025
Sex : Male    Collected on: 03:11 PM 02 Dec, 2025
PID : 555    Ref. By: Dr. Sample Doctor    Reported on: 04:35 PM 03 Dec, 2025
Complete Blood Count (CBC)
Investigation    Result    Reference Value    Unit
Hemoglobin (Hb)    12.5    Low 13.0 - 17.0    g/dL
WBC COUNT
Total WBC count    9000    4000-11000    cumm"""

DISCHARGE = """SAMPLE GENERAL HOSPITAL
Bhimber Road, Gujrat
DISCHARGE SUMMARY
Name: Sample Patient    DOB: 03/02/1990
Date of Admission: 10/08/2026    Date of Discharge: 14/08/2026
Investigations: CBC, Serum Creatinine
Tab. Amlodipine 5 mg once daily
Tab. Aspirin 75 mg once daily
Follow up: 28/08/2026"""

XRAY = """CITY IMAGING CENTRE
Department of Radiology
X-RAY CHEST (PA VIEW)
Exam Date: May 5, 2026
Findings: Both lungs are clear.
Impression: Normal study."""


@pytest.mark.parametrize(
    ("text", "title", "category", "day", "provider"),
    [
        (
            LAB_REPORT,
            "Complete Blood Count (CBC)",
            "BLOOD_TESTS",
            date(2026, 11, 14),
            "City Care Laboratory",
        ),
        (PRESCRIPTION, "Prescription", "PRESCRIPTIONS", date(2026, 12, 2), "Dr. Sample Doctor"),
        (SPUTUM, "Respiratory Analysis Report", "REPORTS", date(2025, 5, 22), "Al Noor Medical Laboratory"),
        (
            BLOOD_COUNT,
            "Complete Blood Count (CBC)",
            "BLOOD_TESTS",
            date(2025, 12, 3),
            "Sample Pathology Lab",
        ),
        (
            DISCHARGE,
            "Discharge Summary",
            "DISCHARGE_SUMMARIES",
            date(2026, 8, 14),
            "Sample General Hospital",
        ),
        (XRAY, "X-ray Chest (PA View)", "REPORTS", date(2026, 5, 5), "City Imaging Centre"),
    ],
)
def test_suggests_the_details_of_a_paper(text, title, category, day, provider):
    assert suggest(text, TODAY) == Suggestion(title, category, day, provider)


@pytest.mark.parametrize("text", ["", "Hello", "My holiday 2026\nBeach and sun", "12.0 - 16.0    4000-11000"])
def test_suggests_nothing_when_there_is_nothing_to_find(text):
    assert suggest(text, TODAY) == Suggestion()


@pytest.mark.parametrize(
    ("line", "day"),
    [
        ("Report Date: 14-11-2026", date(2026, 11, 14)),
        ("Report Date: 14/11/26", date(2026, 11, 14)),
        ("Report Date: 14.11.2026 10:45 AM", date(2026, 11, 14)),
        ("Report Date: 2026-11-14", date(2026, 11, 14)),
        ("Reported on 14th November, 2026", date(2026, 11, 14)),
        ("Report Date14-Nov-26", date(2026, 11, 14)),
        ("Report Date: November 14, 2026", date(2026, 11, 14)),
        ("Date: 03/04/2026", date(2026, 4, 3)),  # the day first
        ("Date: 11/14/2026", date(2026, 11, 14)),  # there is no month 14
        ("14/11/2026", date(2026, 11, 14)),
        ("Report Date    Lab No\n14-11-2026    48213", date(2026, 11, 14)),
        ("Date of Birth    Report Date\n21-05-2001    14-11-2026", date(2026, 11, 14)),
        ("Collected: 12-11-2026    Printed: 15-11-2026    Reported on: 14-11-2026", date(2026, 11, 14)),
        # Better none than a wrong one
        ("Date of Birth: 21 May 2001", None),
        ("Date of Birth\n21 May 2001", None),
        ("DOB: 21/05/2001    Age: 24", None),
        ("Next visit: 02-01-2026", None),
        ("Report Date: 14-11-2027", None),  # not yet
        ("Report Date: 31-02-2026", None),
        ("Reported on: 04:35 PM 02 Dec, 2X", None),
        ("Reported on 02 Dec 05:00 PM", None),
        ("12-11-2026\n14-11-2026", None),
        ("Phone 0300-11-14-2026", None),
    ],
)
def test_finds_the_date_of_the_paper(line, day):
    assert suggest(line, TODAY).record_date == day


def test_tells_similar_papers_apart():
    urine = "Urine Routine Examination\nGlucose    Nil\nRBC    0-2 /HPF\nReference Range"
    assert suggest(urine, TODAY).category == "REPORTS"
    with_tests = "Dr. Sample Doctor\nTab. Panadol 500 mg 1+0+1\nAdvised: CBC, serum creatinine, X-ray chest"
    assert suggest(with_tests, TODAY).category == "PRESCRIPTIONS"
    lipids = "Lipid Profile\nCholesterol    187\nTriglycerides    120"
    assert suggest(lipids, TODAY) == Suggestion("Lipid Profile", "BLOOD_TESTS")


def test_does_not_take_an_address_or_a_job_for_the_laboratory():
    text = "LABORATORY REPORT\n12 Hospital Road\nLab No    48213\nLab Technician\nDepartment of Pathology"
    assert suggest(text, TODAY).provider is None
