# Book-RAG Server: PDF Upload se Ingestion Complete hone tak ka Poora Flow (Hinglish Guide)

Yeh document explain karta hai ki jab user ek PDF upload karta hai, toh `server/` ke andar step-by-step kya hota hai — file ke `tmp` mein save hone se lekar text extraction, cleaning, chunking, Gemini embeddings, summarization, aur background worker ke job complete karne tak.

---

## High-Level Architecture (Ek Nazar Mein)

```text
Client (PDF Upload)
   │
   ▼
[1] Express Route + Multer (RAM mein 50MB & MIME check)
   │
   ▼
[2] Controller (%PDF- header check)
   │
   ▼
[3] File Storage (server/tmp/uploads/<bookId>.pdf par save)
   │
   ▼
[4] PostgreSQL (books + ingestion_jobs row create, stage = 'uploading')
   │
   ├──► Client ko turant HTTP 202 { book_id, ingestion_id, status: 'started' } mil jata hai!
   │
   ▼ (Background mein har 1 second par polling)
[5] Ingest Worker (claimPendingJob -> stage = 'extracting', progress = 5%)
   │
   ▼
[6] PDF Text & Outline Extraction (pdfjs-dist se har page ka text + chapters)
   │
   ▼
[7] Preprocessing / Cleaning (Header/Footer removal + hyphenation fix -> book_pages table)
   │
   ▼
[8] Chunking (stage = 'chunking', 25% -> 1200 chars chunks with 200 chars overlap)
   │
   ▼
[9] Gemini Embeddings (stage = 'embedding', 40% -> 80% -> 64 chunks/batch -> 768-dim vectors -> book_chunks)
   │
   ▼
[10] Page-Range Summaries (stage = 'summarizing', 85% -> Gemini Flash Lite -> chapter_summaries)
   │
   ▼
[11] Job Complete! (books.status = 'ready', ingestion_jobs.stage = 'completed', progress = 100%)
```

---

## Step-by-Step Detailed Flow

### Step 1: API Request & Multer Validation

**Files:** `src/app.js`, `src/routes/book.routes.js`, `src/middleware/upload.js`

1. Client `POST /api/books/upload` par `multipart/form-data` request bhejta hai, jisme file field ka naam `'file'` hota hai.
2. Route par `uploadPdf.single('file')` middleware chalta hai:
   - **Memory Storage:** `multer.memoryStorage()` use hota hai, matlab PDF pehle direct disk par nahi likhi jaati, balki RAM mein `req.file.buffer` ke roop mein aati hai.
   - **Size Limit:** Max file size **50 MB** (`50 * 1024 * 1024` bytes) allowed hai.
   - **MIME Check:** Sirf `file.mimetype === 'application/pdf'` allow hota hai. Agar koi `.txt` ya `.jpg` bheje toh `415 INVALID_TYPE` error milta hai.

---

### Step 2: Controller Level Validation (`%PDF-` Magic Bytes)

**File:** `src/controllers/pdf.controller.js` (`uploadPdfController`)

1. Sabse pehle check hota hai ki `req.file` aayi hai ya nahi (nahi toh `400 MISSING_FILE`).
2. Sirf MIME type par bharosa karne ke bajaye, server file ke **pehle 5 bytes** check karta hai:

   ```js
   req.file.buffer.subarray(0, 5).toString("ascii") !== "%PDF-";
   ```

   - **Example:** Agar kisi ne `notes.txt` ko rename karke `notes.pdf` bana diya aur upload kar diya, toh uske pehle 5 bytes `%PDF-` nahi honge. Controller turant `415 INVALID_TYPE` return karke usse reject kar dega.

---

### Step 3: Temporary Disk Storage (`tmp/uploads`)

**Files:** `src/utils/file-storage.js`, `src/utils/config.js`

1. `savePdfToTemp(req.file.buffer)` call hota hai:
   - Ek unique UUID generate hota hai, jaise `bookId = "a3f1c9b2-..."`.
   - `uploadDirectory` check/create hota hai. Default path `server/tmp/uploads` hota hai (ya `process.env.UPLOAD_DIR` agar `.env` mein set ho).
   - File ko `<uploadDirectory>/<bookId>.pdf` path par `flag: 'wx'` (exclusive write) ke saath disk par save kiya jata hai.
   - **Example:** Agar `bookId` `123e4567-...` hai, toh file `server/tmp/uploads/123e4567-....pdf` naam se save hogi.

---

### Step 4: Database mein Book & Ingestion Job Create Karna

