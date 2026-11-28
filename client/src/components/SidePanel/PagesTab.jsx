import { useEffect, useState } from "react";
import { getPages } from "../../services/api.js";
import { usePagedData } from "../../hooks/usePagedData.js";
import { ErrorState, LoadingState, PaginationControls } from "./TabStates.jsx";

const PAGE_SIZE = 20;

export function PagesTab({ bookId, selectedPage }) {
  const { items, page, setPage, pagination, loading, error, retry } =
    usePagedData(bookId, getPages, "pages");
  const [jumpValue, setJumpValue] = useState("");
  const [highlightedPage, setHighlightedPage] = useState(selectedPage);

  useEffect(() => {
    if (!selectedPage || selectedPage < 1) return;
    setJumpValue(String(selectedPage));
    setHighlightedPage(selectedPage);
    setPage(Math.floor((selectedPage - 1) / PAGE_SIZE) + 1);
  }, [selectedPage, setPage]);

  const jumpToPage = (event) => {
    event.preventDefault();
    const target = Number(jumpValue);
    const totalItems = pagination?.totalItems || 0;
    if (!Number.isInteger(target) || target < 1 || target > totalItems) return;
    setHighlightedPage(target);
    setPage(Math.floor((target - 1) / PAGE_SIZE) + 1);
  };

  return (
    <section aria-label="Extracted pages">
      <form className="mb-4 flex items-end gap-2" onSubmit={jumpToPage}>
        <div className="min-w-0 flex-1">
          <label
            className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
            htmlFor="page-jump"
          >
            Jump to page
          </label>
          <input
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            id="page-jump"
            min="1"
            max={pagination?.totalItems || undefined}
            onChange={(event) => setJumpValue(event.target.value)}
            type="number"
            value={jumpValue}
          />
        </div>
        <button
          className="rounded-lg bg-accent-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          disabled={!pagination?.totalItems}
          type="submit"
        >
          Go to page
        </button>
      </form>
      {loading ? (
        <LoadingState label="pages" />
      ) : error ? (
        <ErrorState error={error} onRetry={retry} />
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
          No pages available yet.
        </p>
      ) : (
        <>
          <div className="space-y-3 overflow-y-auto max-h-[calc(100vh-380px)]">
            {items.map((item) => (
              <article
                className={`rounded-xl border p-4 ${
                  highlightedPage === item.page_number
                    ? "border-accent-500 bg-accent-50 ring-2 ring-accent-500/30 dark:bg-slate-800"
                    : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                }`}
                key={item.id || item.page_number}
                aria-label={`Page ${item.page_number}`}
                aria-current={
                  highlightedPage === item.page_number ? "page" : undefined
                }
              >
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Page {item.page_number}
                </h3>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-slate-300">
                  {item.content || "No extracted text for this page."}
                </p>
              </article>
            ))}
          </div>
          <PaginationControls
            page={page}
            pagination={pagination}
            onPageChange={setPage}
          />
        </>
      )}
    </section>
  );
}
