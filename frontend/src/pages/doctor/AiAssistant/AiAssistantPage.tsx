import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Chips } from '../../../components/patient/ui/Chips';
import { AskAboutPatient } from './AskAboutPatient';
import { ReportSummarizer } from './ReportSummarizer';
import './assistant.css';

type View = 'ask' | 'summarize';

export default function AiAssistantPage() {
  const reports = useSearchParams()[0].get('reports');
  const [view, setView] = useState<View>(reports ? 'summarize' : 'ask');
  // A link to other reports opens them, also while this page is already open.
  const [link, setLink] = useState(reports);
  if (link !== reports) {
    setLink(reports);
    if (reports) setView('summarize');
  }

  return (
    <>
      <div className="page-head">
        <Chips<View>
          label="What the assistant does"
          value={view}
          options={[
            { value: 'ask', label: 'Ask about a patient' },
            { value: 'summarize', label: 'Summarize reports' },
          ]}
          onChange={setView}
        />
      </div>
      {view === 'ask' ? <AskAboutPatient /> : <ReportSummarizer key={reports} />}
    </>
  );
}