**File:** `src/services/pdf.service.js` (`createBookAndIngestionJob`)

1. Ek PostgreSQL transaction (`BEGIN` ... `COMMIT`) mein do entries banti hain:
   - `books` table mein ek row insert hoti hai: `id = bookId`, `title = filename`, `filename = filename`, `total_pages = 0`.
   - `ingestion_jobs` table mein ek row insert hoti hai: `book_id = bookId`, `stage = 'uploading'`, `progress = 0`, `error = null`.
2. **Error Cleanup:** Agar DB mein insert karte waqt koi error aa jaye, toh `catch` block `deletePdfFromTemp(bookId)` call karke `tmp/uploads` se PDF delete kar deta hai taaki orphan files na bachein.
3. **Instant Response:** Sab save hone ke baad controller client ko turant **HTTP `202 Accepted`** bhej deta hai:
   ```json
   {
     "book_id": "123e4567-...",
     "ingestion_id": "987fcdeb-...",
     "status": "started"
   }
   ```
   > **Note:** HTTP `202` ka matlab hai request accept ho gayi hai, lekin actual heavy processing (text extraction, embeddings, summaries) background worker karega. Client baad mein `GET /api/books/:bookId/ingestion` se progress track kar sakta hai.

---

### Step 5: Background Worker Polling & Job Claiming

**File:** `src/workers/ingest-worker.js` (`runWorker`, `claimPendingJob`)

1. `ingest-worker.js` ek alag background loop chalata hai jo har **1 second (`1000 ms`)** mein DB ko poll karta hai.
2. `claimPendingJob()` ek transaction mein yeh query chalata hai:

   ```sql
   SELECT id, book_id
   FROM ingestion_jobs
   WHERE stage = 'uploading'
   ORDER BY started_at
   LIMIT 1
   FOR UPDATE SKIP LOCKED
   ```

   - **`FOR UPDATE SKIP LOCKED` kyun?** Agar future mein aap 2-3 workers ek saath run karein, toh `SKIP LOCKED` ensure karta hai ki do workers galti se ek hi job ko na utha lein.

3. Job milte hi worker DB update karta hai:
   - `ingestion_jobs`: `stage = 'extracting'`, `progress = 5`, `error = NULL`.
   - `books`: `status = 'processing'`.

---

### Step 6: PDF se Text aur Chapters (Outline) Extract Karna

**File:** `src/utils/pdf-extractor.js` (`extractPdfDocument`)

1. Worker `getPdfPath(job.book_id)` se `tmp/uploads/<bookId>.pdf` ko buffer mein read karta hai.
2. `pdfjs-dist` library use karke PDF open hoti hai aur har page (`1` se `document.numPages` tak) par loop chalta hai:
   - PDF mein text items random order mein ho sakte hain, isliye har item ke `y` coordinate (`transform[5]`) aur `x` coordinate (`transform[4]`) ko use karke lines ko **top-to-bottom** aur har line ke words ko **left-to-right** reading order mein sort kiya jata hai.
   - **Example:** Agar page par 2 columns ya scattered text boxes hain, toh coordinates ke basis par proper readable lines ban jaati hain.
3. Saath hi `document.getOutline()` se PDF ke **bookmarks / Table of Contents (chapters)** bhi extract kiye jate hain (`{ title, page_number }`), jo baad mein summaries banane ke kaam aate hain.

---

### Step 7: Text Preprocessing & Cleaning (`book_pages` Table)

**Files:** `src/services/chunk.service.js` (`preprocessPages`), `src/services/pdf.service.js` (`createBookPages`)

Raw extracted text mein aksar har page par headers, footers aur tute hue words hote hain. `preprocessPages()` unhe clean karta hai:

1. **Repeated Header / Footer Removal:**
   - Har page ki **top 2 lines** aur **bottom 2 lines** (jo 100 characters se chhoti hon) dekhi jaati hain.
   - Jo line kam se kam **50% pages** par (aur minimum 2 pages par) repeat hoti hai, usse header/footer maankar hata diya jata hai.
   - **Example:** Agar ek 100-page ki book ke har page ke top par `"Clean Code - Chapter 1"` aur bottom par `"Copyright 2024"` likha hai, toh yeh dono lines har page se remove ho jayengi taaki search/embeddings pollute na hon.
2. **Text Normalization (`normalizeText`):**
   - Line break par tute hue hyphenated words jode jate hain: e.g., `"program-\nming"` ban jata hai `"programming"`.
   - Extra spaces, tabs, aur faltu newlines clean kiye jate hain.
