import { useEffect, useRef, useState, type FormEvent } from 'react';
import { images } from '../../../assets';
import { AssistantAnswer } from '../../../components/common/AssistantAnswer';
import { Icon } from '../../../components/patient/icons/Icon';
import { useApp } from '../../../context/AppStore';
import { useSession } from '../../../services/clinic/clinicStore';
import { getInitials } from '../../../utils/initials';

export function ChatMessages() {
  const { messages, typing, profile, openModal } = useApp();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, typing]);

  const avatar = (
    <div className="bav">
      <img src={images.robotHead} alt="" />
    </div>
  );
  return (
    <div className="msgs" aria-live="polite">
      {messages.map((m) =>
        m.from === 'user' ? (
          <div className="um" key={m.id}>
            <span>{m.text}</span>
            <div className="av">{getInitials(profile.fullName)}</div>
          </div>
        ) : (
          <div className="bm2" key={m.id}>
            {avatar}
            <div className="bt">
              {m.answer ? (
                <AssistantAnswer
                  answer={m.answer}
                  whose="your records"
                  openRecord={(id) => openModal({ kind: 'record', id })}
                />
              ) : (
                m.text
              )}
            </div>
          </div>
        ),
      )}
      {typing && (
        <div className="bm2">
          {avatar}
          <div className="dots3" role="status" aria-label="The assistant is reading your records">
            <i />
            <i />
            <i />
          </div>
        </div>
      )}
      <div ref={end} />
    </div>
  );
}

export function ChatInput() {
  const { sendMessage, typing } = useApp();
  const { hasAi } = useSession();
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Keeps the text when nothing was sent (for example while an answer is on its way).
    if (sendMessage(value)) setValue('');
  };
  return (
    <form className="inp" onSubmit={submit}>
      <label>
        <input
          ref={inputRef}
          aria-label="Ask the assistant"
          value={value}
          maxLength={500}
          disabled={!hasAi}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Ask a question about your records..."
        />
      </label>
      <button type="submit" aria-label="Send" disabled={typing || !hasAi}>
        <Icon name="arr" />
      </button>
    </form>
  );
}
