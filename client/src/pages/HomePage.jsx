import { useCallback, useEffect, useState } from 'react';
import { BookGrid } from '../components/BookGrid.jsx';
import { getBooks } from '../services/api.js';

const POLL_INTERVAL_MS = 4000;

function isBookProcessing(book) {
  return book.status === 'uploaded'
    || book.status === 'processing'
    || ['uploading', 'extracting', 'chunking', 'embedding', 'summarizing']
      .includes(book.ingestion?.stage);
}

function LoadingBooks() {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" role="status" aria-label="Loading books">
      {Array.from({ length: 8 }, (_, index) => (
        <div
          className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-700 dark:bg-slate-900"
          key={index}
        >
          <div className="h-5 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-4 h-4 w-1/2 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-10 h-2 w-full rounded bg-slate-200 dark:bg-slate-700" />
        </div>
      ))}
      <span className="sr-only">Loading books</span>
    </div>
  );
}

export function HomePage() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const retry = useCallback(() => setReloadKey(value => value + 1), []);

  useEffect(() => {
    let disposed = false;
    let inFlight = false;
    let pollTimer = null;
    let shouldPoll = false;
    let activeController = null;

    const clearPoll = () => {
      if (pollTimer !== null) {
        window.clearTimeout(pollTimer);
        pollTimer = null;
      }
    };

    const schedulePoll = () => {
      clearPoll();
      if (!disposed && shouldPoll && !document.hidden) {
        pollTimer = window.setTimeout(() => {
          pollTimer = null;
          void loadBooks();
        }, POLL_INTERVAL_MS);
      }
    };

    const loadBooks = async () => {
      if (disposed || inFlight) return;
      inFlight = true;
      activeController = new AbortController();
      try {
        const response = await getBooks({ signal: activeController.signal });
        if (disposed) return;
        if (!Array.isArray(response.books)) {
          throw new Error('The books response did not contain a books list.');
        }
        setBooks(response.books);
        shouldPoll = response.books.some(isBookProcessing);
        setError(null);
      } catch (requestError) {
        if (!disposed && !requestError.cancelled) {
          setError(requestError.message || 'Could not load books.');
        }
      } finally {
        inFlight = false;
        activeController = null;
        if (!disposed) {
          setLoading(false);
          schedulePoll();
        }
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearPoll();
        activeController?.abort();
      } else if (shouldPoll) {
        void loadBooks();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    setLoading(true);
    setError(null);
    void loadBooks();

    return () => {
      disposed = true;
      clearPoll();
      activeController?.abort();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [reloadKey]);

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-5 py-10 sm:px-8">
      <header className="mb-9">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent-700 dark:text-accent-100">
          Book-RAG
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Pick a book to Chat based on book context
        </h1>
      </header>
      {error && (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900 sm:flex-row sm:items-center sm:justify-between dark:border-red-900 dark:bg-red-950/60 dark:text-red-100" role="alert">
          <p>{error}</p>
          <button
            className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold hover:bg-red-100 dark:border-red-800 dark:hover:bg-red-900"
            onClick={retry}
            type="button"
          >
            Retry
          </button>
        </div>
      )}
      {loading && books.length === 0 ? (
        <LoadingBooks />
      ) : books.length === 0 && !error ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">No books yet</h2>
          <p className="mt-2 text-slate-600 dark:text-slate-300">
            Uploaded books will appear here.
          </p>
        </div>
      ) : books.length > 0 ? (
        <BookGrid books={books} />
      ) : null}
    </main>
  );
}
