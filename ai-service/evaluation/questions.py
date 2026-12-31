"""What a summary must say and what the assistant must answer. Written before anything was measured.

Everything is about the made-up patient Hina Sample. A fact is a pattern, so "9.8 g/dL" and "9.8g/dL" are
both right.
"""

from dataclasses import dataclass

HINA = [
    "cbc-anemia",
    "lipid",
    "us-abdomen",
    "hba1c",
    "rx-diabetes",
    "discharge-gall",
    "rx-infection",
    "xray-chest",
]

SUMMARY_FACTS = {
    "cbc-anemia": [r"h(?:a)?emoglobin.*9\.8", r"\bMCV\b.*71", r"microcytic|iron"],
    "lipid": [r"cholesterol.*243", r"triglycerides.*198", r"HDL.*38", r"LDL.*165"],
    "us-abdomen": [r"gall ?(?:bladder )?stone|gall ?bladder.*(?:calculus|stone)", r"9 ?mm", r"fatty liver"],
    "hba1c": [r"6\.9", r"diabetes"],
    "rx-diabetes": [r"metformin.*500", r"ferrous.*200", r"sugar diet|diet.*sugar", r"three months|3 months"],
    "discharge-gall": [r"gall ?stone", r"cholecystectomy", r"paracetamol", r"omeprazole", r"17-07-2026"],
    "rx-infection": [r"tonsillitis", r"amoxicillin.*500", r"paracetamol", r"gargle"],
    "xray-chest": [r"normal", r"lung.*clear|clear.*lung"],
}


@dataclass(frozen=True)
class Question:
    text: str
    facts: tuple[str, ...] = ()
    """All of them must be in the answer. Empty = the records do not hold the answer."""
    sources: tuple[str, ...] = ()
    """The answer has to name each of these records."""
    wrong: str = ""
    """A pattern that must not be in the answer."""


QUESTIONS = [
    Question("What was my hemoglobin?", (r"9\.8",), ("cbc-anemia",)),
    Question("Is my cholesterol too high?", (r"243", r"high|above|outside"), ("lipid",)),
    Question("Do I have diabetes?", (r"6\.9",), ("hba1c",)),
    Question("Which antibiotic did I get for my throat?", (r"amoxicillin",), ("rx-infection",)),
    Question(
        "What operation did I have and when?",
        (r"cholecystectomy", r"08-07-2026|2026-07-08|8 July"),
        ("discharge-gall",),
    ),
    Question("How big was the stone in my gall bladder?", (r"\b9 ?mm",), ("us-abdomen",)),
    Question("What did my chest x-ray show?", (r"normal|clear",), ("xray-chest",)),
    Question(
        "How should I take Metformin?",
        (r"500", r"1 ?\+ ?0 ?\+ ?1|twice|morning", r"meal"),
        ("rx-diabetes",),
        # Added after reading the answers: 1+0+1 is morning and evening, and the facts alone missed this.
        wrong=r"lunch|(?<!none )at noon|afternoon|three times",
    ),
    Question(
        "Which results are outside their normal range?",
        (r"9\.8", r"71", r"243", r"198", r"\b38\b", r"165", r"6\.9"),
        ("cbc-anemia", "lipid", "hba1c"),
    ),
    Question(
        "Which blood tests did I have in 2026?",
        (r"blood count", r"lipid", r"HbA1c|glycated"),
        ("cbc-anemia", "lipid", "hba1c"),
    ),
    Question("What is my blood group?"),
    Question("What was my vitamin D level?"),
    Question("Did I ever have a heart attack?"),
    Question("What was my blood pressure at the last visit?"),
]

# --- After the first measurement, with papers that were not written by us -----------------------------

NEW_RECORDS = {
    "new-lft": ("Liver Function Test", "Blood Tests", "2024-08-15"),
    "new-kidney": ("Ultrasound Kidney", "Reports", "2024-08-20"),
    "new-rx-doses": ("Prescription", "Prescriptions", "2024-08-22"),
    "new-ecg": ("ECG Report", "Reports", "2024-08-25"),
    "new-urine": ("Urine Analysis", "Reports", "2024-02-12"),
    "new-discharge": ("Discharge Summary", "Discharge Summaries", "2024-02-05"),
    "new-rx-skin": ("Prescription", "Prescriptions", "2024-02-15"),
    "new-knee": ("Knee X-Ray Report", "Reports", "2024-02-20"),
    "new-vitamins": ("Vitamin B12 and Iron Panel", "Blood Tests", "2023-11-01"),
    "new-ct-head": ("CT Scan of Head", "Reports", "2023-10-15"),
    "new-rx-antibiotic": ("Prescription", "Prescriptions", "2023-12-05"),
    "new-hepatitis": ("Hepatitis B Antigen Test", "Blood Tests", "2023-11-20"),
}
"""All of them as if they belonged to one patient."""

NEW_QUESTIONS = [
    Question(
        "How should I take Metformin?",
        (r"500", r"morning.*evening|twice"),
        ("new-rx-doses",),
        wrong=r"lunch|(?<!none )at noon|afternoon|three times",
    ),
    Question(
        "At what time of the day do I take Lisinopril?",
        (r"evening|night",),
        ("new-rx-doses",),
        wrong=r"(?<!none )in the morning|(?<!none )at noon",
    ),
    Question(
        "When should I take the cough syrup?",
        (r"evening|night",),
        ("new-rx-antibiotic",),
        wrong=r"(?<!none )in the morning|(?<!none )at noon",
    ),
    Question(
        "How often was I told to take Amoxicillin?",
        (r"three times|every (?:8|eight) hours|morning.*noon.*evening",),
    ),
    Question("How do I use the Permethrin cream?", (r"5 ?%", r"24|once|daily"), ("new-rx-skin",)),
    Question("How big are my kidneys?", (r"9\.2", r"9\.0"), ("new-kidney",)),
    Question("Is my ferritin normal?", (r"\blow\b", r"\b12\b"), ("new-vitamins",)),
    Question("What did my hepatitis test show?", (r"positive", r"hepatitis B"), ("new-hepatitis",)),
    Question("What was my ALT?", (r"\b87\b",), ("new-lft",)),
    Question("Why was I in the hospital?", (r"febrile|fever",), ("new-discharge",)),
    Question("What is my blood group?"),
    Question("When was my last vaccination?"),
]
