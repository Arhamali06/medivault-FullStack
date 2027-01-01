import { Icon } from '../patient/icons/Icon';

interface ThemePickerProps {
  theme: 'light' | 'dark';
  onChange: (theme: 'light' | 'dark') => void;
}

/** Light or dark, each with a small picture of the dashboard. */
export function ThemePicker({ theme, onChange }: ThemePickerProps) {
  return (
    <div className="themes">
      {(['light', 'dark'] as const).map((name) => (
        <button
          key={name}
          type="button"
          className={`theme-${name}`}
          aria-pressed={theme === name}
          onClick={() => onChange(name)}
        >
          <span aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <b>
            <Icon name={name === 'light' ? 'sun' : 'moon'} />
            {name === 'light' ? 'Light' : 'Dark'}
          </b>
        </button>
      ))}
    </div>
  );
}
