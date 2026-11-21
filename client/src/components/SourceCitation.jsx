export function SourceCitation({ page, onClick }) {
  return (
    <button
      className="rounded-full border border-accent-200 bg-accent-50 px-3 py-1 text-xs font-semibold text-accent-700 hover:bg-accent-100 dark:border-accent-700 dark:bg-slate-800 dark:text-accent-100 dark:hover:bg-slate-700"
      onClick={() => onClick(page)}
      type="button"
    >
      Page {page}
    </button>
  );
}
