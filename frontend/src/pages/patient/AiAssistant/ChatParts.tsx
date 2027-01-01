import { useEffect, useRef, type FormEvent } from 'react';
import { ReadingLine } from '../../../components/assistant/ReadingLine';
import { AssistantAnswer } from '../../../components/common/AssistantAnswer';
import { Icon } from '../../../components/patient/icons/Icon';
import { useApp } from '../../../context/AppStore';
import { useSession } from '../../../services/clinic/clinicStore';

export function ChatMessages() {
  const { messages, typing, openModal } = useApp();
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
              <AssistantAnswer
                answer={message.answer}
                whose="your records"
                openRecord={(id) => openModal({ kind: 'record', id })}
              />
            ) : (
              <p>{message.text}</p>
            )}
          </div>
        ),
      )}
      {typing && (
        <ReadingLine
          text="Reading your records"
          reads={messages[messages.length - 1]?.kind !== 'friendly'}
        />
      )}
    </div>
  );
}

interface InputProps {
  value: string;
  onChange: (value: string) => void;
}

export function ChatInput({ value, onChange }: InputProps) {
  const { sendMessage, typing } = useApp();
  const { hasAi } = useSession();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // On a phone this would open the keyboard over half of the page.
    if (window.matchMedia('(hover: hover)').matches) input.current?.focus({ preventScroll: true });
  }, []);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Keeps the text when nothing was sent (for example while an answer is on its way).
    if (sendMessage(value)) onChange('');
  };
  return (
    <form className="chat-input" onSubmit={submit}>
      <input
        ref={input}
        aria-label="Ask the assistant"
        value={value}
        maxLength={500}
        disabled={!hasAi}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Ask about your records"
      />
      <button type="submit" aria-label="Send" disabled={typing || !hasAi || !value.trim()}>
        <Icon name="send" />
      </button>
    </form>
  );
}
