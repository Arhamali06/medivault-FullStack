import type { RecordStatus } from '../types/clinic';

export const CATEGORIES = [
  'Blood Tests',
  'Prescriptions',
  'Reports',
  'Discharge Summaries',
  'Other',
];

export interface ChatMessage {
  id: number;
  from: 'user' | 'bot';
  text: string;
  attachment?: { name: string; meta: string };
  source?: string;
}

export const INITIAL_CHAT: ChatMessage[] = [
  {
    id: 1,
    from: 'bot',
    text: 'The AI service is not connected yet. You can browse your record details here, but this assistant does not provide verified clinical findings.',
  },
];

export function getBotReply(text: string): string {
  return `I received your question about "${text}". The AI service is not configured, so I can't interpret medical information or provide a generated answer. Please consult a healthcare professional for advice.`;
}

export const STATUS_CLASS: Record<RecordStatus, string> = {
  Processed: 'p-ok',
  Processing: 'p-wa',
  Failed: 'p-er',
  'Not Processed': 'p-wa',
};
