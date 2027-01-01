import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { images } from '../../../assets';
import { ReadingLine } from '../../../components/assistant/ReadingLine';
import { Robot } from '../../../components/assistant/Robot';
import { AssistantAnswer } from '../../../components/common/AssistantAnswer';
import { DoctorPhoto } from '../../../components/doctor/ui/Avatars';
import { Banner, CardHead } from '../../../components/doctor/ui/Bits';
import { Icon } from '../../../components/patient/icons/Icon';
import { Dropdown } from '../../../components/patient/ui/Dropdown';
import { useDoctor } from '../../../context/DoctorStore';
import {
  HEALTH_TIPS,
  SUGGESTED_QUESTIONS,
  type SuggestedQuestion,
} from '../../../data/doctorAssistant';
import type { ChatMessage } from '../../../hooks/useAssistantChat';
import { useMood } from '../../../hooks/useMood';
import { ASSISTANT_PRIVACY } from '../../../services/clinic/assistant';
import { useSession } from '../../../services/clinic/clinicStore';
import { ReportSummarizer } from './ReportSummarizer';

const PREVIEW_QUESTIONS = 6;

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

function Message({ item }: { item: ChatMessage }) {
  const { openModal } = useDoctor();
  const own = item.from === 'user';
  return (
    <div className={own ? 'd-msg own' : 'd-msg'}>
      {own && <DoctorPhoto size={48} />}
      <div className="d-bubble">
        {item.answer ? (
          <AssistantAnswer
            answer={item.answer}
            whose="the shared records"
            openRecord={(id) => openModal({ kind: 'record', id })}
          />
        ) : (
          <p>{item.text}</p>
        )}
        <time>
          {timeOf(item.at)} {own && <Icon name="check" />}
        </time>
      </div>
    </div>
  );
}

