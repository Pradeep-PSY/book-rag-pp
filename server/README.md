# book-rag Server

Express API for uploading PDF books, extracting and indexing their text, and
answering book-scoped questions using Gemini and PostgreSQL/pgvector.

## Requirements

- Node.js 20 or later (Node 24 recommended)
- PostgreSQL 16 with the pgvector extension (the included Compose service uses
  `pgvector/pgvector:pg16`)
- A Gemini API key with access to `gemini-embedding-001` and the configured
  generation model

## Configuration

Copy `.env.example` to `.env` in `server/`, then set `GEMINI_API_KEY`. The
checked-in Compose file maps PostgreSQL host port `5431` to container port
`5432`.

| Variable                                           |                 Default | Purpose                                                  |
| -------------------------------------------------- | ----------------------: | -------------------------------------------------------- |
| `PORT`                                             |                  `3000` | Express listen port                                      |
| `DATABASE_URL`                                     |                       — | PostgreSQL connection string; required                   |
| `DATABASE_SSL`                                     |               automatic | Set `true` or `false` to override SSL detection          |
| `NODE_ENV`                                         |                       — | Production enables SSL for non-local DB hosts            |
| `GEMINI_API_KEY`                                   |                       — | Required for embeddings and answer/summary generation    |
| `GEMINI_GENERATION_MODEL`                          | `gemini-3.1-flash-lite` | Gemini generation model                                  |
| `UPLOAD_DIR`                                       |         `./tmp/uploads` | Local PDF storage; API and worker must share it          |
| `CHUNK_SIZE_CHARS`                                 |                  `1200` | Maximum chunk size, measured in characters               |
| `CHUNK_OVERLAP_CHARS`                              |                   `200` | Character overlap between adjacent chunks                |
| `EMBEDDING_BATCH_SIZE`                             |                    `64` | Embeddings per Gemini batch request (maximum 100)        |
| `RETRIEVAL_TOP_K`                                  |                     `6` | Maximum chunks retrieved per question (valid range 1–50) |
| `SUMMARY_PAGE_GROUP_SIZE`                          |                    `10` | Maximum pages grouped into each stored summary           |
| `GEMINI_EMBEDDING_COST_PER_MILLION_TOKENS`         |                     `0` | Optional cost rate for embedding usage events            |
| `GEMINI_GENERATION_INPUT_COST_PER_MILLION_TOKENS`  |                     `0` | Optional generation input cost rate                      |
| `GEMINI_GENERATION_OUTPUT_COST_PER_MILLION_TOKENS` |                     `0` | Optional generation output cost rate                     |

When cost rates are not configured, token usage is still recorded but cost is
zero. Embedding token counts are estimated from input text length when Gemini
does not return token usage metadata.

## Run locally

From the repository root, start PostgreSQL:

```bash
docker compose up -d postgres
```


### Restore the bundled database backup

After the PostgreSQL container is running, restore the root-level `backup.dump`
from the repository root:

```bash
docker compose exec -T postgres pg_restore \
  -U bookrag \
  -d bookrag \
  --no-owner \
  --no-privileges < backup.dump
```

The dump includes the database schema and data. Use this on a fresh Compose
database volume. To replace existing local data, add `--clean --if-exists` to
the command; this removes existing database objects before restoring.

Verify the restored tables:

```bash
docker compose exec -T postgres psql -U bookrag -d bookrag -c "\dt"
```

In the `server/` directory:

```bash
npm install
npm run build
cp -n .env.example .env
# Set GEMINI_API_KEY in .env
# Run this only when you did not restore backup.dump.
npm run migrate
npm run dev
```

The server runs directly on Node.js, so `npm run build` checks the API and
worker entry points for syntax errors without generating build artifacts.

In a second terminal, from `server/`, start the ingestion worker:

```bash
npm run worker
```

The worker is a separate process from Express. Both processes must use the same
database and `UPLOAD_DIR`. If the worker is stopped, uploaded jobs remain in
`uploading` until it starts again.

## Ingestion and RAG pipeline

1. `POST /api/books/upload` accepts a multipart `file`. Multer checks the
   `application/pdf` MIME type and the 50 MB limit; the route also checks the
   `%PDF-` file signature.
2. The PDF is written to `UPLOAD_DIR/<book-id>.pdf`. The book row and initial
   `ingestion_jobs` row are created atomically, and the API returns `202`.
3. The worker claims queued jobs safely across worker instances, extracts
   text from every page with `pdfjs-dist`, removes repeated boundary
   headers/footers, dehyphenates line breaks, normalizes whitespace, and stores
   text and character counts in `book_pages`.
4. Image-only/scanned PDFs (or PDFs with no remaining extractable text) fail
   with `NO_EXTRACTABLE_TEXT`; corrupt PDFs fail with an `INVALID_PDF` message.
   OCR is not provided.
5. Text is split into overlapping chunks using `CHUNK_SIZE_CHARS` and
   `CHUNK_OVERLAP_CHARS`. Each chunk keeps its `page_start` and `page_end`.
6. Chunks are embedded in batches with Gemini `gemini-embedding-001`,
   `RETRIEVAL_DOCUMENT`, and 768 dimensions. Transient API failures retry with
   exponential backoff. Vectors are stored in pgvector and embedding usage is
   recorded.
7. Gemini creates stored summaries in bounded page groups. PDF outline
   bookmarks are used as chapter boundaries when present; PDFs without
   bookmarks receive page-range summaries. On success the book status is
   `ready` and the job is `completed`.
8. Chat uses `RETRIEVAL_QUERY` with the same embedding model, searches only
   the selected book using cosine similarity, and passes the top-K passages
   with page labels to Gemini. Summary-style questions use the stored
   page-range summaries. User/assistant messages, sources, and usage events
   are saved; response context includes page ranges for citations.

### Job status

Poll `GET /api/books/{bookId}/ingestion` after upload. Stages include
`uploading`, `extracting`, `chunking`, `embedding`, `summarizing`, `completed`,
and `failed`. The response contains an error message for failed jobs.

## API examples

Upload:

```bash
curl -X POST http://localhost:3000/api/books/upload \
  -F "file=@/path/to/book.pdf"
```

Ask a question after the book status becomes `ready`:

```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"book_id":"<book-id>","question":"Why are small habits more effective?"}'
```

The response includes `session_id`, `message_id`, answer text, retrieved
context, citations, and usage. Continue a conversation by passing the returned
`session_id`. Inspect saved sources with
`GET /api/chat/{messageId}/retrieval`, and read conversation messages with
`GET /api/chat/{sessionId}`.

Other routes:

- `GET /health`
- `GET /api/books/{bookId}/ingestion`
- `GET /api/books/{bookId}/pages`
- `GET /api/books/{bookId}/chunks`
- `GET /api/books/{bookId}/summaries`

## Database migrations

Run `npm run migrate` after setting `DATABASE_URL`. Migrations are ordered and
recorded in `schema_migrations`, so rerunning the command only applies new
migrations. The migration role must be allowed to install/use `vector` and
`pgcrypto`.

## Tests

Run unit and mocked-pipeline tests with:

```bash
npm test
```

The tests cover PDF text extraction, preprocessing/chunking, Gemini embedding
batch requests and retry behavior, and worker stage orchestration. They mock
Gemini and PostgreSQL; run a local DB and use a test Gemini key for a real
end-to-end upload/chat smoke test.
