export interface Chip<Value extends string> {
  value: Value;
  /** Text to show when it differs from the value. */
  label?: string;
  count?: number;
  /** Something here waits for the patient. */
  waiting?: boolean;
}

interface ChipsProps<Value extends string> {
  label: string;
  value: Value;
  options: Chip<Value>[];
  onChange: (value: Value) => void;
}

/** A row of choices of which one is switched on, such as the types of records. */
export function Chips<Value extends string>({
  label,
  value,
  options,
  onChange,
}: ChipsProps<Value>) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={option.waiting ? 'is-waiting' : undefined}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label ?? option.value} {option.count !== undefined && <span>{option.count}</span>}
        </button>
      ))}
    </div>
  );
}
