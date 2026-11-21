import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Chat } from './Chat.jsx';

function renderChat(props = {}) {
  return render(
    <Chat
      messages={[]}
      disabled={false}
      waiting={false}
      historyLoading={false}
      error={null}
      onSubmit={vi.fn().mockResolvedValue(true)}
      onCitation={vi.fn()}
      onViewSources={vi.fn()}
      {...props}
    />,
  );
}

describe('Chat composer', () => {
  it('sends on Enter but keeps Shift+Enter as a newline', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderChat({ onSubmit });
    const composer = screen.getByRole('textbox', { name: 'Ask about this book' });
    fireEvent.change(composer, { target: { value: 'A question' } });

    fireEvent.keyDown(composer, { key: 'Enter', shiftKey: true });
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.keyDown(composer, { key: 'Enter', shiftKey: false });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('A question'));
  });

  it('disables sending while waiting for the answer', () => {
    renderChat({ waiting: true });

    expect(screen.getByRole('button', { name: 'Thinking…' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Ask about this book' })).toBeDisabled();
    expect(screen.getByRole('status', { name: 'Thinking' })).toBeInTheDocument();
  });
});
