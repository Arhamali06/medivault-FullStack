interface Props {
  /** Shown while records are read. */
  text: string;
  /** False for small talk. */
  reads: boolean;
}

/** Shown while an answer is on its way: a heartbeat that runs along. */
export function ReadingLine({ text, reads }: Props) {
  return (
    <div className="reading" role="status">
      <svg viewBox="0 0 120 32" aria-hidden="true" focusable="false">
        <path d="M0 17 h34 l6 -6 6 6 h8 l6 -15 9 28 7 -19 5 6 h39" />
        <path d="M0 17 h34 l6 -6 6 6 h8 l6 -15 9 28 7 -19 5 6 h39" pathLength="100" />
      </svg>
      <span>{reads ? text : 'One moment'}</span>
    </div>
  );
}
