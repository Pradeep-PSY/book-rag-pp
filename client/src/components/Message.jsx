import { getCitationPages } from '../utils/citations.js';
import { SourceCitation } from './SourceCitation.jsx';

export function Message({ message, onCitation, onViewSources }) {
  const isAssistant = message.role === 'assistant';
  const citations = isAssistant
    ? getCitationPages(message.content, message.citations)
    : [];

  return (
    <article
      className={`flex ${isAssistant ? 'justify-start' : 'justify-end'}`}
      aria-label={isAssistant ? 'Assistant message' : 'Your message'}
    >
      <div
        className={`max-w-[min(90%,48rem)] rounded-2xl px-4 py-3 shadow-sm sm:px-5 ${
          isAssistant
            ? 'border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
            : 'bg-accent-600 text-white'
        }`}
      >
        {isAssistant && citations.length === 0 && (
          <p className="mb-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
            I couldn&apos;t find that in the book
          </p>
        )}
        <p className="whitespace-pre-wrap break-words text-sm leading-7">{message.content}</p>
        {isAssistant && citations.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2" aria-label="Cited pages">
            {citations.map(page => (
              <SourceCitation key={page} page={page} onClick={onCitation} />
            ))}
          </div>
        )}
        {isAssistant && message.id && (
          <button
            className="mt-4 text-sm font-semibold text-accent-700 underline decoration-accent-300 underline-offset-4 hover:text-accent-900 dark:text-accent-100 dark:hover:text-white"
            onClick={() => onViewSources(message.id)}
            type="button"
          >
            View sources
          </button>
        )}
      </div>
    </article>
  );
}
