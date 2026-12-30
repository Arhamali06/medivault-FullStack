import type { AssistantAnswer as Answer } from '../../services/clinic/assistant';
import { showDay } from '../../utils/dates';
import { Icon } from '../patient/icons/Icon';

interface Props {
  answer: Answer;
  /** Whose records they are, such as "your records". */
  whose: string;
  openRecord: (id: string) => void;
}

/** Parts from the same records stand together, so the records are named once. */
function grouped(parts: Answer['parts']) {
  const groups: { key: string; texts: string[]; sources: Answer['parts'][number]['sources'] }[] =
    [];
  parts.forEach(({ text, sources }) => {
    const key = sources.map(({ recordId }) => recordId || 'history').join(' ');
    const last = groups[groups.length - 1];
    if (last?.key === key) last.texts.push(text);
    else groups.push({ key, texts: [text], sources });
  });
  return groups;
}

/** An answer of the assistant, with the records each part comes from. */
export function AssistantAnswer({ answer: { parts, read, unread }, whose, openRecord }: Props) {
  return (
    <div className="ai-answer">
      {!parts.length && (
        <p>
          {read
            ? `I did not find an answer in ${whose}. I can only answer questions about what is written there.`
            : `There is nothing I can read in ${whose} yet. I can only read records with the label "Processed".`}
        </p>
      )}
      {grouped(parts).map((part) => (
        <div key={part.texts[0]}>
          {part.texts.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {part.sources.length ? (
            <div className="ai-sources">
              {part.sources.map((source) =>
                source.recordId ? (
                  <button
                    key={source.recordId}
                    type="button"
                    onClick={() => openRecord(source.recordId)}
                  >
                    <Icon name="file" />
                    {source.title}
                    {source.date && `, ${showDay(source.date)}`}
                  </button>
                ) : (
                  <span key="history">{source.title}</span>
                ),
              )}
            </div>
          ) : (
            <small>General information, not from {whose}.</small>
          )}
        </div>
      ))}
      {unread > 0 && (
        <small>
          {unread === 1 ? '1 record has' : `${unread} records have`} no AI summary, so I could not
          read {unread === 1 ? 'it' : 'them'}.
        </small>
      )}
      {parts.length > 0 && (
        <small>Written by AI, so it can be wrong. Check the record before you rely on it.</small>
      )}
    </div>
  );
}
