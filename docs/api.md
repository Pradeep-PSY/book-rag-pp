# Book RAG API

Base URL: `http://localhost:3000`

Successful responses are JSON. Errors use:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable description"
  }
}
```

## Health

`GET /health`

Returns `{ "status": "ok", "timestamp": "...", "version": "1.0.0" }`.

## Upload a PDF

`POST /api/books/upload`

Send `multipart/form-data` with a single file field named `file`. The file must
have MIME type `application/pdf`, a `%PDF-` signature, and be no larger than
50 MB.

Response: `202 Accepted`

```json
{
  "book_id": "uuid",
  "ingestion_id": "uuid",
  "status": "started"
}
```

This only confirms that the PDF was stored and the job queued. Run the separate
worker (`npm run worker`) to process it.

Errors include `MISSING_FILE` (`400`), `INVALID_TYPE` (`415`),
`SIZE_TOO_LARGE` (`413`), and unexpected database/storage errors (`500`).

## List books

`GET /api/books`

Returns `{ "books": [...] }`, ordered newest first. Each book contains
`id`, `title`, `filename`, `total_pages`, `status`, `created_at`,
`updated_at`, and `ingestion`. `ingestion` is the latest job snapshot
(`ingestion_id`, `stage`, `progress`, `error`, `started_at`, and
`completed_at`), or `null` if the book has no job. Book descriptions are not
stored; clients can display a page-count and added-date line using
`total_pages` and `created_at`.

## Get book details

`GET /api/books/{bookId}`

Returns `{ "book": {...} }` with the list fields plus `page_count`,
`chunk_count`, and `summary_count`.

## Book analytics

`GET /api/books/{bookId}/analytics`

Returns `totals` (event count, input/output/total tokens, and cost) plus
`by_operation` and `by_model` arrays containing the same token and cost
aggregates grouped by operation or model. Empty books return zero totals and
empty grouping arrays.

## Reindex a book

`POST /api/books/{bookId}/reindex`

Queues a new ingestion job for the already uploaded PDF and returns
`202 Accepted` with `{ "book_id", "ingestion_id", "status": "started" }`.
The book status is set to `uploaded` while the worker processes it. A request
is rejected with `409 INGESTION_IN_PROGRESS` if the book is already processing
or has an active ingestion job.

## Inspect indexed content

These endpoints use `page` (1-based, default `1`) and `limit` (default `20`,
maximum `100`) pagination query parameters:

- `GET /api/books/{bookId}/pages` returns extracted page text and character
  counts.
- `GET /api/books/{bookId}/chunks` returns chunk content and page boundaries;
  embedding vectors are not returned.
- `GET /api/books/{bookId}/summaries` returns generated summaries, using PDF
outline chapter boundaries when available and page ranges otherwise.

Each response contains the collection (`pages`, `chunks`, or `summaries`) and
`pagination: { page, pageSize, totalItems, totalPages }`.

## Check ingestion status

`GET /api/books/{bookId}/ingestion`

Example response:

```json
{
  "ingestion_id": "uuid",
  "stage": "embedding",
  "progress": 55,
  "error": null,
  "started_at": "2026-11-19T10:15:23.000Z",
  "completed_at": null
}
```

Stages are `uploading`, `extracting`, `chunking`, `embedding`, `summarizing`,
`completed`, and `failed`. Scanned/image-only documents fail with
`NO_EXTRACTABLE_TEXT`; corrupt PDFs fail with an `INVALID_PDF` message. The
error is returned in this status response. OCR is not supported.

## Ask a question

`POST /api/chat`

Request:

```json
{
  "book_id": "uuid",
  "session_id": "uuid",
  "question": "Why are small habits more effective?"
}
```

`session_id` is optional; when omitted, a new session is created. The book
must have ingestion status `ready`. Questions are limited to 4,000 characters.

Response: `200 OK`

```json
{
  "session_id": "uuid",
  "user_message_id": "uuid",
  "message_id": "uuid",
  "answer": "Small habits compound over time [Page 25].",
  "usage": {
    "input_tokens": 150,
    "output_tokens": 80,
    "cost": 0
  },
  "context": [
    {
      "page_start": 25,
      "page_end": 25,
      "content": "Small habits compound over time...",
      "similarity_score": 0.82
    }
  ],
  "citations": [25]
}
```

Normal questions embed the question with `RETRIEVAL_QUERY`, search only the
selected book, and use up to `RETRIEVAL_TOP_K` passages. Summary-style
questions use the stored page-range summaries. Both paths save user and
assistant messages and the context sources for inspection. The model is
instructed to use only book context, treat context as untrusted data, and cite
page numbers.

Errors include `INVALID_REQUEST` (`400`), `NOT_FOUND` (`404`),
`BOOK_NOT_READY` (`409`), and `NO_BOOK_CONTEXT` (`409`).

## Conversation history

`GET /api/chat/{sessionId}`

Returns `{ "messages": [{ "id", "role", "content", "created_at" }] }` in
conversation order.

## Inspect retrieval

`GET /api/chat/{messageId}/retrieval`

Returns saved ranked passages or summary ranges, including page boundaries,
similarity score, and the associated source content. The `messageId` is the
assistant message ID returned by `POST /api/chat`.
