import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  askAssistant,
  soundsUrgent,
  URGENT_ADVICE,
  type AssistantAnswer,
} from '../services/clinic/assistant';
import { createId } from '../utils/id';
import { smallTalkReply } from '../utils/smallTalk';

export interface ChatMessage {
  id: string;
  from: 'user' | 'bot';
  at: string;
  text: string;
  answer?: AssistantAnswer;
  /** Small talk (also the message of the user, for which no record is read), or a warning to get help now. */
  kind?: 'friendly' | 'urgent';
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
/** A friendly reply is there at once, which feels like a machine. */
const FRIENDLY_PAUSE_MS = 1500;

const message = (
  from: ChatMessage['from'],
  text: string,
  more?: Pick<ChatMessage, 'answer' | 'kind'>,
): ChatMessage => ({
  id: createId('msg'),
  from,
  at: new Date().toISOString(),
  text,
  ...more,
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
    const reply = smallTalkReply(question, patientId ? 'doctor' : 'patient');
    const mine = Symbol();
    waiting.current = mine;
    if (reply) {
      setMessages((list) => [...list, message('user', question, { kind: 'friendly' })]);
      setTyping(true);
      window.setTimeout(() => {
        if (waiting.current !== mine) return;
        waiting.current = null;
        setTyping(false);
        setMessages((list) => [...list, message('bot', reply, { kind: 'friendly' })]);
      }, FRIENDLY_PAUSE_MS);
      return true;
    }
    const asked = message('user', question);
    const urgent =
      !patientId && soundsUrgent(question)
        ? [message('bot', URGENT_ADVICE, { kind: 'urgent' })]
        : [];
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
      setMessages((list) => [...list, message('bot', '', { answer: result })]);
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
