import { RetrievalInspector } from "../RetrievalInspector.jsx";
import { ErrorState, LoadingState } from "./TabStates.jsx";

export function SourcesTab({
  messageId,
  retrievals = [],
  loading = false,
  error = null,
  onRetry,
}) {
  if (!messageId) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
        Click View sources on an answer
      </p>
    );
  }
  if (loading) return <LoadingState label="sources" />;
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  if (retrievals.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
        No sources were returned for this answer.
      </p>
    );
  }

  return (
    <section
      className="space-y-3 overflow-y-auto xl:max-h-[calc(100vh-220px)]"
      aria-label="Retrieved sources"
    >
      {retrievals.map((retrieval, index) => (
        <RetrievalInspector
          key={`${retrieval.rank ?? index}-${retrieval.chunk_id || retrieval.summary_id || index}`}
          retrieval={retrieval}
        />
      ))}
    </section>
  );
}
