import { lazy, Suspense, useEffect } from 'react';
import { BookInfoTab } from './BookInfoTab.jsx';
import { ChunksTab } from './ChunksTab.jsx';
import { PagesTab } from './PagesTab.jsx';
import { SourcesTab } from './SourcesTab.jsx';

const AnalyticsTab = lazy(() =>
  import('./AnalyticsTab.jsx').then(module => ({ default: module.AnalyticsTab })),
);

const TABS = [
  { id: 'sources', label: 'Sources' },
  { id: 'info', label: 'Book info' },
  { id: 'pages', label: 'Pages' },
  { id: 'chunks', label: 'Chunks' },
  { id: 'analytics', label: 'Analytics' },
];

export function SidePanel({
  bookId,
  book,
  ingestion,
  open,
  activeTab,
  onTabChange,
  onToggle,
  selectedPage,
  onReindex,
  sourcesMessageId,
  retrievals,
  sourcesLoading,
  sourcesError,
  onRetrySources,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = event => {
      if (event.key === 'Escape') onToggle(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onToggle]);

  const activeLabel = TABS.find(tab => tab.id === activeTab)?.label || TABS[0].label;
  const handleTabKeyDown = event => {
    const activeIndex = TABS.findIndex(tab => tab.id === activeTab);
    let nextIndex = activeIndex;
    if (event.key === 'ArrowRight') nextIndex = (activeIndex + 1) % TABS.length;
    if (event.key === 'ArrowLeft') nextIndex = (activeIndex - 1 + TABS.length) % TABS.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === activeIndex) return;
    event.preventDefault();
    const tab = TABS[nextIndex];
    onTabChange(tab.id);
    document.getElementById(`book-panel-tab-${tab.id}`)?.focus();
  };
  const content = {
    sources: (
      <SourcesTab
        messageId={sourcesMessageId}
        retrievals={retrievals}
        loading={sourcesLoading}
        error={sourcesError}
        onRetry={onRetrySources}
      />
    ),
    info: <BookInfoTab book={book} ingestion={ingestion} onReindex={onReindex} />,
    pages: <PagesTab bookId={bookId} selectedPage={selectedPage} />,
    chunks: <ChunksTab bookId={bookId} />,
    analytics: (
      <Suspense fallback={<p role="status">Loading analytics…</p>}>
        <AnalyticsTab bookId={bookId} />
      </Suspense>
    ),
  }[activeTab];

  return (
    <>
      {open && (
        <button
          aria-label="Close book panel overlay"
          className="fixed inset-0 z-30 bg-slate-950/45 xl:hidden"
          onClick={() => onToggle(false)}
          type="button"
        />
      )}
      {!open && (
        <button
          aria-expanded="false"
          aria-label="Open book panel"
          className="fixed bottom-5 right-5 z-20 rounded-xl bg-accent-600 px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-accent-700"
          onClick={() => onToggle(true)}
          type="button"
        >
          Book panel
        </button>
      )}
      <aside
        aria-label="Book details panel"
        className={`${
          open ? 'translate-x-0' : 'translate-x-full xl:hidden'
        } fixed inset-y-0 right-0 z-40 flex w-[min(100vw,26rem)] flex-col border-l border-slate-200 bg-slate-50 shadow-2xl transition-transform duration-200 dark:border-slate-800 dark:bg-slate-950 xl:relative xl:z-10 xl:h-auto xl:w-[370px] xl:shrink-0 xl:translate-x-0 xl:shadow-none`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">Book panel</h2>
          <button
            aria-label="Collapse book panel"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-800"
            onClick={() => onToggle(false)}
            type="button"
          >
            Close
          </button>
        </div>
        <div className="overflow-x-auto border-b border-slate-200 dark:border-slate-800">
          <div
            className="flex min-w-max gap-1 px-2 py-2"
            role="tablist"
            aria-label="Book details tabs"
            onKeyDown={handleTabKeyDown}
          >
            {TABS.map(tab => (
              <button
                aria-controls="book-panel-tab-content"
                aria-selected={activeTab === tab.id}
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                  activeTab === tab.id
                    ? 'bg-accent-100 text-accent-800 dark:bg-slate-800 dark:text-accent-100'
                    : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
                id={`book-panel-tab-${tab.id}`}
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                role="tab"
                tabIndex={activeTab === tab.id ? 0 : -1}
                type="button"
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <div
          aria-labelledby={`book-panel-tab-${activeTab}`}
          className="min-h-0 flex-1 overflow-y-auto p-4"
          id="book-panel-tab-content"
          role="tabpanel"
          tabIndex={0}
        >
          <h3 className="sr-only">{activeLabel}</h3>
          {content}
        </div>
      </aside>
    </>
  );
}
