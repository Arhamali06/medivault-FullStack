import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Robot, type Mood, type RobotMood } from '../components/assistant/Robot';
import Icon from '../components/auth/ui/Icon';
import Logo from '../components/auth/ui/Logo';
import { useTheme } from '../hooks/useTheme';
import { AUTH_ROUTES } from '../routes/paths';
import { cx } from '../utils/classNames';

interface AuthLayoutProps {
  /** The card the robot stands behind (components/auth/stage). */
  scene: ReactNode;
  /** What the robot says while no field is open. */
  say: string;
  /** What it says about a field, by the field's name. */
  hints?: Record<string, string>;
  mood?: Mood;
  /** Shows a "Back to sign in" link above the form. */
  showBack?: boolean;
  /** More room for the registration forms. */
  wide?: boolean;
  children: ReactNode;
}

interface OpenField { name: string; secret: 'hidden' | 'visible' | null }

/** The field somebody is typing in, as far as the robot has to know it. */
function readOpenField(panel: HTMLElement | null): OpenField | null {
  const element = document.activeElement;
  if (!panel?.contains(element)) return null;
  if (!(element instanceof HTMLInputElement || element instanceof HTMLSelectElement)) return null;
  if (element.type === 'checkbox') return null;
  const secret = /password/i.test(element.name) ? (element.type === 'password' ? 'hidden' : 'visible') : null;
  return { name: element.name || element.id, secret };
}

const SECRET_TEXT = { hidden: 'I am not looking, I promise!', visible: 'Oh! Now I can see it.' } as const;

/** All screens before the dashboard: a stage with the robot and a card, and the form beside it. */
export default function AuthLayout({ scene, say, hints = {}, mood = 'idle', showBack, wide, children }: AuthLayoutProps) {
  const [theme, setTheme] = useTheme();
  const [open, setOpen] = useState<OpenField | null>(null);
  const panel = useRef<HTMLElement>(null);
  const stage = useRef<HTMLElement>(null);
  const other = theme === 'dark' ? 'light' : 'dark';

  // One frame later the next field has the focus, and a password is shown or hidden.
  const look = () => requestAnimationFrame(() => setOpen(readOpenField(panel.current)));

  const tilt = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    stage.current?.style.setProperty('--tilt-x', (event.clientX / window.innerWidth - 0.5).toFixed(3));
    stage.current?.style.setProperty('--tilt-y', (event.clientY / window.innerHeight - 0.5).toFixed(3));
  };

  // A result (an error, a success) matters more than the open field. Typing clears an error.
  const field = mood === 'idle' ? open : null;
  const robotMood: RobotMood = field?.secret ? (field.secret === 'hidden' ? 'hiding' : 'peeking') : field ? 'listening' : mood;
  const words = field?.secret ? SECRET_TEXT[field.secret] : (field && hints[field.name]) || say;

  return (
    <main className="auth" onPointerMove={tilt}>
      <section className="auth__panel" ref={panel} onFocus={look} onBlur={look} onClick={look}>
        <div className="auth__bar">
          {showBack ? <Link to={AUTH_ROUTES.login} className="auth__back"><Icon name="arrowLeft" size={18} /> Back to sign in</Link> : <span />}
          <button type="button" className="auth__theme" onClick={() => setTheme(other)} aria-label={`Switch to ${other} theme`} title={`Switch to ${other} theme`}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={20} />
          </button>
        </div>
        <div className={cx('mv-card', wide && 'mv-card--wide')}>{children}</div>
      </section>

      <section className="auth__stage" ref={stage} aria-label="MediVault">
        <span className="stage-glow" aria-hidden="true" />
        <Logo />
        <div className="stage-scene">
          <p className="stage-say" key={words} aria-hidden="true">{words}</p>
          <Robot mood={robotMood} className="stage-robot" />
          <div className="stage-card" aria-hidden="true">{scene}</div>
        </div>
        <svg className="stage-beat" viewBox="0 0 800 90" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 50h170l12-14 12 14h14l12-44 18 76 14-40 8 8h170l12-14 12 14h14l12-44 18 76 14-40 8 8h290" />
          <path d="M0 50h170l12-14 12 14h14l12-44 18 76 14-40 8 8h170l12-14 12 14h14l12-44 18 76 14-40 8 8h290" pathLength="100" />
        </svg>
      </section>
    </main>
  );
}
