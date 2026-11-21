import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BookInfoTab } from './BookInfoTab.jsx';

const book = {
  id: 'book-1',
  title: 'The Art of Reading',
  filename: 'reading.pdf',
  total_pages: 238,
  page_count: 238,
  chunk_count: 42,
  summary_count: 8,
  status: 'ready',
};

describe('BookInfoTab', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows book metadata and ingestion progress', () => {
    render(
      <BookInfoTab
        book={book}
        ingestion={{ stage: 'embedding', progress: 45 }}
        onReindex={vi.fn()}
      />,
    );

    expect(screen.getByText('reading.pdf')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('Embedding 45%')).toBeInTheDocument();
  });

  it('confirms before requesting reindex', () => {
    const onReindex = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { rerender } = render(<BookInfoTab book={book} onReindex={onReindex} />);

    fireEvent.click(screen.getByRole('button', { name: 'Reindex' }));
    expect(window.confirm).toHaveBeenCalled();
    expect(onReindex).not.toHaveBeenCalled();

    window.confirm.mockReturnValue(true);
    rerender(<BookInfoTab book={book} onReindex={onReindex} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reindex' }));
    expect(onReindex).toHaveBeenCalledOnce();
  });
});
