import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ReadingLine } from '../../../components/assistant/ReadingLine';
import { Robot } from '../../../components/assistant/Robot';
import { Icon } from '../../../components/patient/icons/Icon';
import { Dropdown } from '../../../components/patient/ui/Dropdown';
import { useDoctor } from '../../../context/DoctorStore';
import { useAuth } from '../../../hooks/useAuth';
import {
  AI_DISCLAIMER,
  rejectedRecords,
  summarizeReports,
  type ReportSummary,
} from '../../../services/clinic/summarizer';
import { recordIcon } from '../../../utils/recordQuestions';
import { formatDay } from '../../../utils/schedule';

const WORKING_MS = 1100;

/**
 * Summarizes several reports of one patient. The list holds only records that are shared with this
 * doctor, and the service checks every selected id again right before it reads anything.
 */
export function ReportSummarizer() {
  const doctorId = useAuth().user?.profileId ?? '';
  const { records, patientById, preferences } = useDoctor();
  const [params] = useSearchParams();
  // Links such as ?reports=<id>,<id> preselect reports; ids that are not shared are dropped here.
  const [linked] = useState(() => {
    const ids = (params.get('reports') ?? '').split(',').filter(Boolean);
    const rejected = rejectedRecords(doctorId, ids);
    return { allowed: ids.filter((id) => !rejected.includes(id)), rejected: rejected.length };
  });
  const [patientId, setPatientId] = useState(
    () => records.find((record) => record.id === linked.allowed[0])?.patientId ?? '',
  );
  const [selected, setSelected] = useState<string[]>(linked.allowed);
  const [error, setError] = useState(
    linked.rejected ? 'A report in this link is not shared with you, so it was left out.' : '',
  );
  const [working, setWorking] = useState(false);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const owners = [...new Set(records.map((record) => record.patientId))].flatMap(
    (id) => patientById(id) ?? [],
  );
  const reports = records
    .filter((record) => record.patientId === patientId)
    .sort((a, b) => b.recordDate.localeCompare(a.recordDate));
  // A finished summary disappears together with the permission for any report in it.
  const shown =
    summary?.recordIds.every((id) => records.some((record) => record.id === id)) && summary;

  const reset = (ids: string[]) => {
    window.clearTimeout(timer.current);
    setWorking(false);
    setSelected(ids);
    setSummary(null);
    setError('');
  };
  const summarize = () => {
    setSummary(null);
    setError('');
    setWorking(true);
    timer.current = window.setTimeout(() => {
      const result = summarizeReports(
        doctorId,
        selected,
        (id) => patientById(id)?.name ?? 'Patient',
      );
      setWorking(false);
      if (result.summary) {
        setSummary(result.summary);
        return;
      }
      setError(result.error);
      setSelected((ids) => ids.filter((id) => !result.rejected.includes(id)));
    }, WORKING_MS);
  };

  if (!owners.length) {
    return <p className="page-empty">No patient has shared a report with you yet.</p>;
  }
  return (
    <>
      <div className="summing">
        <section className="card panel" aria-label="Reports to summarize">
          <h2>Choose the reports</h2>
          <div className="tool">
            <Icon name="user" />
            <Dropdown
              ariaLabel="Patient whose reports to summarize"
              value={patientId}
              options={[
                { label: 'Choose a patient', value: '' },
                ...owners.map((patient) => ({
                  label: `${patient.name} (${patient.pid})`,
                  value: patient.id,
                })),
              ]}
              onChange={(id) => {
                setPatientId(id);
                reset([]);
              }}
            />
          </div>
          {reports.length > 0 && (
            <fieldset className="report-list" aria-label="Shared reports">
              {reports.map((record) => (
                <label key={record.id} data-kind={record.category}>
                  <span className="kind-icon">
                    <Icon name={recordIcon(record.category)} />
                  </span>
                  <span>
                    <b>{record.title}</b>
                    <small>{formatDay(record.recordDate)}</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={selected.includes(record.id)}
                    onChange={(event) =>
                      reset(
                        event.target.checked
                          ? [...selected, record.id]
                          : selected.filter((id) => id !== record.id),
                      )
                    }
                  />
                </label>
              ))}
            </fieldset>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {!preferences.assistantUsesRecords && (
            <p className="booking-hint">
              Turn on “Assistant may read shared records” in Settings to use this.
            </p>
          )}
          <button
            type="button"
            className="page-btn is-main"
            disabled={!selected.length || working || !preferences.assistantUsesRecords}
            onClick={summarize}
          >
            {working
              ? 'Putting them together...'
              : selected.length
                ? `Summarize ${selected.length} ${selected.length === 1 ? 'report' : 'reports'}`
                : 'Summarize'}
          </button>
        </section>

        <div aria-live="polite">
          {shown ? (
            <article className="paper">
              <h2>Summary for {shown.patientName}</h2>
              <p>Written by AI when the reports were uploaded, newest first.</p>
              {shown.sections.map((section) => (
                <section key={section.recordId}>
                  <h3>{section.title}</h3>
                  <small>{section.meta}</small>
                  <p>{section.text}</p>
                  {section.points.length > 0 && (
                    <ul>
                      {section.points.map((point) => (
                        <li key={point}>{point}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </article>
          ) : (
            <div className="paper-wait">
              <div>
                <Robot mood={working ? 'reading' : 'idle'} />
                {working ? (
                  <ReadingLine text="Reading the reports" reads />
                ) : (
                  'The summary of the reports you choose appears here.'
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      <p className="medical-disclaimer">{AI_DISCLAIMER}</p>
    </>
  );
}
