import { useEffect, useRef, useState } from 'react';

export type Mood = 'idle' | 'listening' | 'reading' | 'happy' | 'sorry';
/** On the sign-in screens it also hides its face behind the clipboard while a password is typed. */
export type RobotMood = Mood | 'hiding' | 'peeking';

/** The assistant itself: it looks at the pointer, reads while it searches, and waves when pressed. */
export function Robot({ mood, className = '' }: { mood: RobotMood; className?: string }) {
  const root = useRef<HTMLButtonElement>(null);
  const [waves, setWaves] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const look = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = root.current?.getBoundingClientRect();
        if (!box) return;
        const x = event.clientX - box.left - box.width / 2;
        const y = event.clientY - box.top - box.height / 3;
        const far = Math.max(Math.hypot(x, y), 120);
        root.current?.style.setProperty('--look-x', `${((x / far) * 7).toFixed(1)}px`);
        root.current?.style.setProperty('--look-y', `${((y / far) * 5).toFixed(1)}px`);
      });
    };
    window.addEventListener('pointermove', look, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', look);
    };
  }, []);

  return (
    <button
      ref={root}
      type="button"
      className={`robot is-${mood} ${className}`}
      aria-label="Wave to the assistant"
      onClick={() => setWaves((count) => count + 1)}
    >
      <svg viewBox="0 0 200 210" aria-hidden="true" focusable="false">
        <ellipse className="robot-shadow" cx="100" cy="203" rx="46" ry="5" />
        <g className="robot-all">
          {/* A new key starts the wave again. */}
          <g className="robot-arm" key={waves}>
            <path d="M60 153 Q30 158 21 180" stroke="#b9d3cc" strokeWidth="19" />
            <path d="M60 153 Q30 158 21 180" stroke="#f4faf8" strokeWidth="15" />
            <circle cx="18" cy="186" r="12" fill="#1f9e86" stroke="none" />
          </g>
          <path
            d="M58 138 h84 q8 0 8 9 v14 q0 36 -36 36 h-28 q-36 0 -36 -36 v-14 q0 -9 8 -9z"
            fill="#f4faf8"
            stroke="#c4dad4"
            strokeWidth="2"
          />
          <path
            className="robot-heart"
            d="M84 176 c-16 -11 -11 -23 -3 -23 q3 0 5 4 q2 -4 5 -4 c8 0 13 12 -7 23z"
            fill="#1f9e86"
          />
          <g className="robot-head">
            <path d="M100 40 V20" stroke="#9fc4bb" strokeWidth="5" strokeLinecap="round" />
            <circle className="robot-ring" cx="100" cy="14" r="9" />
            <circle className="robot-light" cx="100" cy="14" r="9" />
            <rect x="19" y="74" width="19" height="40" rx="9" fill="#1f9e86" />
            <rect x="162" y="74" width="19" height="40" rx="9" fill="#1f9e86" />
            <rect
              x="31"
              y="37"
              width="138"
              height="110"
              rx="45"
              fill="#fdfffe"
              stroke="#c4dad4"
              strokeWidth="2"
            />
            <rect x="45" y="54" width="110" height="76" rx="32" fill="#0d2b27" />
            <path d="M62 66 q12 -8 34 -7" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="5" />
            <g className="robot-face">
              <g className="robot-eyes">
                <rect x="68" y="76" width="15" height="24" rx="7.5" />
                <rect x="117" y="76" width="15" height="24" rx="7.5" />
              </g>
              <g className="robot-smile">
                <path d="M66 92 q10 -15 20 0" />
                <path d="M114 92 q10 -15 20 0" />
              </g>
              <path className="robot-mouth" d="M91 109 q9 8 18 0" />
              <path className="robot-flat" d="M92 112 h16" />
            </g>
          </g>
          <g className="robot-board">
            <path d="M152 148 q14 4 12 20" stroke="#dcebe7" strokeWidth="17" />
            <rect x="112" y="146" width="52" height="58" rx="7" fill="#0f5a4b" />
            <rect x="118" y="154" width="40" height="44" rx="3" fill="#f4faf8" />
            <rect x="128" y="141" width="20" height="10" rx="4" fill="#58bda3" />
            <g className="robot-lines">
              <path d="M124 164 h28" />
              <path d="M124 174 h22" />
              <path d="M124 184 h26" />
            </g>
            <circle cx="163" cy="178" r="10" fill="#1f9e86" />
          </g>
        </g>
      </svg>
    </button>
  );
}
