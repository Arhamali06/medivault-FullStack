"""Finds illnesses that a sentence of the model names although the document does not.

A model likes to conclude: metformin, so diabetes. That may be wrong, and only a doctor may say it.
"""

import re

FOR = r"\b(?:for|to (?:treat|control|manage|lower)|treat\w*|control\w*|manag\w*) (?:(?:of|your|the|high|a) )*"
GROUPS = [
    # said by the model, and what the document may call it
    (r"\bdiabet", r"\bdiabet|\bT?[12]?DM\b"),
    (r"prediabet|pre-diabet", r"prediabet|pre-diabet|impaired (?:fasting )?glucose"),
    (r"hypertensi(?:on|ve)|high blood pressure", r"hypertensi|high blood pressure|\bHTN\b"),
    (r"\ban[ae]?emi[ac]", r"\ban[ae]?emi[ac]"),
    (r"hypothyroid|underactive thyroid", r"hypothyroid|underactive"),
    (r"hyperthyroid|overactive thyroid", r"hyperthyroid|overactive|thyrotoxic"),
    (r"asthma", r"asthma"),
    (r"\bCOPD\b|chronic obstructive", r"\bCOPD\b|chronic obstructive"),
    (r"pneumonia", r"pneumonia|consolidation"),
    (r"tuberculosis|\bTB\b", r"tubercul|\bTB\b|\bAFB\b|\bMTB\b"),
    (r"heart attack|myocardial infarction", r"heart attack|infarct|\bMI\b|STEMI"),
    (
        r"(?:heart|cardiac|cardiovascular) (?:disease|problems?|conditions?|failure)|coronary",
        r"(?:heart|cardiac) (?:disease|failure)|cardiovascular|coronary|\b(?:IHD|CCF|CHF|CAD)\b|angina",
    ),
    (r"angina", r"angina"),
    (r"\bstroke\b", r"\bstroke\b|\bCVA\b|infarct"),
    (
        r"(?:kidney|renal) (?:disease|failure|problems?)",
        r"(?:kidney|renal) (?:disease|failure|impairment)|\bCKD\b|\bAKI\b|\bESRD\b",
    ),
    (
        r"liver (?:disease|failure|problems?)",
        r"(?:liver|hepatic) (?:disease|failure)|hepatitis|cirrho|\bCLD\b",
    ),
    (r"fatty liver|steatosis", r"fatty|steato"),
    (r"gall ?stones?|cholelithiasis", r"gall ?stone|cholelith|calcul|stone"),
    (r"(?:kidney|renal) stones?|nephrolithiasis", r"stone|calcul|lithiasis"),
    (r"cancer|carcinoma|malignan|tumou?r", r"cancer|carcinoma|malignan|tumou?r|neoplas|lymphoma|leuk"),
    (r"dengue", r"dengue"),
    (r"malaria", r"malaria|plasmodium"),
    (r"typhoid|enteric fever", r"typhoid|enteric|typhi"),
    (r"\bcovid|coronavirus", r"covid|corona|sars"),
    (r"sepsis|septic", r"sepsis|septic"),
    (r"epilep|seizures?", r"epilep|seizure|\bfits\b|convuls"),
    (r"migraine", r"migraine"),
    (r"depressi(?:on|ve)|anxiety", r"depress|anxiety"),
    (r"jaundice", r"jaundice|icter"),
    (r"\bgout\b", r"\bgout"),
    (r"\bulcers?\b", r"ulcer"),
    (r"acid reflux|\bGERD\b|heartburn", r"reflux|\bGERD\b|\bGORD\b|heartburn"),
    (r"obes(?:e|ity)", r"obes"),
    (r"fractures?", r"fractur"),
    # The reason for a medicine
    (
        FOR + r"blood pressure|blood pressure (?:management|control|treatment)",
        r"blood pressure|hypertensi|\bHTN\b",
    ),
    (FOR + r"(?:blood )?(?:sugar|glucose)|(?:sugar|glucose) (?:management|control)", r"sugar|glucose|diabet"),
    (FOR + r"cholesterol|cholesterol (?:management|control)", r"cholesterol|lipid"),
]
KNOWN = [(re.compile(said, re.I), re.compile(written, re.I)) for said, written in GROUPS]
BY_ENDING = re.compile(r"\b([a-z]{4,}?)(?:itis|osis|iasis|a?emia|opath(?:y|ies)|omas?)\b", re.IGNORECASE)
"""Tonsillitis, cirrhosis, leukaemia, neuropathy, melanoma: the ending says that it is an illness."""
DEFICIENCY = re.compile(r"\b(\w+)(?: \w)?[ -]deficien", re.IGNORECASE)
"""Of what: a lack of iron is something else than a lack of vitamin D."""
NO_ILLNESS = re.compile(r"(?:dia|pro)gnosis|homeopathy", re.IGNORECASE)


def _plain(text: str) -> str:
    return text.lower().replace("ae", "e").replace("oe", "e")


def illnesses_fit(said: str, document: str) -> bool:
    """`document` has to be the text of the paper itself, never something a model wrote."""
    if any(name.search(said) and not written.search(document) for name, written in KNOWN):
        return False
    written_plain = _plain(document)
    lacks = [found[1].lower() for found in DEFICIENCY.finditer(said)]
    if lacks and not ("deficien" in written_plain and all(_plain(what) in written_plain for what in lacks)):
        return False
    return all(
        NO_ILLNESS.fullmatch(found[0])
        or any(name.search(found[0]) for name, _ in KNOWN)
        or _plain(found[1]) in written_plain
        for found in BY_ENDING.finditer(said)
    )
