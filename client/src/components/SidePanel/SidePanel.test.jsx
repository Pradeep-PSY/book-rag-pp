import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SidePanel } from './SidePanel.jsx';

const book = {
  id: 'book-1',
  title: 'The Art of Reading',
  filename: 'reading.pdf',
  total_pages: 100,
  status: 'ready',
  page_count: 100,
  chunk_count: 10,
  summary_count: 4,
};

function renderPanel(overrides = {}) {
  const props = {
    bookId: book.id,
    book,
    ingestion: { stage: 'completed', progress: 100 },
    open: true,
    activeTab: 'info',
    onTabChange: vi.fn(),
    onToggle: vi.fn(),
    selectedPage: null,
    onReindex: vi.fn(),
    sourcesMessageId: null,
    retrievals: [],
    sourcesLoading: false,
    sourcesError: null,
    onRetrySources: vi.fn(),
    ...overrides,
  };
  return { ...render(<SidePanel {...props} />), props };
}

describe('SidePanel', () => {
  it('exposes accessible tabs and collapses on request', () => {
    const { props } = renderPanel();

    expect(screen.getByRole('tablist', { name: 'Book details tabs' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Book info' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: 'Pages' }));
    expect(props.onTabChange).toHaveBeenCalledWith('pages');
    fireEvent.click(screen.getByRole('button', { name: 'Collapse book panel' }));
    expect(props.onToggle).toHaveBeenCalledWith(false);
  });

  it('closes on Escape and can be reopened', () => {
    const { rerender, props } = renderPanel();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(props.onToggle).toHaveBeenCalledWith(false);

    rerender(<SidePanel {...props} open={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open book panel' }));
    expect(props.onToggle).toHaveBeenCalledWith(true);
  });

  it('supports arrow-key navigation between tabs', () => {
    const { props } = renderPanel();

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Book info' }), { key: 'ArrowRight' });

    expect(props.onTabChange).toHaveBeenCalledWith('pages');
    expect(screen.getByRole('tab', { name: 'Pages' })).toHaveFocus();
  });
});
