import { useState } from "react";

const ACTIVE_STAGES = [
  "uploading",
  "extracting",
  "chunking",
  "embedding",
  "summarizing",
];

function InfoRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-200 py-3 last:border-b-0 dark:border-slate-700">
      <dt className="text-sm text-slate-600 dark:text-slate-300">{label}</dt>
      <dd className="break-all text-right text-sm font-medium text-slate-900 dark:text-slate-100">
        {value ?? "—"}
      </dd>
    </div>
  );
}

export function BookInfoTab({ book, ingestion, onReindex }) {
  const [reindexing, setReindexing] = useState(false);
  const [error, setError] = useState(null);
  const active = ACTIVE_STAGES.includes(ingestion?.stage);

  const requestReindex = async () => {
    if (
      !window.confirm(
        "Reindex this book? This will process the uploaded PDF again.",
      )
    )
      return;
    setError(null);
    setReindexing(true);
    try {
      await onReindex();
    } catch (requestError) {
      setError(requestError.message || "Could not start reindexing.");
    } finally {
      setReindexing(false);
    }
  };

  return (
    <section aria-label="Book information">
      <dl>
        <InfoRow label="Title" value={book.title} />
        <InfoRow label="Filename" value={book.filename} />
        <InfoRow label="Total pages" value={book.total_pages} />
        <InfoRow label="Status" value={book.status} />
        <InfoRow label="Page count" value={book.page_count} />
        <InfoRow label="Chunk count" value={book.chunk_count} />
        <InfoRow label="Summary count" value={book.summary_count} />
        <InfoRow
          label="Added"
          value={
            book.created_at
              ? new Date(book.created_at).toLocaleDateString()
              : null
          }
        />
      </dl>
      {active && (
        <div className="mt-4 rounded-xl bg-accent-50 p-4 dark:bg-slate-800">
          <div className="flex justify-between gap-3 text-sm font-medium">
            <span>
              {ingestion.stage.charAt(0).toUpperCase() +
                ingestion.stage.slice(1)}{" "}
              {Number(ingestion.progress) || 0}%
            </span>
          </div>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
            role="progressbar"
            aria-label={`${ingestion.stage} ${Number(ingestion.progress) || 0}%`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Number(ingestion.progress) || 0}
          >
            <div
              className="h-full rounded-full bg-accent-500"
              style={{
                width: `${Math.min(100, Math.max(0, Number(ingestion.progress) || 0))}%`,
              }}
            />
          </div>
        </div>
      )}
      {ingestion?.stage === "failed" && (
        <p
          className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-900 dark:bg-red-950/60 dark:text-red-100"
          role="alert"
        >
          {ingestion.error || "Book processing failed."}
        </p>
      )}
      {error && (
        <p className="mt-4 text-sm text-red-800 dark:text-red-200" role="alert">
          {error}
        </p>
      )}
      <button
        className="mt-5 w-full rounded-xl border border-accent-600 px-4 py-2.5 text-sm font-semibold text-accent-700 hover:bg-accent-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-accent-100 dark:hover:bg-slate-800"
        disabled={
          reindexing ||
          book.status === "processing" ||
          book.status === "uploaded"
        }
        onClick={requestReindex}
        type="button"
      >
        {reindexing || active ? "Reindexing…" : "Reindex"}
      </button>
    </section>
  );
}
