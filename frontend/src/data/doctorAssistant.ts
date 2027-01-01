import type { IconName } from '../components/patient/icons/iconNames';

/** Texts of the doctor's assistant page. */

export interface SuggestedQuestion {
  icon: IconName;
  text: string;
}

export const SUGGESTED_QUESTIONS: SuggestedQuestion[] = [
  { icon: 'list', text: 'Summarize the records of this patient' },
  { icon: 'flask', text: 'Which results are outside their normal range?' },
  { icon: 'pill', text: 'Which medicines are mentioned?' },
  { icon: 'shk', text: 'Are there any allergies?' },
  { icon: 'steth', text: 'Which diagnoses are mentioned?' },
  { icon: 'file', text: 'What does the latest report say?' },
  { icon: 'drop', text: 'How did the hemoglobin change?' },
  { icon: 'cal', text: 'Is a follow-up recommended?' },
];
