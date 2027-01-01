import type { ReactNode } from 'react';

/** Title of the form. The line below may change, and then comes in again. */
export default function CardHeader({ title, subtitle }: { title: string; subtitle: ReactNode }) {
  return (
    <header className="mv-card__head">
      <h1 className="mv-card__title">{title}</h1>
      <p className="mv-card__subtitle" key={typeof subtitle === 'string' ? subtitle : undefined}>{subtitle}</p>
    </header>
  );
}
