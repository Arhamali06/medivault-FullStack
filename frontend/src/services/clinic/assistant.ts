import { ApiError, request } from '../api';

/** Questions to the assistant. The server decides which records it may read for each of them. */

export interface AnswerSource {
  /** '' = the medical history. */
  recordId: string;
  title: string;
  date: string;
}
export interface AssistantAnswer {
  /** Empty when the answer is not in the records. */
  parts: { text: string; sources: AnswerSource[] }[];
  /** How many records it could read, and how many have no summary yet. */
  read: number;
  unread: number;
}

export const ASSISTANT_PRIVACY =
  'Your question and the parts of the records that fit it go to the AI service Groq. Names, contact details and ID numbers are removed first as far as they are recognised.';

/** The answer, or text that says why there is none. */
export async function askAssistant(
  question: string,
  previous: string[],
  patientId?: string,
): Promise<AssistantAnswer | string> {
  try {
    return await request<AssistantAnswer>(patientId ? '/doctor/assistant' : '/patient/assistant', {
      method: 'POST',
      body: { question, previous, ...(patientId && { patientId }) },
    });
  } catch (error) {
    return error instanceof ApiError ? error.message : 'The assistant could not be reached.';
  }
}

const URGENT =
  /chest pain|heart attack|stroke|(?:can(?:'|’)?t|cannot|can not|hard to|difficulty|trouble) breath|unconscious|faint(?:ed|ing)|seizure|overdose|poison|bleeding (?:a lot|heavily|badly)|suicid|kill myself|end my life/i;

/** Words that can mean an emergency. A reading of old records is no help then. */
export const soundsUrgent = (question: string): boolean => URGENT.test(question);
export const URGENT_ADVICE =
  'If this is happening now, do not wait for an answer here: call 1122 or go to the nearest emergency department.';
