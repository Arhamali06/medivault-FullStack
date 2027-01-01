import { useMemo, useState, type CSSProperties } from 'react';
import { ChatInput, ChatMessages } from '../../../components/assistant/Chat';
import { RecordShelf } from '../../../components/assistant/RecordShelf';
import { Robot, type Mood } from '../../../components/assistant/Robot';
import { PatientAvatar } from '../../../components/doctor/ui/Avatars';
import { Icon } from '../../../components/patient/icons/Icon';
import { useDoctor } from '../../../context/DoctorStore';
import { SUGGESTED_QUESTIONS } from '../../../data/doctorAssistant';
import { useMood } from '../../../hooks/useMood';
import { useSession } from '../../../services/clinic/clinicStore';
import type { MedicalRecord } from '../../../types/clinic';
import { showDay } from '../../../utils/dates';

const AT_START = 4;
const AFTER_ANSWER = 3;

const STATUS: Record<Mood, string> = {
  idle: 'Ready for your question',
  listening: 'Listening',
  reading: 'Reading the shared records',
  happy: 'Here you go',
  sorry: 'I could not answer that',
};

/** Same words as the patient's own questions, without "my". */
const questionAbout = ({ title, recordDate }: MedicalRecord) =>
  `What does the ${title}${recordDate && ` from ${showDay(recordDate)}`} show?`;

/** A chat about the shared records of one patient at a time. */
export function AskAboutPatient() {
  const { hasAi } = useSession();
  const {
    chat,
    chatPatientId,
    chooseChatPatient,
    records,
    histories,
    patientById,
    openModal,
    preferences,
  } = useDoctor();
  const [text, setText] = useState('');

  // Only patients who share something right now. When the access ends, the chat disappears too.
  const sharing = [
    ...new Set([...records.map((record) => record.patientId), ...histories.keys()]),
  ].flatMap((id) => patientById(id) ?? []);
  const patient = sharing.find(({ id }) => id === chatPatientId);
  const messages = patient ? chat.messages : [];
  const typing = Boolean(patient) && chat.typing;
  const mood = useMood(messages, typing, Boolean(text.trim()));
  const ready = Boolean(patient) && hasAi && preferences.assistantUsesRecords;
  const started = messages.length > 0;

  const own = useMemo(
    () =>
      records
        .filter((record) => record.patientId === chatPatientId)
        .sort((a, b) => b.recordDate.localeCompare(a.recordDate)),
    [records, chatPatientId],
  );
  const readable = own.filter(({ status }) => status === 'Processed').length;

  const ask = (question: string) => patient && chat.send(question, patient.id);
  const openRecord = (id: string) => openModal({ kind: 'record', id });
  const asked = new Set(messages.map((message) => message.text));
  const next = SUGGESTED_QUESTIONS.filter((question) => !asked.has(question.text)).slice(
    0,
    AFTER_ANSWER,
  );
  const last = messages[messages.length - 1];
  const used = last?.answer?.parts.flatMap(({ sources }) => sources.map((item) => item.recordId));

  const problem = !hasAi
    ? 'The assistant is not set up yet.'
    : !preferences.assistantUsesRecords
      ? 'Turn on “Assistant may read shared records” in Settings to use this.'
      : !sharing.length
        ? 'No patient shares records with you yet.'
        : '';

  return (
    <>
      <section className={patient ? 'assistant' : 'assistant is-alone'}>
        <div className={`card chat${started ? ' is-started' : ''}`}>
          <div className="chat-stage">
            <Robot mood={mood} />
            {started && patient ? (
              <>
                <div className="chat-status">
                  <b>{patient.name}</b>
                  <small key={mood}>{STATUS[mood]}</small>
                </div>
                <div className="chat-tools">
                  <button
                    type="button"
                    className="chat-new"
                    aria-label="New chat"
                    onClick={chat.clear}
                  >
                    <Icon name="plus" />
                    <span>New chat</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="chat-hello">
                <h2>{patient ? `What about ${patient.name}?` : 'Who do you want to ask about?'}</h2>
                <p>
                  {problem ||
                    (patient
                      ? 'I read what this patient shares with you and show where each answer comes from.'
                      : 'Choose a patient who shares records with you.')}
                </p>
              </div>
            )}
          </div>

          {started ? (
            <ChatMessages
              messages={messages}
              typing={typing}
              whose="the shared records"
              openRecord={openRecord}
            />
          ) : patient ? (
            <ul className="chat-start" key={patient.id}>
              {SUGGESTED_QUESTIONS.slice(0, AT_START).map((question, index) => (
                <li key={question.text} style={{ '--n': index } as CSSProperties}>
                  <button type="button" disabled={!ready} onClick={() => ask(question.text)}>
                    <Icon name={question.icon} />
                    <span>{question.text}</span>
                    <Icon name="arr" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="chat-start chat-people">
              {(problem ? [] : sharing).map((person, index) => (
                <li key={person.id} style={{ '--n': Math.min(index, 8) } as CSSProperties}>
                  <button type="button" onClick={() => chooseChatPatient(person.id)}>
                    <PatientAvatar patient={person} size={44} />
                    <span>
                      <b>{person.name}</b>
                      <small>{person.pid}</small>
                    </span>
                    <Icon name="arr" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {patient && (
            <div className="chat-foot">
              {started && !typing && next.length > 0 && (
                <div className="chat-next" aria-label="More questions" role="group">
                  {next.map((question) => (
                    <button
                      key={question.text}
                      type="button"
                      disabled={!ready}
                      onClick={() => ask(question.text)}
                    >
                      {question.text}
                    </button>
                  ))}
                </div>
              )}
              <ChatInput
                value={text}
                placeholder="Ask about this patient's records"
                disabled={!ready}
                typing={typing}
                onChange={setText}
                onSend={ask}
              />
            </div>
          )}
        </div>
        {patient && (
          <RecordShelf
            key={patient.id}
            records={own}
            reading={typing && last?.kind !== 'friendly'}
            used={used ?? []}
            canAsk={ready && !typing}
            intro={
              own.length
                ? `${readable} of ${own.length} shared ${own.length === 1 ? 'record' : 'records'}. Press one to ask about it.`
                : 'This patient shares only the medical history.'
            }
            historyCount={histories.get(patient.id)?.length ?? 0}
            onAskHistory={() => ask('Summarize the medical history of this patient')}
            onAsk={(record) => ask(questionAbout(record))}
            onOpen={(record) => openRecord(record.id)}
          >
            <button type="button" className="shelf-add" onClick={() => chooseChatPatient('')}>
              <Icon name="users" /> Ask about another patient
            </button>
          </RecordShelf>
        )}
      </section>
      <p className="medical-disclaimer">
        For information only. The assistant is an AI and can be wrong or miss something. Check the
        record itself, and do not write private details in a question.
      </p>
    </>
  );
}
