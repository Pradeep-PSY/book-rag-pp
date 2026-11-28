import { useEffect, useRef, useState } from "react";
import { Message } from "./Message.jsx";

const SUGGESTED_QUESTIONS = [
  "Give the summary of first 3 chapters of this book.",
  "What practical actions does this book recommend?",
];

export function Chat({
  messages,
  disabled,
  waiting,
  historyLoading,
  error,
  onSubmit,
  onCitation,
  onViewSources,
}) {
  const scrollRef = useRef(null);
  const shouldStickToBottom = useRef(true);
  const inputRef = useRef(null);
  const [draft, setDraft] = useState("");

  const handleSend = async (question) => {
    const value = question.trim();
    if (!value || disabled || waiting || historyLoading) return false;
    const sent = await onSubmit(value);
    if (sent) {
      setDraft("");
      if (inputRef.current) inputRef.current.value = "";
    }
    return sent;
  };

  useEffect(() => {
    if (!shouldStickToBottom.current || !scrollRef.current) return;
    const element = scrollRef.current;
    if (typeof element.scrollTo === "function") {
      element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
    } else {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages, waiting]);

  const updateScrollPosition = () => {
    const element = scrollRef.current;
    if (!element) return;
    shouldStickToBottom.current =
      element.scrollHeight - element.scrollTop - element.clientHeight < 80;
  };

  const onFormSubmit = async (event) => {
    event.preventDefault();
    await handleSend(draft);
  };

  const onInputKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSend(draft);
    }
  };

  return (
    <section
      className="flex min-h-0 flex-1 flex-col"
      aria-label="Book conversation"
    >
      <div
        className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-6 sm:px-6"
        ref={scrollRef}
        onScroll={updateScrollPosition}
        role="log"
        aria-label="Conversation"
        aria-live="polite"
      >
        {!historyLoading && messages.length === 0 && (
          <div className="m-auto max-w-md text-center">
            <p className="text-xl font-semibold text-slate-800 dark:text-slate-100">
              Ask anything about this book
            </p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Answers are grounded in the selected book and include page
              citations.
            </p>
          </div>
        )}
        {historyLoading && (
          <p
            className="m-auto text-sm text-slate-600 dark:text-slate-300"
            role="status"
          >
            Loading conversation…
          </p>
        )}
        {messages.map((message) => (
          <Message
            key={message.id}
            message={message}
            onCitation={onCitation}
            onViewSources={onViewSources}
          />
        ))}
        {waiting && (
          <div
            className="flex justify-start"
            role="status"
            aria-label="Thinking"
          >
            <p className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              Thinking…
            </p>
          </div>
        )}
      </div>
      {!historyLoading && messages.length === 0 && (
        <div className="px-4 pb-3 sm:px-6">
          <div className="mx-auto flex max-w-4xl flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((question) => (
              <button
                className="rounded-full border-2 border-dashed border-accent-400 px-3 py-1.5 text-left bg-gray-200 text-sm text-slate-700 transition hover:bg-accent-50 focus:outline-none focus:ring-2 focus:ring-accent-500 dark:text-slate-200 dark:hover:bg-slate-900"
                disabled={disabled || waiting}
                key={question}
                onClick={() => {
                  setDraft(question);
                  inputRef.current?.focus();
                }}
                type="button"
              >
                {question}
              </button>
            ))}
          </div>
        </div>
      )}
      <form
        className="border-t border-slate-200 bg-white/80 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-950/70"
        onSubmit={onFormSubmit}
      >
        {error && (
          <div
            className="mb-3 flex items-center justify-between gap-3 text-sm text-red-800 dark:text-red-200"
            role="alert"
          >
            <span>{error}</span>
            <button
              className="shrink-0 rounded-lg border border-red-300 px-3 py-1.5 font-semibold hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-950"
              onClick={() => void handleSend(draft)}
              type="button"
              disabled={disabled || waiting || !draft.trim()}
            >
              Retry
            </button>
          </div>
        )}
        <div className="mx-auto flex max-w-4xl items-end gap-3">
          <label className="sr-only" htmlFor="book-question">
            Ask about this book
          </label>
          <textarea
            className="max-h-40 min-h-12 flex-1 resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm leading-6 text-slate-900 placeholder:text-slate-500 disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 dark:disabled:bg-slate-800"
            id="book-question"
            maxLength={4000}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder={
              disabled
                ? "Chat is available after this book is ready"
                : "Ask a question about this book…"
            }
            ref={inputRef}
            rows={1}
            value={draft}
            disabled={disabled || waiting || historyLoading}
          />
          <button
            className="rounded-xl bg-accent-600 px-5 py-3 text-sm font-semibold text-white hover:bg-accent-700 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={disabled || waiting || historyLoading || !draft.trim()}
            type="submit"
          >
            {waiting ? "Thinking…" : "Send"}
          </button>
        </div>
        {disabled && (
          <p className="mx-auto mt-3 max-w-4xl text-sm text-slate-600 dark:text-slate-300">
            Chat is disabled until book processing completes.
          </p>
        )}
        <p className="mx-auto mt-2 max-w-4xl text-xs text-slate-500 dark:text-slate-400">
          Press Enter to send · Shift+Enter for a new line
        </p>
      </form>
    </section>
  );
}
