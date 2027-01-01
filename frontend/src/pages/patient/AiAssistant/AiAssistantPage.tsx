import { useMemo, useState, type CSSProperties } from 'react';
import { ChatInput, ChatMessages } from '../../../components/assistant/Chat';
import { RecordShelf } from '../../../components/assistant/RecordShelf';
import { Robot, type Mood } from '../../../components/assistant/Robot';
import { Link } from 'react-router-dom';
import { Icon } from '../../../components/patient/icons/Icon';
import { useApp } from '../../../context/AppStore';
import { useMood } from '../../../hooks/useMood';
import { PATIENT_ROUTES } from '../../../routes/paths';
import { useSession } from '../../../services/clinic/clinicStore';
import { greeting } from '../../../utils/greeting';
import { questionAbout, suggestedQuestions } from '../../../utils/recordQuestions';

const AT_START = 4;
const AFTER_ANSWER = 3;

const STATUS: Record<Mood, string> = {
  idle: 'Ready for your question',
  listening: 'Listening',
  reading: 'Reading your records',
  happy: 'Here you go',
  sorry: 'I could not answer that',
};

export default function AiAssistantPage() {
  const { profile, records, history, messages, typing, sendMessage, clearChat, openModal } =
    useApp();
  const { hasAi } = useSession();
  const [text, setText] = useState('');
  const mood = useMood(messages, typing, Boolean(text.trim()));

  const newest = useMemo(
    () => [...records].sort((a, b) => b.recordDate.localeCompare(a.recordDate)),
    [records],
  );
  const questions = useMemo(
    () => suggestedQuestions(newest.filter(({ status }) => status === 'Processed')),
    [newest],
  );

  const readable = records.filter(({ status }) => status === 'Processed').length;
  const openRecord = (id: string) => openModal({ kind: 'record', id });
  const started = messages.length > 0;
  const hasNothing = !records.length && !history.length;
  const asked = new Set(messages.map((message) => message.text));
  // The shortest ones, so they fit beside each other.
  const next = questions
    .filter((question) => !asked.has(question.text))
    .sort((a, b) => a.text.length - b.text.length)
    .slice(0, AFTER_ANSWER);
  const last = messages[messages.length - 1];
  const used = last?.answer?.parts.flatMap(({ sources }) => sources.map((item) => item.recordId));

  return (
    <>
      <section className="assistant">
        <div className={`card chat${started ? ' is-started' : ''}`}>
          <div className="chat-stage">
            <Robot mood={mood} />
            {started ? (
              <div className="chat-status">
                <b>MediVault Assistant</b>
                <small key={mood}>{STATUS[mood]}</small>
              </div>
            ) : (
              <div className="chat-hello">
                <h2>
                  {greeting()}, {profile.displayName || profile.fullName}
                </h2>
                <p>
                  {!hasAi
                    ? 'The assistant is not set up yet.'
                    : hasNothing
                      ? 'Add your first record, and I can answer questions about it.'
                      : 'I read your medical records and show you where each answer comes from.'}
                </p>
              </div>
            )}
            {started && (
              <button type="button" className="chat-new" aria-label="New chat" onClick={clearChat}>
                <Icon name="plus" />
                <span>New chat</span>
              </button>
            )}
          </div>

          {started ? (
            <ChatMessages
              messages={messages}
              typing={typing}
              whose="your records"
              openRecord={openRecord}
            />
          ) : (
            <ul className="chat-start">
              {(hasNothing ? [] : questions.slice(0, AT_START)).map((question, index) => (
                <li key={question.text} style={{ '--n': index } as CSSProperties}>
                  <button
                    type="button"
                    disabled={!hasAi}
                    onClick={() => sendMessage(question.text)}
                  >
                    <Icon name={question.icon} />
                    <span>{question.text}</span>
                    <Icon name="arr" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="chat-foot">
            {started && !typing && next.length > 0 && (
              <div className="chat-next" aria-label="More questions" role="group">
                {next.map((question) => (
                  <button
                    key={question.text}
                    type="button"
                    disabled={!hasAi}
                    onClick={() => sendMessage(question.text)}
                  >
                    {question.text}
                  </button>
                ))}
              </div>
            )}
            <ChatInput
              value={text}
              placeholder="Ask about your records"
              disabled={!hasAi}
              typing={typing}
              onChange={setText}
              onSend={sendMessage}
            />
          </div>
        </div>
        <RecordShelf
          records={newest}
          reading={typing && last?.kind !== 'friendly'}
          used={used ?? []}
          canAsk={hasAi && !typing}
          intro={
            records.length
              ? `${readable} of your ${records.length} ${records.length === 1 ? 'record' : 'records'}. Press one to ask about it.`
              : 'Your records appear here after you upload them.'
          }
          historyCount={history.length}
          onAskHistory={() => sendMessage('Summarize my medical history')}
          onAsk={(record) => sendMessage(questionAbout(record))}
          onOpen={(record) => openRecord(record.id)}
        >
          {!records.length && (
            <Link className="shelf-add" to={PATIENT_ROUTES.records}>
              <Icon name="plus" /> Add a record
            </Link>
          )}
        </RecordShelf>
      </section>
      <p className="medical-disclaimer">
        Informational only. The assistant is an AI and can be wrong or miss something. It is not a
        substitute for advice from a qualified healthcare professional. In an emergency, call 1122.
      </p>
    </>
  );
}
