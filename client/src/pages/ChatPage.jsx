import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Chat } from "../components/Chat.jsx";
import { SidePanel } from "../components/SidePanel/SidePanel.jsx";
import {
  askChat,
  getBook,
  getChatHistory,
  getIngestion,
  getRetrievals,
  reindexBook,
} from "../services/api.js";
import {
  readChatSession,
  readPanelOpen,
  saveChatSession,
  savePanelOpen,
} from "../utils/chatStorage.js";
import { formatFilename, getCitationPages } from "../utils/citations.js";

const INGESTION_POLL_MS = 15 * 1000; // 15 seconds

function IngestionStatus({ ingestion, error, onRetry }) {
  const progress = Math.max(0, Math.min(100, Number(ingestion?.progress) || 0));
  const stage = ingestion?.stage || "uploading";
  const stageLabel = stage.charAt(0).toUpperCase() + stage.slice(1);
  const failed = stage === "failed";

  return (
    <section
      className={`rounded-2xl border p-5 ${
        failed
          ? "border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-100"
          : "border-accent-200 bg-accent-50 text-slate-800 dark:border-accent-900 dark:bg-slate-900 dark:text-slate-100"
      }`}
      aria-label="Book ingestion status"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">
          {failed ? "Book processing failed" : "Preparing your book"}
        </h2>
        {!failed && (
          <span className="text-sm font-medium">
            {stageLabel} {progress}%
          </span>
        )}
      </div>
      {failed ? (
        <p className="mt-2 text-sm" role="alert">
          {ingestion?.error || "The book could not be processed."}
        </p>
      ) : (
        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
          role="progressbar"
          aria-label={`${stageLabel} ${progress}%`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <div
            className="h-full rounded-full bg-accent-500 transition-[width]"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
      {error && !failed && (
        <div
          className="mt-3 flex items-center justify-between gap-3 text-sm text-red-800 dark:text-red-200"
          role="alert"
        >
          <span>{error}</span>
          <button
            className="rounded-lg border border-current px-3 py-1.5 font-semibold"
            onClick={onRetry}
            type="button"
          >
            Retry status
          </button>
        </div>
      )}
    </section>
  );
}

function BookLoading() {
  return (
    <main
      className="mx-auto min-h-screen max-w-7xl px-5 py-8 sm:px-8"
      role="status"
      aria-label="Loading book"
    >
      <div className="h-5 w-28 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
      <div className="mt-7 h-8 w-64 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
      <span className="sr-only">Loading book</span>
    </main>
  );
}

export function ChatPage() {
  const { id: bookId } = useParams();
  const [book, setBook] = useState(null);
  const [bookLoading, setBookLoading] = useState(true);
  const [bookError, setBookError] = useState(null);
  const [bookRetry, setBookRetry] = useState(0);
  const [ingestion, setIngestion] = useState(null);
  const [ingestionError, setIngestionError] = useState(null);
  const [ingestionRetry, setIngestionRetry] = useState(0);
  const [messages, setMessages] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(null);
  const [historyRetry, setHistoryRetry] = useState(0);
  const [sessionId, setSessionId] = useState(null);
  const [storageError, setStorageError] = useState(null);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState(null);
  const [selectedPage, setSelectedPage] = useState(null);
  const [activePanelTab, setActivePanelTab] = useState("info");
  const [panelState, setPanelState] = useState(() => readPanelOpen());
  const [sourcesMessageId, setSourcesMessageId] = useState(null);
  const [retrievals, setRetrievals] = useState([]);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [sourcesError, setSourcesError] = useState(null);
  const pendingUserId = useRef(0);
  const chatController = useRef(null);
  const sourcesController = useRef(null);
  const reindexController = useRef(null);
  const bookStatus = book?.status;

  useEffect(
    () => () => {
      chatController.current?.abort();
      chatController.current = null;
      sourcesController.current?.abort();
      reindexController.current?.abort();
      sourcesController.current = null;
      reindexController.current = null;
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    setBook(null);
    setBookLoading(true);
    setBookError(null);
    setIngestion(null);
    setIngestionError(null);

    getBook(bookId, { signal: controller.signal })
      .then((response) => {
        setBook(response.book);
        setIngestion(response.book.ingestion);
      })
      .catch((error) => {
        if (!error.cancelled)
          setBookError(error.message || "Could not load this book.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setBookLoading(false);
      });

    return () => controller.abort();
  }, [bookId, bookRetry]);

  useEffect(() => {
    let disposed = false;
    let inFlight = false;
    let timer = null;
    let controller = null;
    let shouldPoll = true;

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
          void pollIngestion();
        }, INGESTION_POLL_MS);
      }
    };

    const pollIngestion = async () => {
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
        if (status.stage === "completed") {
          shouldPoll = false;
          setBook((current) =>
            current
              ? { ...current, status: "ready", ingestion: status }
              : current,
          );
        } else if (status.stage === "failed") {
          shouldPoll = false;
          setBook((current) =>
            current
              ? { ...current, status: "failed", ingestion: status }
              : current,
          );
        }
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
        void pollIngestion();
      }
    };

    if (["uploaded", "processing"].includes(bookStatus)) {
      document.addEventListener("visibilitychange", onVisibilityChange);
      void pollIngestion();
    } else {
      shouldPoll = false;
    }

    return () => {
      disposed = true;
      clearTimer();
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [bookId, bookStatus, ingestionRetry]);

  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    setMessages([]);
    setSessionId(null);
    setHistoryLoading(true);
    setHistoryError(null);

    const stored = readChatSession(bookId);
    setSessionId(stored.sessionId);
    setStorageError(stored.error);

    if (!stored.sessionId) {
      setHistoryLoading(false);
      return () => controller.abort();
    }

    getChatHistory(stored.sessionId, { signal: controller.signal })
      .then((response) => {
        if (disposed) return;
        setMessages(
          response.messages.map((message) => ({
            ...message,
            citations: getCitationPages(message.content),
          })),
        );
      })
      .catch((error) => {
        if (!disposed && !error.cancelled) {
          setHistoryError(
            error.message || "Could not load conversation history.",
          );
        }
      })
      .finally(() => {
        if (!disposed) setHistoryLoading(false);
      });

    return () => {
      disposed = true;
      controller.abort();
    };
  }, [bookId, historyRetry]);

  const submitQuestion = useCallback(
    async (question) => {
      if (!book || book.status !== "ready") return false;
      const pendingId = `pending-user-${(pendingUserId.current += 1)}`;
      setChatError(null);
      setSending(true);
      setMessages((current) => [
        ...current,
        {
          id: pendingId,
          role: "user",
          content: question,
        },
      ]);

      const controller = new AbortController();
      chatController.current = controller;
      try {
        const request = { book_id: bookId, question };
        if (sessionId) request.session_id = sessionId;
        const response = await askChat(request, { signal: controller.signal });
        setSessionId(response.session_id);
        const storageWarning = saveChatSession(bookId, response.session_id);
        if (storageWarning) setStorageError(storageWarning);
        setMessages((current) => [
          ...current.filter((message) => message.id !== pendingId),
          {
            id: response.user_message_id,
            role: "user",
            content: question,
          },
          {
            id: response.message_id,
            role: "assistant",
            content: response.answer,
            citations: getCitationPages(response.answer, response.citations),
          },
        ]);
        return true;
      } catch (error) {
        if (!controller.signal.aborted) {
          setMessages((current) =>
            current.filter((message) => message.id !== pendingId),
          );
          if (!error.cancelled)
            setChatError(error.message || "Could not send your question.");
        }
        return false;
      } finally {
        if (chatController.current === controller)
          chatController.current = null;
        if (!controller.signal.aborted) setSending(false);
      }
    },
    [book, bookId, sessionId],
  );

  const togglePanel = useCallback((open) => {
    const error = savePanelOpen(open);
    setPanelState({ open, error });
  }, []);

  const loadSources = useCallback(async (messageId) => {
    if (!messageId) return;
    sourcesController.current?.abort();
    const controller = new AbortController();
    sourcesController.current = controller;
    setSourcesLoading(true);
    setSourcesError(null);
    setSourcesMessageId(messageId);

    try {
      const response = await getRetrievals(messageId, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setRetrievals(response.retrievals);
    } catch (error) {
      if (!error.cancelled)
        setSourcesError(error.message || "Could not load answer sources.");
    } finally {
      if (sourcesController.current === controller) {
        sourcesController.current = null;
        setSourcesLoading(false);
      }
    }
  }, []);

  const viewSources = useCallback(
    (messageId) => {
      setActivePanelTab("sources");
      togglePanel(true);
      setRetrievals([]);
      void loadSources(messageId);
    },
    [loadSources, togglePanel],
  );

  const startReindex = useCallback(async () => {
    reindexController.current?.abort();
    const controller = new AbortController();
    reindexController.current = controller;
    try {
      const response = await reindexBook(bookId, { signal: controller.signal });
      setIngestion({
        ingestion_id: response.ingestion_id,
        stage: "uploading",
        progress: 0,
        error: null,
      });
      setIngestionError(null);
      setBook((current) =>
        current ? { ...current, status: "uploaded" } : current,
      );
      return response;
    } finally {
      if (reindexController.current === controller)
        reindexController.current = null;
    }
  }, [bookId]);

  const selectCitation = (page) => {
    setSelectedPage(page);
    setActivePanelTab("pages");
    togglePanel(true);
  };

  const isReady = book?.status === "ready";
  const isFailed = book?.status === "failed" || ingestion?.stage === "failed";

  if (bookLoading && !book) return <BookLoading />;

  if (bookError && !book) {
    return (
      <main className="mx-auto min-h-screen max-w-3xl px-5 py-10 sm:px-8">
        <Link
          className="font-medium text-accent-700 dark:text-accent-100"
          to="/"
        >
          Back to books
        </Link>
        <div
          className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/60"
          role="alert"
        >
          <p className="text-red-900 dark:text-red-100">{bookError}</p>
          <button
            className="mt-4 rounded-lg border border-red-300 px-4 py-2 font-semibold text-red-900 dark:border-red-800 dark:text-red-100"
            onClick={() => setBookRetry((value) => value + 1)}
            type="button"
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex h-screen flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
      <header className="flex items-center gap-4 border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-950 sm:px-8">
        <Link
          aria-label="Back to books"
          className="rounded-lg px-2 py-1 text-sm font-semibold text-accent-700 hover:bg-accent-50 dark:text-accent-100 dark:hover:bg-slate-800"
          to="/"
        >
          ← Back
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold text-slate-900 dark:text-slate-100">
            {formatFilename(book.title).replace(/\b\w/g, (char) =>
              char.toUpperCase(),
            )}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isReady
              ? "Ready to chat"
              : isFailed
                ? "Processing failed"
                : "Book processing"}
          </p>
        </div>
        {!panelState.open && (
          <button
            aria-expanded="false"
            aria-label="Open book panel"
            className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            onClick={() => togglePanel(true)}
            type="button"
          >
            <span aria-hidden="true" className="flex flex-col gap-1">
              <span className="h-0.5 w-5 rounded bg-current" />
              <span className="h-0.5 w-5 rounded bg-current" />
              <span className="h-0.5 w-5 rounded bg-current" />
            </span>
          </button>
        )}
      </header>
      {(storageError || panelState.error) && (
        <p
          className="border-b border-amber-200 bg-amber-50 px-5 py-2 text-center text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-100"
          role="status"
        >
          {storageError || panelState.error}
        </p>
      )}
      {historyError && (
        <div
          className="flex items-center justify-center gap-3 border-b border-red-200 bg-red-50 px-5 py-2 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-100"
          role="alert"
        >
          <span>{historyError}</span>
          <button
            className="font-semibold underline"
            onClick={() => setHistoryRetry((value) => value + 1)}
            type="button"
          >
            Retry
          </button>
        </div>
      )}
      {!isReady && (
        <div className="px-5 pt-5 sm:px-8">
          <IngestionStatus
            ingestion={ingestion}
            error={ingestionError}
            onRetry={() => setIngestionRetry((value) => value + 1)}
          />
        </div>
      )}
      <div className="flex min-h-0 min-w-0 flex-1">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <Chat
            messages={messages}
            disabled={!isReady || isFailed || bookLoading}
            waiting={sending}
            historyLoading={historyLoading}
            error={chatError}
            onSubmit={submitQuestion}
            onCitation={selectCitation}
            onViewSources={viewSources}
          />
        </div>
        <SidePanel
          bookId={bookId}
          book={book}
          ingestion={ingestion}
          open={panelState.open}
          activeTab={activePanelTab}
          onTabChange={setActivePanelTab}
          onToggle={togglePanel}
          selectedPage={selectedPage}
          onReindex={startReindex}
          sourcesMessageId={sourcesMessageId}
          retrievals={retrievals}
          sourcesLoading={sourcesLoading}
          sourcesError={sourcesError}
          onRetrySources={() => void loadSources(sourcesMessageId)}
        />
      </div>
    </main>
  );
}
