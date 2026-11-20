import { describe, expect, it } from 'vitest';
import { chunkPages, preprocessPages } from './chunk.service.js';

describe('PDF text preprocessing and chunking', () => {
  it('removes repeated page furniture and joins broken hyphenated words', () => {
    const pages = preprocessPages([
      { page_number: 1, content: 'HEADER\ninter-\nnational habits\nFOOTER' },
      { page_number: 2, content: 'HEADER\ncompound over time\nFOOTER' },
    ]);

    expect(pages[0].content).toBe('international habits');
    expect(pages[1].content).toBe('compound over time');
  });

  it('creates overlapping chunks with source page ranges', () => {
    const pages = [
      { page_number: 4, content: Array(250).fill('first').join(' ') },
      { page_number: 5, content: Array(250).fill('second').join(' ') },
    ];

    const chunks = chunkPages(pages);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].page_start).toBe(4);
    expect(chunks.at(-1).page_end).toBe(5);
    expect(chunks[0].content).toContain('first');
    expect(chunks[1].content.split(' ').some(word => chunks[0].content.split(' ').includes(word)))
      .toBe(true);
    expect(chunks.map(chunk => chunk.chunk_index)).toEqual(chunks.map((_, index) => index));
  });
});
