import { useEffect, useState } from 'react';
import type { Mood } from '../components/assistant/Robot';
import type { ChatMessage } from './useAssistantChat';

const SHOWN_MS = 3200;

/** How the robot looks: what the assistant is doing, and for a moment how the search ended. */
export function useMood(messages: ChatMessage[], typing: boolean, writing: boolean): Mood {
  const last = messages[messages.length - 1];
  const [seen, setSeen] = useState(last?.id);
  useEffect(() => {
    if (!last || last.id === seen) return;
    const timer = window.setTimeout(() => setSeen(last.id), SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [last, seen]);

  // For small talk no record is read.
  if (typing) return last?.kind === 'friendly' ? 'listening' : 'reading';
  if (last?.from === 'bot' && last.id !== seen) {
    if (last.answer) return last.answer.parts.length ? 'happy' : 'sorry';
    return last.kind === 'friendly' ? 'happy' : 'sorry';
  }
  return writing ? 'listening' : 'idle';
}
