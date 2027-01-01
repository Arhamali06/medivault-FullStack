import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Robot } from '../../../components/assistant/Robot';
import { Icon } from '../../../components/patient/icons/Icon';
import { useApp } from '../../../context/AppStore';
import { PATIENT_ROUTES } from '../../../routes/paths';
import type { RecordQuestion } from '../../../utils/recordQuestions';

/** Starts the chat from the Overview: the question is already on its way when the assistant opens. */
export function AskBox({ questions }: { questions: RecordQuestion[] }) {
  const { sendMessage } = useApp();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const ask = (question: string) => {
    if (!question.trim()) return;
    sendMessage(question);
    navigate(PATIENT_ROUTES.assistant);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    ask(text);
  };
  return (
    <div className="home-ask">
      <Robot mood={text.trim() ? 'listening' : 'idle'} />
      <div>
        <form className="chat-input" onSubmit={submit}>
          <input
            aria-label="Ask the assistant"
            placeholder="Ask about your records"
            maxLength={500}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button type="submit" aria-label="Send" disabled={!text.trim()}>
            <Icon name="send" />
          </button>
        </form>
        {questions.map((question) => (
          <button
            key={question.text}
            type="button"
            className="home-question"
            onClick={() => ask(question.text)}
          >
            {question.text} <Icon name="arr" />
          </button>
        ))}
      </div>
    </div>
  );
}