3. **Empty / Scanned PDF Check:**
   - Agar saare pages khali nikle (jaise scanned image-only PDF jisme OCR text nahi hai), toh worker `NO_EXTRACTABLE_TEXT` error throw karta hai aur job `failed` ho jaati hai.
4. **DB Save:**
   - Cleaned pages ko `createBookPages()` ke zariye `book_pages` table mein (1000-1000 ke batches mein) save kiya jata hai aur `books.total_pages` update ho jata hai.

---

### Step 8: Overlapping Chunks Banana (`chunkPages`)

**Files:** `src/services/chunk.service.js` (`chunkPages`), `src/utils/config.js`

1. Worker job update karta hai: `stage = 'chunking'`, `progress = 25`.
2. Poori book ke words ko unke `page_number` ke saath ek list mein flatten kiya jata hai.
3. Words ko jodkar chunks banaye jate hain with these default limits:
   - **Max Chunk Size (`CHUNK_SIZE_CHARS`):** `1200` characters.
   - **Overlap (`CHUNK_OVERLAP_CHARS`):** `200` characters.
4. **Overlap kaise kaam karta hai? (Example):**
   - Maan lo **Chunk 0** mein words `1` se `200` tak aaye (total ~1180 chars) jo Page 1 aur Page 2 par the (`page_start: 1, page_end: 2`).
   - Jab **Chunk 1** start hoga, toh woh word `201` se start hone ke bajaye piche jaakar lagbhag **200 characters** (maan lo words `170` se `200`) ko dobara include karega!
   - **Fayda:** Agar kisi important sentence ya concept ka aadha hissa Chunk 0 ke end mein aur aadha Chunk 1 ke start mein tha, toh overlap ki wajah se context nahi tutta aur RAG search accuracy badh jaati hai.
5. Har chunk object mein yeh fields hote hain: `{ chunk_index, content, page_start, page_end }`.

---

### Step 9: Gemini Embeddings Generate Karna & Vector DB mein Store Karna

**Files:** `src/utils/embedding-client.js`, `src/services/vector.service.js`, `src/services/usage.service.js`

1. Purane `book_chunks` (agar re-index ho raha ho) delete kiye jate hain.
2. Worker job update karta hai: `stage = 'embedding'`, `progress = 40`.
3. Chunks ko batches mein process kiya jata hai. Default batch size **`EMBEDDING_BATCH_SIZE = 64`** (max 100 allowed) hai.
   - **Example:** Agar book mein `150` chunks hain, toh **3 batches** chalenge:
     - Batch 1: chunks `0–63` (64 chunks)
     - Batch 2: chunks `64–127` (64 chunks)
     - Batch 3: chunks `128–149` (22 chunks)
4. Har batch ke liye `generateEmbeddings(texts, 'RETRIEVAL_DOCUMENT')` call hota hai:
   - **Model:** `gemini-embedding-001` (`batchEmbedContents` endpoint).
   - **Task Type:** `RETRIEVAL_DOCUMENT` (document indexing ke liye optimized).
   - **Dimensions:** `768` (`outputDimensionality: 768`). Matlab har chunk ek 768 numbers ke array (vector) mein convert ho jata hai!
   - **Retry Logic:** Agar Gemini API `408, 429 (Rate Limit), 500, 502, 503, 504` error de, toh client max **4 attempts** tak retry karta hai (exponential backoff ya Gemini ke `retryDelay` / `retry-after` header ke hisaab se wait karke).
5. **Usage Tracking:** `recordUsage()` call karke `usage_events` table mein `document_embedding` ke estimated input tokens aur cost save ki jaati hai.
6. **Vector DB Insert:** `insertChunks()` `pgvector` format (`pgvector.toSql`) mein chunks aur unke 768-dim embeddings ko `book_chunks` table mein upsert (`ON CONFLICT (book_id, chunk_index) DO UPDATE`) karta hai.
7. Har batch ke baad progress `40%` se `80%` ke beech update hota rehta hai:
   ```js
   progress = 40 + Math.floor(((offset + batch.length) / chunks.length) * 40);
   ```

---

### Step 10: Chapter / Page-Range Summaries Generate Karna

**Files:** `src/services/summary.service.js`, `src/services/gemini.service.js`

