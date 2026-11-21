import { useCallback, useEffect, useRef, useState } from 'react';
import { validatePdfSelection } from '../utils/uploadValidation.js';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

export function BookUploader({
  open,
  uploading,
  progress,
  error,
  onClose,
  onUpload,
}) {
  const [file, setFile] = useState(null);
  const [validationError, setValidationError] = useState(null);
  const dialogRef = useRef(null);
  const fileInputRef = useRef(null);
  const returnFocusRef = useRef(null);

  const close = useCallback(() => {
    onClose();
    returnFocusRef.current?.focus?.();
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    const dialog = dialogRef.current;
    returnFocusRef.current = previousFocus;
    fileInputRef.current?.focus();
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const controls = [...dialog.querySelectorAll(FOCUSABLE)]
        .filter(control => !control.hasAttribute('hidden'));
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    dialog?.addEventListener('keydown', handleKeyDown);

    return () => {
      dialog?.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [open, close]);

  if (!open) return null;

  const acceptFiles = files => {
    const selectionError = validatePdfSelection(files);
    setValidationError(selectionError);
    setFile(selectionError || !files?.length ? null : files[0]);
  };

  const submit = async event => {
    event.preventDefault();
    if (!file || validatePdfSelection([file])) return;
    const uploaded = await onUpload(file);
    if (uploaded) {
      setFile(null);
      onClose();
    }
  };

  const onDrop = event => {
    event.preventDefault();
    acceptFiles(event.dataTransfer.files);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
      <section
        aria-labelledby="upload-dialog-title"
        aria-modal="true"
        className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900 sm:p-7"
        ref={dialogRef}
        role="dialog"
        aria-label="Upload a PDF book"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100" id="upload-dialog-title">
              Upload a PDF book
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              One PDF file, up to 50 MiB.
            </p>
          </div>
          <button
            aria-label="Close upload dialog"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800"
            onClick={close}
            type="button"
          >
            Close
          </button>
        </div>
        <form className="mt-6" onSubmit={submit}>
          <div
            className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-7 text-center dark:border-slate-700 dark:bg-slate-950"
            onDragOver={event => event.preventDefault()}
            onDrop={onDrop}
            role="group"
            aria-label="PDF file drop zone"
          >
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Drag and drop a PDF here
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">or</p>
            <label
              className="mt-4 inline-flex cursor-pointer rounded-lg border border-accent-600 px-4 py-2 text-sm font-semibold text-accent-700 hover:bg-accent-50 dark:text-accent-100 dark:hover:bg-slate-800"
              htmlFor="book-pdf-file"
            >
              Choose a PDF file
            </label>
            <input
              accept=".pdf,application/pdf"
              aria-label="Choose a PDF file"
              className="sr-only"
              id="book-pdf-file"
              onChange={event => acceptFiles(event.target.files)}
              ref={fileInputRef}
              type="file"
            />
            {file && (
              <p className="mt-4 break-all text-sm text-slate-700 dark:text-slate-200">
                {file.name} · {(file.size / (1024 * 1024)).toFixed(2)} MiB
              </p>
            )}
          </div>
          {(validationError || error) && (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-900 dark:bg-red-950/60 dark:text-red-100" role="alert">
              {validationError || error}
            </p>
          )}
          {uploading && (
            <div className="mt-4" role="status" aria-label="Uploading PDF">
              <div className="flex justify-between text-sm font-medium text-slate-700 dark:text-slate-200">
                <span>Uploading</span>
                <span>{progress}%</span>
              </div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
                role="progressbar"
                aria-label={`Upload progress ${progress}%`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <div
                  className="h-full rounded-full bg-accent-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
          <div className="mt-6 flex justify-end">
            <button
              className="rounded-xl bg-accent-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-700 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!file || Boolean(validationError) || uploading}
              type="submit"
            >
              {uploading ? 'Uploading…' : 'Upload PDF'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
