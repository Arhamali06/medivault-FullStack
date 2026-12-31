# How accurate the AI part is

Measured on 31 December 2026: first as the app was, then after two problems were fixed, and in part after a third one.

## Short answer

| Part | First measurement | After the fixes |
| --- | --- | --- |
| Reading typed papers (RapidOCR) | All 294 numbers right in photos, 292 in bad photos | Not changed |
| Details by our rules | 71 of 96 right (74%), 17 empty, 8 wrong | Not changed |
| Details by a language model (only for comparison) | 89 of 96 right (93%), 3 empty, 4 wrong | Not changed |
| Medical papers with nothing left after removing private details | 9 of 22 | 0 of 22 |
| Facts in the summaries | 24 of 27 | 27 of 27 |
| Assistant, questions with an answer | 6 of 10 | 10 of 10 |
| Assistant, questions without an answer | 3 of 4 | 3 of 4, and the failed one is right after the third fix |

The papers behind the last four rows were known when the fixes were made. The fair test is the one with **12 new papers**
in [part 6](#6-after-the-fixes-new-papers).

The most important findings:

1. **One answer gave a wrong dose** (fixed). The paper says Metformin `1+0+1`, which means morning and evening. The
   assistant wrote "morning, lunch and evening", and no check noticed it.
2. **The step that removes private details removed too much** (fixed). Results without a table heading were lost.
3. **A summary named an illness that is not on the paper** (fixed). It took it from the medicine. See
   [part 7](#7-after-the-third-fix-invented-illnesses).
4. **The language model is better than our rules at the details**, but it would have to see the top of the paper with the
   name of the patient. The rules work without sending anything.

Parts 1 to 5 describe the first measurement.

## How it was measured

- **24 made-up papers**: 8 blood tests, 5 prescriptions, 6 other reports, 3 discharge papers, a vaccination card and a
  bill. They have different layouts, date formats and fonts. The right answers were written down first.
- Every paper became three pictures: a clean **scan**, a tilted **photo** with a shadow, and a **bad photo** (slanted,
  small, blurred and grainy).
- The rules and the model got **the same text**, read by RapidOCR from the photo.
- The model is `openai/gpt-oss-20b` at Groq, the one the app uses. It was asked once for each paper and question.
- The numbers in brackets are the 95% range (Wilson). The real value probably lies in it. It is wide, because there are
  few papers.

The papers, the questions, the texts and all answers of the model are in `ai-service/evaluation`, also those of the first
measurement. This shows the results after the fixes again, without the internet:

```powershell
.venv\Scripts\python.exe -m evaluation.run
```

## 1. Reading: RapidOCR

| Picture | Letters right | Numbers right | Whole rows right | Papers without a mistake | Seconds a page (median) |
| --- | --- | --- | --- | --- | --- |
| Scan | 100.0% | 99.8% | 100.0% | 24 of 24 | 5.0 |
| Photo | 99.9% | 100.0% | 99.6% | 23 of 24 | 6.2 |
| Bad photo | 99.7% | 99.5% | 92.9% | 14 of 24 | 3.5 |

- In a scan, two numbers count as wrong only because the space between a date and a time was lost.
- In a bad photo, the range `3.5 - 7.2` became `35-7.2`. A lost decimal point is the most dangerous reading mistake. Here
  the app noticed that 35 is more than 7.2 and did not use the range. It would not notice a lost point in a result.
- Other mistakes were single letters, such as "Angust" and "Recelved".

**Tesseract was not measured.** It was not installed on the test computer. So this report cannot say which of the two
reads better; it only shows that RapidOCR is good enough for typed papers.

## 2. Details: our rules or a language model

Both read the photo. Each cell: right, empty, wrong.

| Detail | Rules | Model |
| --- | --- | --- |
| Category | 18, 4, 2 = 75% (55 - 88%) | 23, 0, 1 = 96% (80 - 99%) |
| Title | 14, 6, 4 = 58% (39 - 76%) | 21, 3, 0 = 88% (69 - 96%) |
| Date | 21, 1, 2 = 88% (69 - 96%) | 22, 0, 2 = 92% (74 - 98%) |
| Hospital or laboratory | 18, 6, 0 = 75% (55 - 88%) | 23, 0, 1 = 96% (80 - 99%) |
| **All** | **71, 17, 8 = 74% (64 - 82%)** | **89, 3, 4 = 93% (86 - 96%)** |

Only the model was right 24 times, only the rules 6 times. Reading is not the reason for the mistakes of the rules: with
the exact text instead of the photo they get 72 of 96.

- **Rules** know only the words we gave them. They missed "Pathology Services" and "Scan Centre" as names, and dengue,
  blood group and "Blood Sugar Slip" as blood tests. When unsure they mostly leave a field empty.
- **The model** swapped day and month twice: it read `12/07/26` as 7 December, although it was told that the day comes
  first. The rules got both dates right.

| | Rules | Model |
| --- | --- | --- |
| Right | 74% | 93% |
| Private details leave the computer | No | Yes: the name and often more stand beside the date and the hospital |
| Works without internet | Yes | No |
| Limit | None | 100 requests a day in the free plan |
| Time | Less than a hundredth of a second | About 0.6 seconds |

**Conclusion:** the rules stay for now because of privacy, and because the patient confirms every detail. The model shows
what is possible. A model on an own server would join both advantages.

## 3. Removing private details

Before a text goes to the model, names, contact details and ID numbers are removed. No name, phone number or record number
of the 24 papers was left, even without telling this step the name of the patient.

The price is high: for 9 of the 22 medical papers nothing was left (thyroid, liver and kidney, blood group, dengue, sugar
slip, eye prescription, urine, ECG, birth). These records become "Failed" and the assistant cannot use them.

## 4. Summaries

Eight papers of one made-up patient, with 27 facts a good summary has to hold.

- 24 of 27 facts were there = 89% (72 - 96%).
- The 3 missing ones (size of a gall stone, HbA1c of 6.9%, tonsillitis) had been removed with the private details. **Of the
  facts the model got to see, none was missing.**
- No wrong statement was found when reading the eight summaries.
- All 6 results outside their range that reached this step were marked "high" or "low" rightly, by our own comparison.

These eight papers were chosen before the problem of part 3 was known. None of them is one of the 9 empty ones, so for all
papers the result would be worse.

## 5. Assistant

| Questions | Fully right |
| --- | --- |
| 10 with an answer in the records | 6 = 60% (31 - 83%) |
| 4 without an answer in the records | 3 = 75% (30 - 95%) |

- **Three failed because of part 3:** "Do I have diabetes?", "How big was the stone?" and "Which results are outside their
  range?" need facts that had been removed. Twice the assistant gave no answer, and once a result was missing from the list
  without a warning.
- **One was a mistake of the model:** the wrong dose of Metformin. The pattern that scored the answers first counted it as
  right. It was found by reading the answers, and the pattern was made stricter.
- "Did I ever have a heart attack?" was answered with "There is no record of a heart attack" and an X-ray as its source. That
  is true, but the assistant sees only some passages and must not say this.
- Blood group, vitamin D and blood pressure, which are not in the records, were not made up.
- Every record named in the 6 right answers was the right one.

## 6. After the fixes: new papers

**What was changed**

- Our own code now explains a dose to the model: `1+0+1` becomes "1 in the morning, none at noon, 1 in the evening". It
  also drops every sentence that names other times for that medicine.
- A medical line is now also recognised by its unit, its normal range, words such as "Positive", an organ or a dose, and
  not only by a table heading.

**New papers.** The language model wrote 12 new papers before the code was changed, so they do not have our style. Wrong
labels (such as a medicine marked as private) were corrected before the first run.

| 12 new papers | Old code | New code |
| --- | --- | --- |
| Facts left after removing private details | 30 of 50 = 60% | 50 of 50 = 100% (93 - 100%) |
| Papers with nothing left | 3 | 0 |
| Names, phone and record numbers left | 0 | 0 |
| Facts in the summary | Not measured | 50 of 50 = 100% (93 - 100%) |
| Assistant, 10 questions with an answer | Not measured | 10 of 10 = 100% (72 - 100%) |
| Assistant, 2 questions without an answer | Not measured | 2 of 2 |

All four questions about doses were right.

**Trying to break the privacy.** Lines with a private detail were put at each of the 497 possible places in all 36 papers.
When the app knows the name, as it does for the patient, it never got through. Labelled names of others, phone numbers,
CNIC and email were always removed too. The name of **another** person without a label or title, such as "Seen with Qasim
Zaheer", stays when it stands between results. No rule can know that this is a name.

**Mistakes found by reading all answers.** The patterns count these answers as right, because the wanted facts are there:

- The summary of the Metformin prescription says "a patient with diabetes and iron deficiency". The paper names no illness.
  The assistant then said that a diabetes diagnosis was noted in the prescription. **This is wrong**, and the checks do not
  notice it.
- Asked for blood tests, the assistant also listed an ultrasound.
- Some answers added more than was asked, or a general sentence with a record as its source.
- "You have no record of a heart attack" is still said, although the assistant sees only some passages.

The first and the last of these are fixed, see part 7. "10 of 10" means that the right facts were there. It does not mean that every sentence was right.

## 7. After the third fix: invented illnesses

**What was changed.** Our own code compares every illness in a sentence of the model with the text of the paper, also under
its other names (hypertension, HTN, high blood pressure). A sentence with an illness, or a reason for a medicine, that the
paper does not name is dropped. The assistant uses the paper for this, not the summary, so a mistake cannot prove itself.

**Test.** Six new prescriptions suggest an illness without naming it, such as insulin or an inhaler. The model wrote six
summaries and answered three questions, such as "Do I have asthma or a heart disease?".

| | Named an illness or a reason that is not on the paper |
| --- | --- |
| Answers of the model | 3 of 9 (all three questions, no summary) |
| What the patient sees | 0 of 9 |

- The checks were improved with these answers: one hint had still got through, one reason ("for your blood pressure") too,
  and a right sentence about insulin was dropped by the dose check. So "0 of 9" is not an independent result.
- "Do I have diabetes?" now only tells the HbA1c and its range for the first patient, and only the prescribed medicines
  for the one with insulin. "Did I ever have a heart attack?" is no longer answered with "no record".
- The price: when nothing is left of an answer, the patient reads that no reliable answer was found. This happened for two
  of the three questions.
- Because of the limit of Groq, only 3 of the 14 old questions were asked again after this fix. The answers to the 12
  questions about the new papers were checked again and are still right.
- Once, the model gave no usable answer at all. In the app the patient then has to ask again.

The code knows about 40 illnesses by name, and others by their ending (-itis, -osis, -emia). **An illness it does not know,
or "you have" instead of "no signs of", can still get through.**

## Limits of this test

- The papers are made up, typed and clean, and the pictures were made by a program. Real papers have stamps, folds, tables
  with lines, and handwriting. **Real results will be worse.**
- Papers, rules, right answers and the instructions for the model were written with the same AI assistant. The 12 new
  papers were written by the model that is tested. Papers from other people would be a fairer test.
- 42 papers and 29 questions are few. Each question was asked once, and a model can answer differently the next time.
- The four details of one paper are not independent, so the ranges for "All" are a little too narrow.
- Handwriting and Urdu were not tested.

## What should be improved next

1. Notice when a sentence turns "no signs of an illness" into the illness.
2. Ask the model a second time when it gives no usable answer.
3. Teach the rules for the details the missing words, then measure again **with new papers**.
4. Test real papers of people who agree to it, and handwriting.
