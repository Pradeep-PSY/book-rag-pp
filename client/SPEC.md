# Book-RAG Client Specification

## 1. Objective

Build a responsive, accessible React client for selecting uploaded books,
following PDF ingestion, chatting with one book at a time, and inspecting cited
pages, retrieval sources, book statistics, and usage analytics.

The client uses the existing Book-RAG API contract and implements only the
three requested routes: `/`, `/books/:id`, `/upload`, plus a not-found page.
Answers are non-streaming and render as plain text.

## 2. Commands

Run commands from `client/`:

- Install dependencies: `npm install`
- Start development server: `npm run dev`
- Production build: `npm run build`
- Lint: `npm run lint`
- Run tests once: `npm test -- --run`
- Preview production build: `npm run preview`

The Vite development server proxies `/api` requests to `http://localhost:3000`.
Set `VITE_API_BASE_URL` to override the API base URL; leave it empty to use the
same-origin Vite proxy in development.

## 3. Project Structure

```text
client/
├── .env.example
├── README.md
├── SPEC.md
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── vite.config.js
└── src/
    ├── App.jsx
    ├── main.jsx
    ├── index.css
    ├── components/
    │   ├── BookCard.jsx
    │   ├── BookGrid.jsx
    │   ├── BookUploader.jsx
    │   ├── Chat.jsx
    │   ├── Message.jsx
    │   ├── RetrievalInspector.jsx
    │   ├── SourceCitation.jsx
    │   └── SidePanel/
    │       ├── SidePanel.jsx
    │       ├── AnalyticsTab.jsx
    │       ├── BookInfoTab.jsx
    │       ├── ChunksTab.jsx
    │       ├── PagesTab.jsx
    │       ├── SourcesTab.jsx
    │       └── TabStates.jsx
    ├── hooks/
    │   └── usePagedData.js
    ├── pages/
    │   ├── ChatPage.jsx
    │   ├── HomePage.jsx
    │   └── UploadPage.jsx
    ├── services/
    │   └── api.js
    └── test/
        └── setup.js
```

Use JavaScript and JSX only. The services module is the only layer that calls
Axios. Keep related tests beside the code they cover.

## 4. Code Style

- Use React function components and hooks, React Router, and Tailwind CSS.
- Use named exports for reusable modules and accessible semantic HTML.
- Match existing API field names and response shapes; do not infer alternate
  server behavior.
- Keep all API requests in the shared services layer with centralized,
  user-readable error handling and `AbortSignal` support.
- Cancel page requests and polling on unmount. Pause home-page polling while
  the document is hidden.
- Render assistant content as plain text; never use `dangerouslySetInnerHTML`.

## 5. Boundaries

- Validate PDF MIME type, `.pdf` extension, one-file selection, non-empty
  content, and the 50 MiB upload limit before sending.
- Do not add dependencies without user approval. Existing dependencies include
  React, Vite, Tailwind CSS, Axios, React Router, Recharts, Vitest, and React
  Testing Library.
- **Never touch `server/`.** If client integration reveals that an API route or
  response does not match the documented contract, stop and report it rather
  than changing the server or introducing a client workaround.
- Do not add authentication, streaming, deletion, a new-chat action, or a
  separate sidebar.

## 6. Testing Strategy

- Use Vitest and React Testing Library for unit and interaction tests.
- Mock the services layer; tests must not require a running backend.
- Cover API wrappers and error translation, route rendering, loading/empty/
  error states, polling cleanup, citations and page selection, upload
  validation/modal keyboard behavior, and chat/history state.
- Run the focused tests while implementing each task, then run all client
  tests and `npm run build`.
- Browser-check the implemented routes against the running backend before
  declaring the client complete.

## 7. Screens and API Contract

### Home: `/`

- Fetch `GET /api/books`, response `{ books: [...] }`.
- Book fields include `id`, `title`, `filename`, `total_pages`, `status`,
  `created_at`, `updated_at`, and `ingestion` (the latest ingestion snapshot
  or `null`).
- Show a responsive 4/3/2/1-column book grid. Derive the secondary line from
  page count and creation date, for example `238 pages · added 12 Nov`, since
  the database has no description field.
- `ready` is Available, `failed` is Failed, and `uploaded`/`processing` show
  ingestion stage and progress. Cards remain navigable during ingestion.
- Poll while any book is processing, pause while hidden, and stop when none
  are processing. Include skeleton, retryable error, and “No books yet” states.

### Chat: `/books/:id`

- Fetch `GET /api/books/:id` with response `{ book: {...} }`; fields include
  book metadata, `page_count`, `chunk_count`, `summary_count`, and the latest
  ingestion snapshot.
- Fetch ingestion from `GET /api/books/:id/ingestion`; statuses use
  `uploading`, `extracting`, `chunking`, `embedding`, `summarizing`,
  `completed`, and `failed`. Chat is disabled until the book is ready and
  displays ingestion errors.
- Send non-empty questions of at most 4,000 characters to `POST /api/chat`
  with `{ book_id, session_id?, question }`. The response contains
  `session_id`, `user_message_id`, `message_id`, `answer`, `usage`, `context`,
  and numeric page `citations`. Save the session ID per book in local storage
  using guarded storage access. Load history with
  `GET /api/chat/:sessionId` (`{ messages: [...] }`).
- Render messages as plain text, keep the user's question after request
  errors, support Enter to send and Shift+Enter for a newline, and avoid
  auto-scrolling when the reader has scrolled up.
- Render citation page chips. The backend supplies `citations` as page
  numbers; parse `[Page N]`/`[Pages N-M]` only if a response has no usable
  structured citation array. If an answer has zero citations, show the distinct
  no-answer notice, as the API has no dedicated no-answer flag. Clicking a
  chip opens and highlights that page through the Pages panel.
- `View sources` loads `GET /api/chat/:messageId/retrieval`
  (`{ retrievals: [...] }`) and opens Sources.
- The collapsible panel remembers its open state and provides Sources,
  Book info, Pages, Chunks, and Analytics tabs. Pages and chunks use
  `GET /api/books/:id/pages|chunks?page=&limit=` and responses with
  `{ pages|chunks, pagination: { page, pageSize, totalItems, totalPages } }`.
  Analytics uses `GET /api/books/:id/analytics` with `totals`,
  `by_operation`, and `by_model` token/cost aggregates. Reindex confirms before
  calling `POST /api/books/:id/reindex` and disables chat until ingestion
  completes. On small screens the panel is a slide-over drawer.
- Include empty, loading, and retryable error states for panel content and
  conversation requests.

### Upload: `/upload`

- This route is not linked from the rest of the interface.
- Provide an accessible upload dialog with drag/drop and file picker,
  labelled controls, focus management, and Escape-to-close behavior.
- Validate a single, non-empty PDF with MIME type and `.pdf` extension, at
  most 50 MiB. Upload as multipart field `file` to
  `POST /api/books/upload`; success is HTTP 202 with
  `{ book_id, ingestion_id, status: "started" }`.
- Show transfer progress, readable errors for 400/413/415/network failures,
  then poll the book's ingestion endpoint to success or failure. Provide
  “Chat with this book” after successful ingestion.

### Not found

Unknown client-side paths render a simple not-found page with a route back
home.

## Visual and accessibility requirements

Use a clean, modern layout with rounded cards, soft shadows, one accent color,
readable spacing, and light/dark themes that follow the system preference.
Meet WCAG 2.1 AA contrast and keyboard interaction expectations. Every screen
must provide appropriate loading, empty, and error states.
