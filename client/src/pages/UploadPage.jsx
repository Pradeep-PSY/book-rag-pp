import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BookUploader } from "../components/BookUploader.jsx";
import { getIngestion, uploadBook } from "../services/api.js";
import { getUploadErrorMessage } from "../utils/uploadValidation.js";

const INGESTION_POLL_MS = 15 * 1000; //15 seconds
const ACTIVE_STAGES = [
  "uploading",
  "extracting",
  "chunking",
  "embedding",
  "summarizing",
];

function IngestionProgress({ ingestion }) {
  const progress = Math.max(0, Math.min(100, Number(ingestion?.progress) || 0));
  const stage = ingestion?.stage || "uploading";
  const label = stage.charAt(0).toUpperCase() + stage.slice(1);

  if (stage === "failed") {
    return (
      <div
        className="rounded-2xl border border-red-200 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/60"
        role="alert"
      >
        <h2 className="font-semibold text-red-900 dark:text-red-100">
          Book processing failed
        </h2>
        <p className="mt-2 text-sm text-red-800 dark:text-red-200">
          {ingestion.error || "The uploaded PDF could not be processed."}
        </p>
      </div>
    );
  }

  if (stage === "completed") {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 dark:border-emerald-900 dark:bg-emerald-950/50">
        <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
          Ingestion complete
        </p>
        <h2 className="mt-2 text-xl font-semibold text-slate-900 dark:text-slate-100">
          Book uploaded successfully
        </h2>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Preparing your book
        </h2>
        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
          {label} {progress}%
        </span>
      </div>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        You can open the chat after processing is complete.
      </p>
      <div
        className="mt-5 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
        role="progressbar"
        aria-label={`${label} ${progress}%`}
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

export function UploadPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState(null);
  const [bookId, setBookId] = useState(null);
  const [ingestion, setIngestion] = useState(null);
  const [ingestionError, setIngestionError] = useState(null);
  const [retryStatus, setRetryStatus] = useState(0);
  const uploadController = useRef(null);

  useEffect(
    () => () => {
      uploadController.current?.abort();
    },
    [],
  );

  const closeDialog = useCallback(() => {
    if (uploadController.current) {
      uploadController.current.abort();
      uploadController.current = null;
      setUploading(false);
    }
    setDialogOpen(false);
    setUploadError(null);
  }, []);

  const submitUpload = useCallback(async (file) => {
    const controller = new AbortController();
    uploadController.current = controller;
    setUploading(true);
    setUploadProgress(0);
    setUploadError(null);

    try {
      const response = await uploadBook(file, {
        signal: controller.signal,
        onUploadProgress: (event) => {
          if (!event.total) return;
          setUploadProgress(
            Math.min(100, Math.round((event.loaded / event.total) * 100)),
          );
        },
      });
      if (controller.signal.aborted) return false;
      setBookId(response.book_id);
      setIngestion({
        ingestion_id: response.ingestion_id,
        stage: "uploading",
        progress: 0,
        error: null,
      });
      return true;
    } catch (error) {
      if (!error.cancelled) setUploadError(getUploadErrorMessage(error));
      return false;
    } finally {
      if (uploadController.current === controller) {
        uploadController.current = null;
        setUploading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!bookId) return undefined;
    let disposed = false;
    let inFlight = false;
    let shouldPoll = true;
    let timer = null;
    let controller = null;

    const clearTimer = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };

    const schedule = () => {
      clearTimer();
      if (!disposed && shouldPoll && !document.hidden) {
        timer = window.setTimeout(() => {
          timer = null;
          console.log("Polling ingestion status...", INGESTION_POLL_MS);
          void pollStatus();
        }, INGESTION_POLL_MS);
      }
    };

    const pollStatus = async () => {
      if (disposed || inFlight) return;
      inFlight = true;
      controller = new AbortController();
      try {
        const status = await getIngestion(bookId, {
          signal: controller.signal,
        });
        if (disposed) return;
        setIngestion(status);
        setIngestionError(null);
        shouldPoll = ACTIVE_STAGES.includes(status.stage);
      } catch (error) {
        if (!disposed && !error.cancelled) {
          setIngestionError(
            error.message || "Could not check book processing status.",
          );
        }
      } finally {
        inFlight = false;
        controller = null;
        if (!disposed) schedule();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearTimer();
        controller?.abort();
      } else if (shouldPoll) {
        void pollStatus();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    void pollStatus();

    return () => {
      disposed = true;
      clearTimer();
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [bookId, retryStatus]);

  const statusFailed = ingestion?.stage === "failed";
  const statusComplete = ingestion?.stage === "completed";

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-5 py-10 sm:px-8">
      <Link
        className="text-sm font-semibold text-accent-700 hover:underline dark:text-accent-100"
        to="/"
      >
        ← Back to books
      </Link>
      <header className="mb-8 mt-6">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent-700 dark:text-accent-100">
          Book-RAG
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-slate-900 dark:text-slate-100">
          Upload book
        </h1>
      </header>
      {!bookId ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card dark:border-slate-700 dark:bg-slate-900 sm:p-8">
          <p className="text-slate-700 dark:text-slate-300">
            Upload a text-based PDF to prepare it for chat.
          </p>
          <button
            className="mt-5 rounded-xl bg-accent-600 px-5 py-3 font-semibold text-white hover:bg-accent-700"
            onClick={() => setDialogOpen(true)}
            type="button"
          >
            Upload book
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {ingestionError && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-100"
              role="alert"
            >
              <span>{ingestionError}</span>
              <button
                className="rounded-lg border border-current px-3 py-1.5 font-semibold"
                onClick={() => setRetryStatus((value) => value + 1)}
                type="button"
              >
                Retry status
              </button>
            </div>
          )}
          {ingestion && <IngestionProgress ingestion={ingestion} />}
          {statusFailed && (
            <button
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold dark:border-slate-700"
              onClick={() => setRetryStatus((value) => value + 1)}
              type="button"
            >
              Check status again
            </button>
          )}
          {statusComplete && (
            <Link
              className="inline-flex rounded-xl bg-accent-600 px-5 py-3 font-semibold text-white hover:bg-accent-700"
              to={`/books/${bookId}`}
            >
              Chat with this book
            </Link>
          )}
        </div>
      )}
      <BookUploader
        open={dialogOpen}
        uploading={uploading}
        progress={uploadProgress}
        error={uploadError}
        onClose={closeDialog}
        onUpload={submitUpload}
      />
    </main>
  );
}
