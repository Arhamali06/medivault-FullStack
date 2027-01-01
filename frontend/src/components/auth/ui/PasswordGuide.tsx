import { getPasswordStrength } from '../../../utils/passwordStrength';
import { cx } from '../../../utils/classNames';
import Icon from './Icon';

const RULES = [
  { text: '8 characters', test: (value: string) => value.length >= 8 },
  { text: 'a letter', test: (value: string) => /[A-Za-z]/.test(value) },
  { text: 'a number', test: (value: string) => /\d/.test(value) },
] as const;

/** What a password needs, ticked off while it is typed, and how strong it is. */
export default function PasswordGuide({ password }: { password: string }) {
  const { score, label } = getPasswordStrength(password);
  return (
    <div className="guide" data-score={score}>
      <div className="guide__bar" aria-hidden="true">{[1, 2, 3, 4].map((n) => <span key={n} className={n <= score ? 'is-on' : undefined} />)}</div>
      <ul>
        {RULES.map((rule) => (
          <li key={rule.text} className={cx(rule.test(password) && 'is-met')}><Icon name="check" size={13} /> {rule.text}</li>
        ))}
        <li className="guide__label" aria-live="polite">{label && <>Strength: <strong>{label}</strong></>}</li>
      </ul>
    </div>
  );
}
