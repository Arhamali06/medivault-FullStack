import type { MedicalRecord } from '../../types/clinic';

export const SUMMARY_PRIVACY =
  'The text goes to the AI service Groq. Names, contact details and ID numbers are removed first as far as they are recognised. The assistant can then answer questions about this record.';

type Summarized = Pick<MedicalRecord, 'summary' | 'findings' | 'status' | 'uploaded'>;

/** The summary of a record, for the patient and for a doctor it is shared with. */
export function AiSummary({ record }: { record: Summarized }) {
  const isByAi = record.uploaded && record.status === 'Processed';
  return (
    <section className={isByAi ? 'ai-summary by-ai' : 'ai-summary'} aria-live="polite">
      {isByAi && <b>Summary</b>}
      <p>{record.summary}</p>
      {record.findings.length > 0 && (
        <>
          <b>Important points</b>
          <ul>
            {record.findings.map((finding) => (
              <li key={finding}>{finding}</li>
            ))}
          </ul>
        </>
      )}
      {isByAi && (
        <small>
          Written by AI, so it can be wrong or miss something. Compare it with the document. It does
          not replace a doctor&apos;s advice.
        </small>
      )}
    </section>
  );
}
