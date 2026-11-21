import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BookUploader } from './BookUploader.jsx';

function renderUploader(props = {}) {
  return render(
    <BookUploader
      open
      uploading={false}
      progress={0}
      error={null}
      onClose={vi.fn()}
      onUpload={vi.fn().mockResolvedValue(true)}
      {...props}
    />,
  );
}

describe('BookUploader', () => {
  it('opens an accessible PDF picker dialog and returns focus on Escape', () => {
    const onClose = vi.fn();
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    renderUploader({ onClose });

    expect(screen.getByRole('dialog', { name: 'Upload a PDF book' })).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByLabelText('Choose a PDF file')).not.toHaveAttribute('multiple');
    expect(screen.getByLabelText('Choose a PDF file')).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(onClose).toHaveBeenCalledOnce();
    expect(trigger).toHaveFocus();
    trigger.remove();
  });

  it('validates files before calling the upload handler', async () => {
    const onUpload = vi.fn();
    renderUploader({ onUpload });
    const fileInput = screen.getByLabelText('Choose a PDF file');
    fireEvent.change(fileInput, {
      target: { files: [new File(['bad'], 'notes.txt', { type: 'text/plain' })] },
    });

    expect(screen.getByText(/\.pdf extension/i)).toBeInTheDocument();
    expect(onUpload).not.toHaveBeenCalled();
  });

  it('traps Tab navigation within the open modal', () => {
    renderUploader();
    const dialog = screen.getByRole('dialog', { name: 'Upload a PDF book' });
    const controls = dialog.querySelectorAll('button, input');
    const lastControl = controls[controls.length - 1];
    lastControl.focus();

    fireEvent.keyDown(lastControl, { key: 'Tab' });

    expect(controls[0]).toHaveFocus();
  });
});
