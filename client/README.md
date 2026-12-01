# Book-RAG Client

The client is a React and Vite application for browsing uploaded books,
chatting with a selected book, and inspecting its pages, sources, and analytics.

## Install

Use Node.js 18 or newer, then run these commands from `client/`:

```sh
npm install
```

## Configure

Copy `.env.example` to `.env` and set `VITE_SERVER_API_BASE_URL` if the API is not
available at the development proxy target:

```env
VITE_SERVER_API_BASE_URL=
```

By default, Vite proxies `/api` requests to `http://localhost:3000`. To use a
different API origin, set `VITE_SERVER_API_BASE_URL` to that origin and restart
the Vite development server. Vite only exposes environment variables with the
`VITE_` prefix to client code. The client does not require or store API secrets.

## Run and build

```sh
npm run dev
npm run lint
npm run build
npm run preview
```

The upload page accepts one non-empty PDF with PDF MIME type and `.pdf`
extension, up to 50 MiB. Upload is available by navigating directly to
`/upload`.

## Test

```sh
npm test
```

Tests use Vitest and React Testing Library. API calls are mocked in tests, so a
running backend is not required.

## Routes

| Route          | Description                                                                         |
| -------------- | ----------------------------------------------------------------------------------- |
| `/`            | Browse books and their ingestion status.                                            |
| `/books/:id`   | Chat with a book and inspect its sources, details, pages, chunks, and analytics.    |
| `/upload`      | Upload a PDF and follow its ingestion progress; this route is not linked in the UI. |
| Any other path | Shows a not-found page with a link back home.                                       |
