"""24 made-up medical papers with their right details. No real patient, doctor or laboratory is in them.

They were written before anything was measured, and the rules were not changed to fit them. Whoever improves
the rules after seeing the mistakes here has to write new papers for the next measurement.
"""

from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class Paper:
    id: str
    text: str
    """Four spaces start the next column."""
    category: str | None
    """None = the patient has to choose "Other"."""
    day: date | None
    titles: tuple[str, ...] = ()
    """Every one of these is right. Empty = there is none on the paper."""
    providers: tuple[str, ...] = ()


BLOOD, PRESCRIPTION, REPORT, DISCHARGE = "BLOOD_TESTS", "PRESCRIPTIONS", "REPORTS", "DISCHARGE_SUMMARIES"

PAPERS = [
    Paper(
        "cbc-anemia",
        """Chenab Diagnostic Laboratory
Main G.T. Road, Gujrat    Ph: 053-3512345
Patient Name: Hina Sample    Age/Sex: 29 Y / Female
Lab No: 26-10432    Referred By: Dr. Kamran Sample
Collected: 03-03-2026 09:10    Reported: 03-03-2026 14:25
HAEMATOLOGY
Complete Blood Count
Test    Result    Reference Range    Unit
Haemoglobin    9.8    12.0 - 15.5    g/dL
RBC Count    3.9    3.8 - 4.8    x10^12/L
MCV    71    80 - 100    fL
WBC Count    7.2    4.0 - 11.0    x10^9/L
Platelets    310    150 - 400    x10^9/L
Remarks: Microcytic hypochromic picture. Iron studies advised.
Verified by: Dr. Sana Sample, Consultant Pathologist""",
        BLOOD,
        date(2026, 3, 3),
        ("Complete Blood Count", "Haematology"),
        ("Chenab Diagnostic Laboratory",),
    ),
    Paper(
        "lipid",
        """NOOR CLINICAL LAB
LIPID PROFILE
Name    Hina Sample    MR No    88213
Date    17 Apr 2026    Status    Final
Test    Result    Normal
Total Cholesterol    243 mg/dL    < 200
Triglycerides    198 mg/dL    < 150
HDL Cholesterol    38 mg/dL    > 40
LDL Cholesterol    165 mg/dL    < 130
Fasting sample. Please correlate clinically.""",
        BLOOD,
        date(2026, 4, 17),
        ("Lipid Profile",),
        ("Noor Clinical Lab",),
    ),
    Paper(
        "hba1c",
        """Al-Shifa Pathology Services
Gulberg, Lahore
Patient: Hina Sample
Registered: 09/06/2026 08:15 AM
Printed: 11/06/2026 10:02 AM
Report Date: 10/06/2026
GLYCATED HAEMOGLOBIN
HbA1c    6.9 %    4.0 - 5.6
Estimated average glucose    151 mg/dL
Interpretation: 5.7 - 6.4 prediabetes, 6.5 and above diabetes""",
        BLOOD,
        date(2026, 6, 10),
        ("Glycated Haemoglobin", "HbA1c", "Glycated Haemoglobin (HbA1c)", "Glycated Haemoglobin HbA1c"),
        ("Al-Shifa Pathology Services",),
    ),
    Paper(
        "thyroid",
        """Department of Chemical Pathology
SUTLEJ TEACHING HOSPITAL, BAHAWALPUR
Name: Bilal Sample    Sex: Male    Age: 45
Specimen: Serum    Received on 22-Jan-2026
Reported on 23-Jan-2026
THYROID FUNCTION TEST
TSH    8.4    uIU/mL    0.4 - 4.0
Free T4    0.8    ng/dL    0.8 - 1.8
Free T3    2.6    pg/mL    2.3 - 4.2
Opinion: Raised TSH. Suggest repeat after 6 weeks.""",
        BLOOD,
        date(2026, 1, 23),
        ("Thyroid Function Test",),
        ("Sutlej Teaching Hospital", "Sutlej Teaching Hospital, Bahawalpur"),
    ),
    Paper(
        "lft-rft",
        """Ravi Medical Centre - Laboratory
Report No 7741    11.02.2026
Mr. Bilal Sample    45 yrs
LIVER AND RENAL FUNCTION TESTS
Bilirubin Total    0.7 mg/dL    0.2 - 1.2
ALT (SGPT)    64 U/L    up to 41
AST (SGOT)    38 U/L    up to 40
Urea    31 mg/dL    15 - 45
Creatinine    1.0 mg/dL    0.7 - 1.3
Uric Acid    7.9 mg/dL    3.5 - 7.2
*** End of report ***""",
        BLOOD,
        date(2026, 2, 11),
        ("Liver and Renal Function Tests",),
        ("Ravi Medical Centre - Laboratory", "Ravi Medical Centre", "Ravi Medical Centre Laboratory"),
    ),
    Paper(
        "blood-group",
        """Jhelum Blood Bank
Certificate of Blood Group
This is to certify that the blood sample of Mr. Usman Sample
was examined on 5th May 2026.
Blood Group: B
Rh Factor: Positive
Signature of technician""",
        BLOOD,
        date(2026, 5, 5),
        ("Certificate of Blood Group", "Blood Group Certificate", "Blood Group", "Blood Test"),
        ("Jhelum Blood Bank",),
    ),
    Paper(
        "dengue",
        """PUNJAB CARE LABS
www.punjabcarelabs.example    UAN 0304-1112223
Patient    Usman Sample    Gender    M
Sample Date    18-09-2026    Report Date    19-09-2026
DENGUE SEROLOGY
Dengue NS1 Antigen    POSITIVE
Dengue IgM    NEGATIVE
Dengue IgG    NEGATIVE
Platelet Count    96000    /uL    150000 - 400000
Haematocrit    47    %    40 - 50""",
        BLOOD,
        date(2026, 9, 19),
        ("Dengue Serology",),
        ("Punjab Care Labs",),
    ),
    Paper(
        "glucose-slip",
        """Family Health Clinic
Blood Sugar Slip
Hina Sample    12/07/26
Fasting    118 mg/dL
2 hours after breakfast    172 mg/dL
Checked by nurse""",
        BLOOD,
        date(2026, 7, 12),
        ("Blood Sugar Slip", "Blood Sugar", "Blood Test"),
        ("Family Health Clinic",),
    ),
    Paper(
        "rx-diabetes",
        """Dr. Farah Sample
MBBS, FCPS (Medicine)
Consultant Physician
Indus Medical Complex, Sialkot
Pt: Hina Sample    F/29    Date: 15-06-2026
Rx
1. Tab Metformin 500 mg    1+0+1    after meals    3 months
2. Tab Ferrous Sulphate 200 mg    0+1+0    2 months
Low sugar diet. Walk daily.
Review after 3 months with HbA1c""",
        PRESCRIPTION,
        date(2026, 6, 15),
        ("Prescription",),
        ("Indus Medical Complex", "Indus Medical Complex, Sialkot", "Dr. Farah Sample"),
    ),
    Paper(
        "rx-infection",
        """KASHMIR ENT CLINIC
Dr Tariq Sample    PMDC 00000-P
Timings 5 pm to 9 pm
Name: Hina Sample
Dated: 28 August 2026
Dx: Acute tonsillitis
Cap Amoxicillin 500mg    TDS    7 days
Tab Paracetamol 500mg    SOS for fever
Betadine gargles    twice daily
Allergic to: none known
Next visit 04 September 2026""",
        PRESCRIPTION,
        date(2026, 8, 28),
        ("Prescription",),
        ("Kashmir ENT Clinic", "Dr Tariq Sample", "Dr. Tariq Sample"),
    ),
    Paper(
        "rx-eye",
        """Roshni Eye Hospital
Outdoor Ticket No. 5512
Usman Sample    M    33
02/10/2026
Advised:
Moxifloxacin eye drops    1 drop 4 times a day    both eyes
Artificial tears    1 drop at night
Avoid dust and screen use""",
        PRESCRIPTION,
        date(2026, 10, 2),
        ("Prescription",),
        ("Roshni Eye Hospital",),
    ),
    Paper(
        "rx-heart",
        """HEART CARE CENTRE
Prof. Dr. Naveed Sample, Cardiologist
Patient Bilal Sample    Visit Date 09-Nov-2026
BP 150/95    Pulse 82    Weight 86 kg
Tab. Losartan 50 mg    once daily
Tab. Rosuvastatin 10 mg    at night
Tab. Aspirin 75 mg    after lunch
Tests advised: Lipid profile, ECG, serum creatinine
Follow up 09-Dec-2026""",
        PRESCRIPTION,
        date(2026, 11, 9),
        ("Prescription",),
        ("Heart Care Centre", "Prof. Dr. Naveed Sample", "Dr. Naveed Sample"),
    ),
    Paper(
        "rx-child",
        """Little Stars Children Clinic, Kharian
Baby Zoya Sample    Age 2 yrs    Wt 11 kg
20.12.2025
Syp. Ibuprofen    5 ml    every 8 hours
Syp. Cetirizine    2.5 ml    at bedtime
ORS    after every loose stool
Dr. Ayesha Sample""",
        PRESCRIPTION,
        date(2025, 12, 20),
        ("Prescription",),
        (
            "Little Stars Children Clinic",
            "Little Stars Children Clinic, Kharian",
            "Dr. Ayesha Sample",
        ),
    ),
    Paper(
        "xray-chest",
        """Margalla Imaging & Diagnostics
Patient: Hina Sample    ID: MX-2291
Exam: X-RAY CHEST PA VIEW
Exam Date: 30 August 2026
FINDINGS
Heart size is normal. Both lung fields are clear.
No pleural effusion. Bony thorax is intact.
IMPRESSION
Normal chest radiograph.
Dr. Saad Sample, Radiologist""",
        REPORT,
        date(2026, 8, 30),
        (
            "X-ray Chest PA View",
            "Exam: X-ray Chest PA View",
            "Chest X-ray PA View",
            "X-ray Chest",
            "Chest X-ray",
        ),
        ("Margalla Imaging & Diagnostics",),
    ),
    Paper(
        "us-abdomen",
        """AL-REHMAN ULTRASOUND CENTRE
ULTRASOUND ABDOMEN AND PELVIS
Name: Hina Sample    Date: 21/05/2026
Liver: Normal size with mildly increased echogenicity.
Gall bladder: A single calculus of 9 mm is seen. Wall is not thick.
Kidneys: Both normal in size. No stone or hydronephrosis.
Spleen and pancreas are normal.
Impression: Gall stone. Fatty liver grade I.""",
        REPORT,
        date(2026, 5, 21),
        ("Ultrasound Abdomen and Pelvis",),
        ("Al-Rehman Ultrasound Centre",),
    ),
    Paper(
        "mri-spine",
        """Capital Scan Centre, Islamabad
Ref No. 3321    DOB: 14/02/1981
Patient: Bilal Sample
MRI LUMBOSACRAL SPINE
Scan date 6 March 2026    Report date 7 March 2026
Technique: Multiplanar T1 and T2 images without contrast.
L4-L5: Diffuse disc bulge with mild narrowing of both foramina.
L5-S1: Normal.
Conclusion: Mild degenerative disc disease at L4-L5.""",
        REPORT,
        date(2026, 3, 7),
        ("MRI Lumbosacral Spine",),
        ("Capital Scan Centre", "Capital Scan Centre, Islamabad"),
    ),
    Paper(
        "urine",
        """Chenab Diagnostic Laboratory
Main G.T. Road, Gujrat
Patient Name: Usman Sample
Collected: 01-12-2026    Reported: 01-12-2026
URINE ROUTINE EXAMINATION
Colour    Pale yellow
Protein    Trace    Nil
Glucose    Nil    Nil
Pus cells    12 - 15 /HPF    0 - 5
Red cells    2 - 3 /HPF    0 - 2""",
        REPORT,
        date(2026, 12, 1),
        ("Urine Routine Examination",),
        ("Chenab Diagnostic Laboratory",),
    ),
    Paper(
        "ecg",
        """Sample City Hospital
12 LEAD ECG REPORT
Bilal Sample, 45 years    Recorded 09-Nov-2026 18:42
Rate 82/min    PR 168 ms    QRS 94 ms    QTc 421 ms
Sinus rhythm. Left axis deviation.
No acute ST-T changes.""",
        REPORT,
        date(2026, 11, 9),
        ("12 Lead ECG Report", "12 Lead ECG", "ECG Report"),
        ("Sample City Hospital",),
    ),
    Paper(
        "biopsy",
        """Sutlej Institute of Pathology
Histopathology Report
Specimen No. H-1190/26
Received: 04 February 2026
Reported: 11 February 2026
Specimen: Skin lesion, left forearm
Microscopy: Benign naevus cells in nests. No atypia or mitosis.
Diagnosis: Benign intradermal naevus""",
        REPORT,
        date(2026, 2, 11),
        ("Histopathology Report",),
        ("Sutlej Institute of Pathology",),
    ),
    Paper(
        "discharge-gall",
        """INDUS MEDICAL COMPLEX, SIALKOT
Department of Surgery
DISCHARGE SUMMARY
Patient: Hina Sample    MR 55120    Bed 14
Admitted: 07-07-2026    Discharged: 10-07-2026
Diagnosis: Symptomatic gall stones
Procedure: Laparoscopic cholecystectomy on 08-07-2026
Hospital course: Uneventful recovery. Wound clean.
Medicines at home:
Tab. Paracetamol 1 g    three times a day    5 days
Cap. Omeprazole 20 mg    before breakfast    14 days
Follow up in surgical OPD on 17-07-2026""",
        DISCHARGE,
        date(2026, 7, 10),
        ("Discharge Summary",),
        ("Indus Medical Complex", "Indus Medical Complex, Sialkot"),
    ),
    Paper(
        "discharge-dengue",
        """District Headquarters Hospital Gujrat
Medical Unit II
DISCHARGE SLIP
Usman Sample s/o Sample    Ward 3
D.O.A 19/9/26    D.O.D 24/9/26
Final diagnosis: Dengue fever without warning signs
Treated with fluids and paracetamol.
Platelets on discharge 142000
Advice: Rest, plenty of fluids, repeat CBC after 3 days""",
        DISCHARGE,
        date(2026, 9, 24),
        ("Discharge Slip", "Discharge Summary"),
        ("District Headquarters Hospital Gujrat", "District Headquarters Hospital"),
    ),
    Paper(
        "discharge-birth",
        """Mother & Child Hospital
Discharge Card
Name: Sadia Sample    Age: 27
Date of admission: 2 October 2026
Date of delivery: 2 October 2026
Date of discharge: 4 October 2026
Normal vaginal delivery of a healthy boy, 3.2 kg.
Iron and calcium tablets for 3 months.
Vaccination of the baby: BCG and polio given.""",
        DISCHARGE,
        date(2026, 10, 4),
        ("Discharge Card", "Discharge Summary"),
        ("Mother & Child Hospital",),
    ),
    Paper(
        "vaccination",
        """Government of Sample Province
Immunization Card
Child: Zoya Sample    Born: 11-11-2023
BCG    12-11-2023
Pentavalent I    25-12-2023
Pentavalent II    24-01-2024
Measles I    15-08-2024""",
        None,
        None,
        ("Immunization Card",),
        (),
    ),
    Paper(
        "bill",
        """Ravi Medical Centre
CASH RECEIPT
Receipt No 90871    Date 11-02-2026
Bilal Sample
Consultation fee    2000
Liver function test    1800
Renal function test    1500
Total Rs.    5300
Paid in cash. Thank you.""",
        None,
        date(2026, 2, 11),
        ("Cash Receipt",),
        ("Ravi Medical Centre",),
    ),
]
BY_ID = {paper.id: paper for paper in PAPERS}
