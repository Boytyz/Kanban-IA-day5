type ErrorScreenProps = {
  title?: string;
  message: string;
  actionLabel?: string;
  onRetry: () => void;
};

export const ErrorScreen = ({
  title = "Something went wrong",
  message,
  actionLabel = "Try again",
  onRetry,
}: ErrorScreenProps) => (
  <main
    role="alert"
    className="flex min-h-[80vh] items-center justify-center px-6"
  >
    <div className="w-full max-w-sm space-y-5 rounded-[32px] border border-[var(--stroke)] bg-white p-8 text-center shadow-[var(--shadow)]">
      <div className="mx-auto h-2 w-10 rounded-full bg-[var(--accent-yellow)]" />
      <h1 className="font-display text-2xl font-semibold text-[var(--navy-dark)]">
        {title}
      </h1>
      <p className="text-sm text-[var(--gray-text)]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="w-full rounded-full bg-[var(--secondary-purple)] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110"
      >
        {actionLabel}
      </button>
    </div>
  </main>
);
