import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getIngestion: vi.fn(),
  uploadBook: vi.fn(),
}));
vi.mock("../services/api.js", () => ({
  getIngestion: mocks.getIngestion,
  uploadBook: mocks.uploadBook,
}));

import { UploadPage } from "./UploadPage.jsx";

function renderUpload() {
  return render(
    <MemoryRouter
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
    >
      <UploadPage />
    </MemoryRouter>,
  );
}

describe("UploadPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uploads a PDF, polls ingestion, and offers chat when it completes", async () => {
    mocks.uploadBook.mockImplementation(async (_file, { onUploadProgress }) => {
      onUploadProgress({ loaded: 50, total: 100 });
      return { book_id: "book-1", ingestion_id: "job-1", status: "started" };
    });
    mocks.getIngestion.mockResolvedValue({
      stage: "completed",
      progress: 100,
      error: null,
    });
    renderUpload();

    fireEvent.click(screen.getByRole("button", { name: "Upload book" }));
    fireEvent.change(screen.getByLabelText("Choose a PDF file"), {
      target: {
        files: [
          new File(["%PDF-1.7"], "book.pdf", { type: "application/pdf" }),
        ],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Upload PDF" }));

    expect(
      await screen.findByText("Book uploaded successfully"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Chat with this book" }),
    ).toHaveAttribute("href", "/books/book-1");
    expect(mocks.uploadBook).toHaveBeenCalledWith(
      expect.any(File),
      expect.objectContaining({
        signal: expect.any(AbortSignal),
        onUploadProgress: expect.any(Function),
      }),
    );
    expect(mocks.getIngestion).toHaveBeenCalledWith(
      "book-1",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("shows readable server validation errors and keeps the modal open for retry", async () => {
    mocks.uploadBook.mockRejectedValue({
      status: 413,
      code: "SIZE_TOO_LARGE",
      message: "PDF exceeds the limit",
    });
    renderUpload();

    fireEvent.click(screen.getByRole("button", { name: "Upload book" }));
    fireEvent.change(screen.getByLabelText("Choose a PDF file"), {
      target: {
        files: [
          new File(["%PDF-1.7"], "book.pdf", { type: "application/pdf" }),
        ],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Upload PDF" }));

    expect(await screen.findByText(/50 MiB upload limit/i)).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Upload a PDF book" }),
    ).toBeInTheDocument();
  });

  it("shows the backend ingestion failure message", async () => {
    mocks.uploadBook.mockResolvedValue({
      book_id: "book-1",
      ingestion_id: "job-1",
      status: "started",
    });
    mocks.getIngestion.mockResolvedValue({
      stage: "failed",
      progress: 35,
      error: "This PDF contains no extractable text.",
    });
    renderUpload();

    fireEvent.click(screen.getByRole("button", { name: "Upload book" }));
    fireEvent.change(screen.getByLabelText("Choose a PDF file"), {
      target: {
        files: [
          new File(["%PDF-1.7"], "book.pdf", { type: "application/pdf" }),
        ],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Upload PDF" }));

    expect(
      await screen.findByText("This PDF contains no extractable text."),
    ).toBeInTheDocument();
  });
});
