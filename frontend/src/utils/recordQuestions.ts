import type { IconName } from '../components/patient/icons/iconNames';
import type { MedicalRecord } from '../types/clinic';
import { showDay } from './dates';

/** Questions a patient can ask with one press, made from the records that are really there. */

export interface RecordQuestion {
  icon: IconName;
  text: string;
}

type Described = Pick<MedicalRecord, 'title' | 'category' | 'recordDate'>;

const ICONS: Record<string, IconName> = {
  'Blood Tests': 'drop',
  Prescriptions: 'pill',
  Reports: 'file',
  'Discharge Summaries': 'bld',
};
export const recordIcon = (category: string): IconName => ICONS[category] ?? 'folder';

export function questionAbout({ title, category, recordDate }: Described): string {
  const day = recordDate && showDay(recordDate);
  if (category === 'Prescriptions' && day) return `What was I prescribed on ${day}?`;
  if (category === 'Discharge Summaries' && day)
    return `What does my discharge summary from ${day} say?`;
  return `What does my ${title}${day && ` from ${day}`} show?`;
}

const ACROSS: RecordQuestion[] = [
  { icon: 'pulse', text: 'Which results are outside their normal range?' },
  { icon: 'list', text: 'Summarize my medical history' },
  { icon: 'shk', text: 'What are my allergies?' },
  { icon: 'pill', text: 'Which medicines do I take?' },
];

/** `records` = the ones that can be read, newest first. The first four are shown at the start. */
export function suggestedQuestions(records: MedicalRecord[]): RecordQuestion[] {
  const seen = new Set<string>();
  const newest = records.filter(
    ({ category }) => !seen.has(category) && Boolean(seen.add(category)),
  );
  const own = newest.map((record) => ({
    icon: recordIcon(record.category),
    text: questionAbout(record),
  }));
  return records.length
    ? [...own.slice(0, 2), ACROSS[0], ACROSS[1], ...own.slice(2), ...ACROSS.slice(2)]
    : ACROSS.slice(1);
}
