import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getChunks: vi.fn() }));
vi.mock('../../services/api.js', () => ({ getChunks: mocks.getChunks }));

import { ChunksTab } from './ChunksTab.jsx';

describe('ChunksTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getChunks.mockResolvedValue({
      chunks: [{
        id: 'chunk-1',
        chunk_index: 2,
        page_start: 4,
        page_end: 6,
        content: 'An indexed passage.',
      }],
      pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
    });
  });

  it('shows chunk content, page boundaries, and pagination', async () => {
    render(<ChunksTab bookId="book-1" />);

    expect(await screen.findByText('An indexed passage.')).toBeInTheDocument();
    expect(screen.getByText('Chunk 3')).toBeInTheDocument();
    expect(screen.getByText('Pages 4–6')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  });
});
