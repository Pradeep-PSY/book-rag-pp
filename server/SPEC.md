# Book RAG Server Specification

## Purpose

Upload PDF books, extract and index their text, and answer questions with
book-scoped retrieval and page citations.

## Runtime

- Node.js 20+
- PostgreSQL 16 with pgvector
- Gemini API access to `gemini-embedding-001` and the configured generation
  model

The Express API and ingestion worker are separate processes:

```bash
npm run migrate
npm run dev       # API
npm run worker    # separate terminal
```

## Pipeline

1. Validate uploaded PDF MIME type, 50 MB limit, and `%PDF-` signature; save to
   shared local `UPLOAD_DIR`.
2. Queue an ingestion job with the book row. Worker extracts text page by page
   using `pdfjs-dist`; PDFs without extractable text fail with a clear job
   error. OCR is out of scope.
3. Remove repeated boundary headers/footers, dehyphenate line breaks, normalize
   whitespace, and save `book_pages`.
4. Create overlapping character chunks with source page ranges. Defaults:
   `CHUNK_SIZE_CHARS=1200` and `CHUNK_OVERLAP_CHARS=200`.
5. Batch Gemini embeddings with `RETRIEVAL_DOCUMENT`, the 768-dimension
   `gemini-embedding-001` model, retry/backoff, and usage-event recording.
6. Store vectors in pgvector with book-scoped cosine similarity search.
   Record HNSW and relational indexes through migrations.
7. Generate stored chapter summaries from PDF outline bookmarks when
   available; otherwise create bounded page-range summaries.
8. For chat, embed questions with `RETRIEVAL_QUERY`, retrieve configurable
   top-K chunks from the selected book (default 6), build page-labelled
   context, and call Gemini with grounding and context-as-data instructions.
   Summary questions use saved summaries. Persist messages, retrievals, and
   usage.

`npm run migrate` is repeatable and records applied SQL migrations in
`schema_migrations`. The migration role must be able to create/use PostgreSQL
extensions `vector` and `pgcrypto`.

## HTTP API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Liveness check |
| `POST` | `/api/books/upload` | Queue PDF upload; returns `202` |
| `GET` | `/api/books/:bookId/ingestion` | Read progress or clear job error |
| `GET` | `/api/books/:bookId/pages` | Paginated extracted pages |
| `GET` | `/api/books/:bookId/chunks` | Paginated chunks and page ranges |
| `GET` | `/api/books/:bookId/summaries` | Paginated stored summaries |
| `POST` | `/api/chat` | Retrieve context and generate a grounded answer |
| `GET` | `/api/chat/:sessionId` | Read saved conversation messages |
| `GET` | `/api/chat/:messageId/retrieval` | Inspect saved answer sources |

Error responses have `{ "error": { "code": "...", "message": "..." } }`.
Questions require a ready book and are limited to 4,000 characters.

## Data model

- `books`, `book_pages`, `book_chunks`, `ingestion_jobs`
- `chapter_summaries` with page bounds
- `chat_sessions`, `chat_messages`, `message_retrievals`
- `usage_events`

Vectors are 768-dimensional. Retrieval rows reference either a chunk or a
stored summary. Cost is zero unless Gemini per-million-token rates are
configured; when provider token usage is unavailable, input token counts are
estimated from text length.

## Configuration and tests

See `.env.example` and [README.md](./README.md) for variable defaults,
commands, and request examples. Unit tests mock Gemini and PostgreSQL; a
separate DB/API-key smoke test is required to validate a deployed environment.
