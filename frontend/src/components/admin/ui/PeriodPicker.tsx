import { useMemo, useState } from 'react';
import { lastMonths, type DateRange } from '../../../utils/analytics';
import { todayKey } from '../../../utils/dates';
import { Chips } from '../../patient/ui/Chips';
import { DateField } from './Bits';

type Period = '6' | '12' | 'custom';
const PERIODS: { value: Period; label: string }[] = [
  { value: '6', label: '6 months' },
  { value: '12', label: '12 months' },
  { value: 'custom', label: 'Other dates' },
];

/** The chosen period and the dates it stands for. */
export function usePeriod() {
  const [period, setPeriod] = useState<Period>('6');
  const [custom, setCustom] = useState<DateRange>(() => lastMonths(3));
  const range = useMemo(
    () => (period === 'custom' ? custom : lastMonths(Number(period))),
    [period, custom],
  );
  return { period, setPeriod, custom, setCustom, range };
}

export function PeriodPicker({ value }: { value: ReturnType<typeof usePeriod> }) {
  const { period, setPeriod, custom, setCustom } = value;
  return (
    <div className="period">
      <Chips label="Period" value={period} options={PERIODS} onChange={setPeriod} />
      {period === 'custom' && (
        <>
          <DateField
            label="From"
            value={custom.from}
            max={custom.to || todayKey()}
            onChange={(from) => setCustom({ ...custom, from })}
          />
          <DateField
            label="To"
            value={custom.to}
            min={custom.from}
            max={todayKey()}
            onChange={(to) => setCustom({ ...custom, to })}
          />
        </>
      )}
    </div>
  );
}
