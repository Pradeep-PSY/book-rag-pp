# Client Implementation Plan

## Assumptions

- The backend is available at the Vite proxy target (`http://localhost:3000`)
  or a user-supplied `VITE_API_BASE_URL`.
- The existing book endpoints return the shapes recorded in `SPEC.md`.
- API citations are numeric page arrays; an answer with no citations is
  presented as not found in the book.
- Since there is no book description field, cards derive `pages · added date`
  from `total_pages` and `created_at`.
- No dependencies beyond those already in `client/package.json` are needed.

## Tasks (dependency order)

1. **Establish client foundation** — configure Tailwind/PostCSS and the Vite
   test environment, add app entry and route shell, global theme styles, and
   `.env.example`. Verify with a basic rendered-route test and production build.
2. **Create API services** — add the shared Axios client, endpoint wrappers,
   cancellation support, error translation, and service tests using mocked
   Axios responses. Depends on task 1.
3. **Build the home page** — implement book grid/cards, fallback metadata,
   progress/status, polling with visibility pause and cleanup, skeleton/error/
   empty states. Add component and page tests. Depends on tasks 1–2.
4. **Build chat and ingestion flow** — implement book loading, ingestion
   polling, guarded per-book session storage, history, non-streaming messages,
   composer, retry/keep-question behavior, citation parsing, no-answer notice,
   and page-chip interaction. Test with mocked services. Depends on tasks 1–2.
5. **Build the information panel** — implement responsive remembered panel,
   Sources, Book info/reindex, paginated Pages and Chunks, Analytics charts,
   loading/empty/error states, and selected-page highlighting. Add focused
   interaction tests. Depends on tasks 2 and 4.
6. **Build the upload flow** — implement accessible modal, PDF validation,
   transfer progress, error mapping, ingestion polling, and chat handoff. Test
   validation, keyboard behavior, and service interactions. Depends on tasks
   1–2.
7. **Finish docs and verification** — add `client/README.md`, run the complete
   test suite and production build, then verify routes and API calls in a real
   browser against the running backend; resolve client-side issues found.
   Depends on tasks 3–6.

Each task is test-first, independently verifiable, and committed separately
after its tests pass. No task modifies `server/`.
