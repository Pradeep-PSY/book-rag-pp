import { getChunks } from "../../services/api.js";
import { usePagedData } from "../../hooks/usePagedData.js";
import { ErrorState, LoadingState, PaginationControls } from "./TabStates.jsx";

export function ChunksTab({ bookId }) {
  const { items, page, setPage, pagination, loading, error, retry } =
    usePagedData(bookId, getChunks, "chunks");

  if (loading) return <LoadingState label="chunks" />;
  if (error) return <ErrorState error={error} onRetry={retry} />;
  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
        No chunks available yet.
      </p>
    );
  }

  return (
    <section aria-label="Book chunks">
      <div className="space-y-3 overflow-y-auto max-h-[calc(100vh-300px)]">
        {items.map((chunk, index) => (
          <article
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
            key={chunk.id}
          >
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              Chunk{" "}
              {Number.isInteger(chunk.chunk_index)
                ? chunk.chunk_index + 1
                : index + 1}
            </h3>
            <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              Pages {chunk.page_start}–{chunk.page_end}
            </p>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-slate-300">
              {chunk.content}
            </p>
          </article>
        ))}
      </div>
      <PaginationControls
        page={page}
        pagination={pagination}
        onPageChange={setPage}
      />
    </section>
  );
}