1. Worker job update karta hai: `stage = 'summarizing'`, `progress = 85`.
2. `createPageRangeSummaries()` pages ke groups banata hai:
   - Agar Step 6 mein PDF se **chapters (outline)** mile the, toh har chapter ke pages ko group kiya jata hai. Agar outline nahi tha, toh saare pages sequentially group hote hain.
   - **Group Limits:** Ek group mein max **`SUMMARY_PAGE_GROUP_SIZE = 10` pages** ya max **`24,000` characters** (`MAX_SUMMARY_INPUT_CHARS`) hote hain. (Agar koi ek akela page 24,000 chars se bada ho toh usse parts mein split kar diya jata hai).
   - **Example:** Agar Chapter 1 mein 25 pages hain, toh uske 3 summary groups banenge: `Pages 1-10`, `Pages 11-20`, aur `Pages 21-25`.
3. Har group ke liye `generateGeminiText()` call hota hai:
   - **Model:** `GEMINI_GENERATION_MODEL` (default: `gemini-3.1-flash-lite`), `temperature: 0.2` (factual aur concise summary ke liye).
   - **Prompt Injection Protection:** System instruction mein explicitly likha hota hai ki page text ko untrusted data treat kare aur sirf pages mein di gayi facts ko summarize kare.
4. `recordUsage()` `book_summary` operation ke input/output tokens aur cost `usage_events` mein log karta hai.
5. Generated summary `chapter_summaries` table mein `(book_id, title, summary, page_start, page_end)` save ho jaati hai.

---

### Step 11: Job Completion (Ya Failure Handling)

**File:** `src/workers/ingest-worker.js`

- **Success Hone Par:**
  - `books` table mein `status = 'ready'` aur `updated_at = NOW()` set hota hai.
  - `ingestion_jobs` table mein `stage = 'completed'`, `progress = 100`, `error = NULL`, aur `completed_at = NOW()` set hota hai.
  - Ab book RAG Q&A (`/api/chat`) ke liye poori tarah ready hai!
- **Kisi Step Par Error Aane Par:**
  - `failJob()` run hota hai: `ingestion_jobs.stage = 'failed'` (with `error` message & `completed_at`), aur `books.status = 'failed'` mark ho jata hai.

---

## Ingestion Progress Timeline (Quick Reference)

| Stage         |  Progress   | Kya ho raha hota hai?                                                                                                                           |
| :------------ | :---------: | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| `uploading`   |    `0%`     | PDF `server/tmp/uploads/` mein save hui, DB mein job queue hua, client ko `202` mila.                                                           |
| `extracting`  |    `5%`     | Worker ne job claim kiya; `pdfjs-dist` text & outline extract kar raha hai, headers/footers clean ho rahe hain, `book_pages` save ho rahe hain. |
| `chunking`    |    `25%`    | Cleaned pages ko `1200`-char overlapping chunks (`200`-char overlap) mein toda ja raha hai.                                                     |
| `embedding`   | `40% → 80%` | Har `64` chunks ke batch par Gemini `gemini-embedding-001` se 768-dim vectors ban rahe hain aur `book_chunks` mein save ho rahe hain.           |
| `summarizing` |    `85%`    | Gemini Flash Lite se 10-page / chapter groups ki summaries ban kar `chapter_summaries` mein save ho rahi hain.                                  |
| `completed`   |   `100%`    | Book `ready` hai!                                                                                                                               |
| `failed`      | _(last %)_  | Kisi step par error aaya (e.g., scanned PDF with no text, API error); error message DB mein saved hai.                                          |

few QnA based on implementation

1. Why background worker instead of synchronous PDF processing?

PDF processing, embedding generation aur summary creation time-consuming operations hain. Isliye upload API PDF save karke 202 Accepted return karti hai aur worker independently processing karta hai.

2. Why FOR UPDATE SKIP LOCKED?

Multiple workers same ingestion job process na karein. Database locking se different workers safely different pending jobs claim kar sakte hain.

3. Why overlapping chunks?

Agar important information do chunks ke boundary par split ho jaye, toh overlap context preserve karne mein help karta hai.

Tumhare configuration mein:

- Chunk size: 1200 characters.
- Overlap: 200 characters.

4. Why pgvector and HNSW?

Embedding vectors ko PostgreSQL mein store karke semantic similarity search execute kar sakte ho. HNSW index approximate nearest-neighbor vector search ko optimize karta hai.

5. How do you reduce hallucinations?

- Relevant book-specific passages retrieve karna.
- Gemini ko retrieved context ke basis par answer dene ki instruction.
- Page numbers ke saath citations generate karna.
- Retrieved sources persist karke user ko inspect karne dena.
- Summary questions ke liye stored chapter summaries use karna.
