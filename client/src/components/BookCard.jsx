import { Link } from "react-router-dom";
import { formatFilename } from "../utils/citations";

const coverImages = import.meta.glob("../../assests/*.{jpg,jpeg,png,webp}", {
  eager: true,
  import: "default",
});

function formatAddedDate(createdAt) {
  if (!createdAt) return null;
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
  }).format(date);
}

function IngestionProgress({ book }) {
  const progress = Math.max(
    0,
    Math.min(100, Number(book.ingestion?.progress) || 0),
  );
  const rawStage = book.ingestion?.stage || "uploading";
  const stage = rawStage.charAt(0).toUpperCase() + rawStage.slice(1);

  return (
    <div className="mt-5">
      <div className="flex items-center justify-between gap-3 text-sm font-medium text-slate-700 dark:text-slate-200">
        <span>
          {stage} {progress}%
        </span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
        role="progressbar"
        aria-label={`${stage} ${progress}%`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
      >
        <div
          className="h-full rounded-full bg-accent-500 transition-[width]"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

export function BookCard({ book }) {
  const title = formatFilename(book.title).replace(/\b\w/g, (char) =>
    char.toUpperCase(),
  );

  const truncatedTitle = title.length > 15 ? `${title.slice(0, 12)}..` : title;

  const description =
    book.description?.trim() ||
    [
      `${Number(book.total_pages) || 0} pages`,
      formatAddedDate(book.created_at)
        ? `added ${formatAddedDate(book.created_at)}`
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
  const processing = book.status === "uploaded" || book.status === "processing";
  const normalizedTitle = formatFilename(book.title);
  console.log("normalizedTitle", normalizedTitle);
  const cover = Object.entries(coverImages).find(
    ([path]) => formatFilename(path.split("/").pop() || "") === normalizedTitle,
  )?.[1];

  return (
    <Link
      className="group flex min-h-52 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-accent-500/50 hover:shadow-lg dark:border-slate-700 dark:bg-slate-900"
      to={`/books/${book.id}`}
    >
      {cover && (
        <img
          alt={"Cover of " + formatFilename(book.title)}
          className="h-[24rem] w-full rounded-xl object-cover object-top shadow-sm"
          src={cover}
        />
      )}
      <div
        className={[cover && "mt-4", "flex items-start justify-between gap-4"]
          .filter(Boolean)
          .join(" ")}
      >
        <h2 className="line-clamp-2 text-lg font-semibold leading-snug text-slate-900 group-hover:text-accent-700 dark:text-slate-100 dark:group-hover:text-accent-100">
          {truncatedTitle}
        </h2>
        {book.status === "ready" && (
          <span className="shrink-0 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
            Available
          </span>
        )}
        {book.status === "failed" && (
          <span className="shrink-0 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800 dark:bg-red-950 dark:text-red-200">
            Failed
          </span>
        )}
      </div>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        {description}
      </p>
      {processing && <IngestionProgress book={book} />}
      {book.status === "failed" && book.ingestion?.error && (
        <p className="mt-3 line-clamp-2 text-sm text-red-700 dark:text-red-300">
          {book.ingestion.error}
        </p>
      )}
    </Link>
  );
}
