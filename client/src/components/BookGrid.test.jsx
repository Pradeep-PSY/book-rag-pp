import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BookGrid } from './BookGrid.jsx';

const books = [
  {
    id: 'ready-book',
    title: 'The Art of Reading',
    status: 'ready',
    total_pages: 238,
    created_at: '2026-11-12T10:00:00.000Z',
  },
  {
    id: 'active-book',
    title: 'Still Processing',
    status: 'processing',
    total_pages: 100,
    ingestion: { stage: 'embedding', progress: 45 },
  },
  {
    id: 'failed-book',
    title: 'Unavailable',
    status: 'failed',
  },
];

describe('BookGrid', () => {
  it('shows available, processing, and failed states with fallback metadata', () => {
    render(
      <MemoryRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
        <BookGrid books={books} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Available')).toBeInTheDocument();
    expect(screen.getByText('Embedding 45%')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText(/238 pages · added 12 Nov/i)).toBeInTheDocument();
  });

  it('keeps processing book cards navigable', () => {
    render(
      <MemoryRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
        <BookGrid books={books} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /Still Processing/i })).toHaveAttribute(
      'href',
      '/books/active-book',
    );
  });
});
