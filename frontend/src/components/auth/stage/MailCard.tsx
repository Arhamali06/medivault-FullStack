import Icon from '../ui/Icon';

interface MailCardProps {
  /** The code as far as it is typed. Without it the letter holds a link. */
  code?: string;
  state?: 'waiting' | 'sent' | 'done';
}

/** An envelope with its letter: the code that is typed, or the link for a new password. */
export default function MailCard({ code, state = 'waiting' }: MailCardProps) {
  return (
    <div className={`post is-${state}`}>
      <div className="post-back" />
      <div className="post-letter">
        {state === 'done' ? (
          <span className="post-done"><Icon name="check" size={44} /></span>
        ) : code === undefined ? (
          <><span className="post-key"><Icon name="lock" size={26} /></span><i /><i /></>
        ) : (
          <><small>Your code</small><b>{Array.from({ length: 6 }, (_, i) => <span key={i} className={code[i] ? 'is-on' : undefined}>{code[i] ?? '•'}</span>)}</b><i /></>
        )}
      </div>
      <svg className="post-front" viewBox="0 0 320 200" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 22 L142 118 q18 12 36 0 L320 22 V176 a24 24 0 0 1 -24 24 H24 a24 24 0 0 1 -24 -24z" />
        <path className="post-fold" d="M8 192 L128 108 M312 192 L192 108" />
      </svg>
    </div>
  );
}
