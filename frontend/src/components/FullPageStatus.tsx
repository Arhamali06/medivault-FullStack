/** Fills the page while something is loading, or when it could not be loaded. */
export function FullPageStatus({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <main className="crash" role={onRetry ? 'alert' : 'status'}>
      <p>{text}</p>
      {onRetry && (
        <div>
          <button type="button" className="mv-btn" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}
    </main>
  );
}
