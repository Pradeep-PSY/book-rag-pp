function pageRange(source) {
  if (source.page_start == null) return 'Page range unavailable';
  return source.page_start === source.page_end
    ? `Page ${source.page_start}`
    : `Pages ${source.page_start}–${source.page_end}`;
}

export function RetrievalInspector({ retrieval }) {
  const content = retrieval.chunk_content || retrieval.content || retrieval.summary || '';
  const score = Number(retrieval.similarity_score);

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Rank {retrieval.rank}
        </h3>
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {Number.isFinite(score) ? score.toFixed(3) : 'Score unavailable'}
        </span>
      </div>
      <p className="mt-1 text-xs font-medium text-accent-700 dark:text-accent-100">
        {pageRange(retrieval)}
      </p>
      {retrieval.summary_title && (
        <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
          {retrieval.summary_title}
        </p>
      )}
      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-slate-300">
        {content || 'No source text was returned.'}
      </p>
    </article>
  );
}
