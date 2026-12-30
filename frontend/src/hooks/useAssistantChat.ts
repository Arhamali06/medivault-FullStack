import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  askAssistant,
  soundsUrgent,
  URGENT_ADVICE,
  type AssistantAnswer,
} from '../services/clinic/assistant';
import { createId } from '../utils/id';

export interface ChatMessage {
  id: string;
  from: 'user' | 'bot';
  at: string;
  text: string;
  answer?: AssistantAnswer;
}

export interface AssistantChat {
  messages: ChatMessage[];
  typing: boolean;
  /** Returns false (and sends nothing) while an answer is on its way or there is nothing to send. */
  send: (text: string, patientId?: string) => boolean;
  clear: () => void;
}

const MAX_QUESTION = 500;
const REMEMBERED = 2;

const message = (from: ChatMessage['from'], text: string, answer?: AssistantAnswer) => ({
  id: createId('msg'),
  from,
  at: new Date().toISOString(),
  text,
  answer,
});

/** One chat with the assistant. It is only kept while the dashboard is open. */
export function useAssistantChat(): AssistantChat {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typing, setTyping] = useState(false);
  /** Set while an answer is on its way. Another value means that nobody waits for it any more. */
  const waiting = useRef<symbol | null>(null);
  /** The last questions, so the assistant understands "and the platelets?". */
  const earlier = useRef<string[]>([]);

  useEffect(
    () => () => {
      waiting.current = null;
    },
    [],
  );

  const send = useCallback((text: string, patientId?: string): boolean => {
    const question = text.trim().slice(0, MAX_QUESTION);
    if (!question || waiting.current) return false;
    const mine = Symbol();
    waiting.current = mine;
    const asked = message('user', question);
    const urgent = !patientId && soundsUrgent(question) ? [message('bot', URGENT_ADVICE)] : [];
    setMessages((list) => [...list, asked, ...urgent]);
    setTyping(true);
    const previous = earlier.current;
    void askAssistant(question, previous, patientId).then((result) => {
      if (waiting.current !== mine) return;
      waiting.current = null;
      setTyping(false);
      if (typeof result === 'string') {
        setMessages((list) => [...list, message('bot', result)]);
        return;
      }
      earlier.current = [...previous, question].slice(-REMEMBERED);
      setMessages((list) => [...list, message('bot', '', result)]);
    });
    return true;
  }, []);

  const clear = useCallback(() => {
    waiting.current = null;
    earlier.current = [];
    setTyping(false);
    setMessages([]);
  }, []);

  return useMemo(() => ({ messages, typing, send, clear }), [messages, typing, send, clear]);
}
