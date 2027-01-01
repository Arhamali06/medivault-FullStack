interface SwitchRowProps {
  label: string;
  text: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}

/** A setting that is on or off, with a line that says what it does. */
export function SwitchRow({ label, text, checked, onChange }: SwitchRowProps) {
  return (
    <label className="switch">
      <span>
        <b>{label}</b>
        <small>{text}</small>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}
