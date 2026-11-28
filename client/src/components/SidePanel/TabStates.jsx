export function LoadingState({ label }) {
  return (
    <div className="space-y-3" role="status" aria-label={`Loading ${label}`}>
      <div className="h-20 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      <div className="h-20 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      <span className="sr-only">Loading {label}</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div
      className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-100"
      role="alert"
    >
      <p>{error}</p>
      <button
        className="mt-3 rounded-lg border border-current px-3 py-1.5 font-semibold"
        onClick={onRetry}
        type="button"
      >
        Retry
      </button>
    </div>
  );
}

export function PaginationControls({ page, pagination, onPageChange }) {
  const totalPages = pagination?.totalPages || 0;
  return (
    <nav
      className="mt-4 flex items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm dark:border-slate-700"
      aria-label="Pagination"
    >
      <button
        className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium disabled:opacity-40 dark:border-slate-700"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        type="button"
      >
        Previous
      </button>
      <span className="text-slate-600 dark:text-slate-300">
        Page {page} of {totalPages}
      </span>
      <button
        className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium disabled:opacity-40 dark:border-slate-700"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        type="button"
      >
        Next
      </button>
    </nav>
  );
}
