import { useEffect, useRef, type FormEvent } from 'react';
import type { ChatMessage } from '../../hooks/useAssistantChat';
import { AssistantAnswer } from '../common/AssistantAnswer';
import { Icon } from '../patient/icons/Icon';
import { ReadingLine } from './ReadingLine';

interface MessagesProps {
  messages: ChatMessage[];
  typing: boolean;
  /** Whose records are read, such as "your records". */
  whose: string;
  openRecord: (id: string) => void;
}

/** Questions and answers, for patients and doctors. */
export function ChatMessages({ messages, typing, whose, openRecord }: MessagesProps) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A new answer is shown from its question on, so a long one is read from the top.
    const questions = list.current?.querySelectorAll<HTMLElement>('.chat-question');
    const last = questions?.[questions.length - 1];
    if (last) list.current?.scrollTo({ top: last.offsetTop - 16 });
  }, [messages, typing]);

  return (
    <div className="chat-list" ref={list} aria-live="polite">
      {messages.map((message) =>
        message.from === 'user' ? (
          <p className="chat-question" key={message.id}>
            {message.text}
          </p>
        ) : (
          <div
            className={`chat-answer${message.kind ? ` is-${message.kind}` : ''}`}
            key={message.id}
          >
            {message.kind === 'urgent' && <Icon name="warn" />}
            {message.answer ? (
              <AssistantAnswer answer={message.answer} whose={whose} openRecord={openRecord} />
            ) : (
              <p>{message.text}</p>
            )}
          </div>
        ),
      )}
      {typing && (
        <ReadingLine
          text={`Reading ${whose}`}
          reads={messages[messages.length - 1]?.kind !== 'friendly'}
        />
      )}
    </div>
  );
}

interface InputProps {
  value: string;
  placeholder: string;
  disabled: boolean;
  typing: boolean;
  onChange: (value: string) => void;
  /** Returns whether the question was sent. */
  onSend: (text: string) => boolean | undefined;
}

export function ChatInput(props: InputProps) {
  const { value, placeholder, disabled, typing, onChange, onSend } = props;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // On a phone this would open the keyboard over half of the page.
    if (window.matchMedia('(hover: hover)').matches) input.current?.focus({ preventScroll: true });
  }, []);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Keeps the text when nothing was sent (for example while an answer is on its way).
    if (onSend(value)) onChange('');
  };
  return (
    <form className="chat-input" onSubmit={submit}>
      <input
        ref={input}
        aria-label="Ask the assistant"
        value={value}
        maxLength={500}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
      <button type="submit" aria-label="Send" disabled={typing || disabled || !value.trim()}>
        <Icon name="send" />
      </button>
    </form>
  );
}
