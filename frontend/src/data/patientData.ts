import type { RecordStatus } from '../types/clinic';

export const CATEGORIES = [
  'Blood Tests',
  'Prescriptions',
  'Reports',
  'Discharge Summaries',
  'Other',
];

export const STATUS_CLASS: Record<RecordStatus, string> = {
  Processed: 'p-ok',
  Processing: 'p-wa',
  Failed: 'p-er',
  'Not Processed': 'p-wa',
};
