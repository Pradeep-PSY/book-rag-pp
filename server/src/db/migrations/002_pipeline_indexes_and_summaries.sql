ALTER TABLE chapter_summaries
  ADD COLUMN IF NOT EXISTS page_start INT,
  ADD COLUMN IF NOT EXISTS page_end INT;

ALTER TABLE message_retrievals
  ALTER COLUMN chunk_id DROP NOT NULL;

ALTER TABLE message_retrievals
  ADD COLUMN IF NOT EXISTS summary_id UUID REFERENCES chapter_summaries(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS book_chunks_book_chunk_idx
  ON book_chunks (book_id, chunk_index);

CREATE INDEX IF NOT EXISTS book_chunks_embedding_hnsw_idx
  ON book_chunks USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS message_retrievals_message_rank_idx
  ON message_retrievals (message_id, rank);

CREATE INDEX IF NOT EXISTS chapter_summaries_book_pages_idx
  ON chapter_summaries (book_id, page_start, page_end);

CREATE INDEX IF NOT EXISTS ingestion_jobs_pending_idx
  ON ingestion_jobs (started_at)
  WHERE stage = 'uploading';