export default function AiAssistantPage() {
  const reportLink = useSearchParams()[0].get('reports');
  const { hasAi } = useSession();
  const { chat, chatPatientId, chooseChatPatient, openModal, notify, preferences, ...doctor } =
    useDoctor();
  const [text, setText] = useState('');
  const [allQuestions, setAllQuestions] = useState(false);
  const [tip, setTip] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  // Only patients who share something right now. When the access ends, the chat disappears too.
  const sharing = [
    ...new Set([...doctor.records.map((record) => record.patientId), ...doctor.histories.keys()]),
  ].flatMap((id) => doctor.patientById(id) ?? []);
  const patient = sharing.find(({ id }) => id === chatPatientId);
  const messages = patient ? chat.messages : [];
  const typing = Boolean(patient) && chat.typing;
  const mood = useMood(messages, typing, Boolean(text.trim()));
  const ready = Boolean(patient) && hasAi && preferences.assistantUsesRecords && !typing;

  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [chat.messages, typing]);

  const ask = (question: string) => patient !== undefined && chat.send(question, patient.id);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Keeps the text when nothing was sent (for example while an answer is on its way).
    if (ask(text)) setText('');
  };
  const questionButton = (question: SuggestedQuestion) => (
    <button key={question.text} type="button" disabled={!ready} onClick={() => ask(question.text)}>
      <Icon name={question.icon} />
      <span>{question.text}</span>
    </button>
  );
  const hint = !hasAi
    ? 'The assistant is not set up yet.'
    : !preferences.assistantUsesRecords
      ? 'Turn on "Let the assistant use shared records" in Account Settings to use this.'
      : !sharing.length
        ? 'No patient shares records with you yet.'
        : !patient
          ? 'Choose a patient above to ask about the records they share with you.'
          : `Ask about the shared records of ${patient.name}.`;

  return (
    <>
      <Banner
        heading
        icon={<img className="d-hero-bot" src={images.robotFull} alt="" />}
        title="AI Medical Assistant"
        text="Ask about the records your patients share with you."
      />
      <ReportSummarizer key={reportLink} />
      <section className="d-side-grid wide-side">
        <div className="card d-chat">
          <div className="d-chat-head">
            {messages.length > 0 && <Robot mood={mood} />}
            <div>
              <h2>
                MediVault AI Assistant <Icon name="seal" />
              </h2>
              <small>Answers only from shared records, and shows where each answer is from.</small>
            </div>
            <button
              type="button"
              className="va"
              disabled={!messages.length}
              onClick={() =>
                openModal({
                  kind: 'confirm',
                  title: 'Clear this chat?',
                  message: 'All messages will be removed.',
                  confirmLabel: 'Clear chat',
                  danger: true,
                  onConfirm: () => {
                    chat.clear();
                    notify('Chat cleared.');
                  },
                })
              }
            >
              <Icon name="trash" /> Clear Chat
            </button>
          </div>
          <div className="d-field d-select d-chat-patient">
            <Dropdown
              ariaLabel="Patient to ask about"
              value={patient?.id ?? ''}
              options={[
                { label: 'Choose a patient', value: '' },
                ...sharing.map(({ id, name, pid }) => ({ label: `${name} (${pid})`, value: id })),
              ]}
              onChange={chooseChatPatient}
            />
          </div>

          <div className="d-msgs" ref={list} aria-live="polite">
            {messages.map((item) => (
              <Message key={item.id} item={item} />
            ))}
            {!messages.length && !typing && (
              <div className="d-chat-hint">
                <Robot mood={mood} />
                <p>{hint}</p>
              </div>
            )}
            {typing && (
              <ReadingLine
                text="Reading the shared records"
                reads={messages[messages.length - 1]?.kind !== 'friendly'}
              />
            )}
          </div>

          <form className="d-ask" onSubmit={submit}>
            <input
              aria-label="Ask about this patient's records"
              placeholder="Ask about this patient's records..."
              maxLength={500}
              disabled={!patient || !hasAi}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <button
              type="submit"
              className="d-send"
              aria-label="Send"
              disabled={!ready || !text.trim()}
            >
              <Icon name="send" />
            </button>
          </form>
        </div>

        <div className="col">
          <div className="card d-pad">
            <CardHead icon="bolt" title="Suggested Questions">
              <button
                type="button"
                className="d-link"
                onClick={() => setAllQuestions(!allQuestions)}
              >
                {allQuestions ? 'Show less' : 'View All'} <Icon name="arr" />
              </button>
            </CardHead>
            <div className="d-questions">
              {SUGGESTED_QUESTIONS.slice(0, allQuestions ? undefined : PREVIEW_QUESTIONS).map(
                questionButton,
              )}
            </div>
          </div>
          <div className="card d-pad">
            <CardHead icon="leaf" title="Health Tips">
              <button type="button" className="d-link" onClick={() => openModal({ kind: 'tips' })}>
                View All <Icon name="arr" />
              </button>
            </CardHead>
            <div className="d-tip">
              <Icon name="bulb" />
              <div>
                <b>{HEALTH_TIPS[tip].title}</b>
                <p>{HEALTH_TIPS[tip].text}</p>
              </div>
            </div>
            <div className="dts">
              {HEALTH_TIPS.map((item, index) => (
                <button
                  key={item.title}
                  type="button"
                  aria-label={`Show health tip ${index + 1}: ${item.title}`}
                  aria-pressed={index === tip}
                  onClick={() => setTip(index)}
                />
              ))}
            </div>
          </div>
          <div className="ds d-secure">
            <Icon name="shk" />
            <div>
              <b>The chat is not saved</b>
              <small>{ASSISTANT_PRIVACY} Do not write private details in a question.</small>
            </div>
            <svg
              viewBox="0 0 160 36"
              fill="none"
              stroke="#4fd1b3"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="M0 22h55l6-10 7 20 7-26 6 16h78" />
            </svg>
          </div>
        </div>
      </section>
    </>
  );
}
