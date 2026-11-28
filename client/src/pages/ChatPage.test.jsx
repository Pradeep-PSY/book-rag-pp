import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  askChat: vi.fn(),
  getBook: vi.fn(),
  getPages: vi.fn(),
  getChatHistory: vi.fn(),
  getIngestion: vi.fn(),
  getRetrievals: vi.fn(),
  reindexBook: vi.fn(),
}));

vi.mock("../services/api.js", () => ({
  askChat: mocks.askChat,
  getBook: mocks.getBook,
  getPages: mocks.getPages,
  getChatHistory: mocks.getChatHistory,
  getIngestion: mocks.getIngestion,
  getRetrievals: mocks.getRetrievals,
  getChunks: vi.fn(),
  getAnalytics: vi.fn(),
  reindexBook: mocks.reindexBook,
}));

import { ChatPage } from "./ChatPage.jsx";

const readyBook = {
  id: "book-1",
  title: "The Art of Reading",
  status: "ready",
  total_pages: 100,
  created_at: "2026-11-12T10:00:00.000Z",
};

function renderChat() {
  return render(
    <MemoryRouter
      initialEntries={["/books/book-1"]}
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
    >
      <Routes>
        <Route path="/books/:id" element={<ChatPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ChatPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mocks.getBook.mockResolvedValue({ book: readyBook });
    mocks.getChatHistory.mockResolvedValue({ messages: [] });
    mocks.getIngestion.mockResolvedValue({ stage: "completed", progress: 100 });
    mocks.reindexBook.mockResolvedValue({
      book_id: "book-1",
      ingestion_id: "job-2",
      status: "started",
    });
    mocks.getPages.mockResolvedValue({
      pages: [
        { id: "page-25", page_number: 25, content: "Cited page content." },
      ],
      pagination: { page: 2, pageSize: 20, totalItems: 100, totalPages: 5 },
    });
  });

  it("renders the empty conversation state for a ready book", async () => {
    renderChat();

    expect(
      await screen.findByRole("heading", { name: readyBook.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Ask anything about this book"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Ask about this book" }),
    ).toBeEnabled();
  });

  it("sends a question, renders the answer citations, and saves the session", async () => {
    mocks.askChat.mockResolvedValue({
      session_id: "session-1",
      user_message_id: "user-1",
      message_id: "answer-1",
      answer: "Small habits compound over time.",
      citations: [25, 28],
    });

    renderChat();

    const composer = await screen.findByRole("textbox", {
      name: "Ask about this book",
    });
    fireEvent.change(composer, { target: { value: "Why do habits matter?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(
      await screen.findByText("Small habits compound over time."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 25" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 28" })).toBeInTheDocument();
    expect(mocks.askChat).toHaveBeenCalledWith(
      { book_id: "book-1", question: "Why do habits matter?" },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(window.localStorage.getItem("book-rag:chat-session:book-1")).toBe(
      "session-1",
    );
    expect(composer).toHaveValue("");
  });

  it("opens and highlights the cited page in the Pages tab", async () => {
    mocks.askChat.mockResolvedValue({
      session_id: "session-1",
      user_message_id: "user-1",
      message_id: "answer-1",
      answer: "A cited answer.",
      citations: [25],
    });
    renderChat();

    const composer = await screen.findByRole("textbox", {
      name: "Ask about this book",
    });
    fireEvent.change(composer, { target: { value: "Which page?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    fireEvent.click(await screen.findByRole("button", { name: "Page 25" }));

    expect(await screen.findByText("Cited page content.")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Pages" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("article", { name: "Page 25" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("loads retrievals and opens Sources from an answer", async () => {
    mocks.askChat.mockResolvedValue({
      session_id: "session-1",
      user_message_id: "user-1",
      message_id: "answer-1",
      answer: "A cited answer.",
      citations: [25],
    });

    mocks.getRetrievals.mockResolvedValue({
      retrievals: [
        {
          rank: 1,
          similarity_score: 0.81,
          page_start: 25,
          page_end: 25,
          chunk_content: "Retrieved context.",
        },
      ],
    });
    renderChat();

    const composer = await screen.findByRole("textbox", {
      name: "Ask about this book",
    });
    fireEvent.change(composer, { target: { value: "Show sources" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "View sources" }),
    );

    expect(await screen.findByText("Retrieved context.")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Sources" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(mocks.getRetrievals).toHaveBeenCalledWith(
      "answer-1",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("confirms reindex and disables chat while the new job runs", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mocks.getIngestion.mockResolvedValue({
      stage: "embedding",
      progress: 45,
      error: null,
    });
    renderChat();

    const reindex = await screen.findByRole("button", { name: "Reindex" });
    fireEvent.click(reindex);

    expect(mocks.reindexBook).toHaveBeenCalledWith(
      "book-1",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(await screen.findAllByText("Embedding 45%")).not.toHaveLength(0);
    expect(
      screen.getByRole("textbox", { name: "Ask about this book" }),
    ).toBeDisabled();
  });

  it("keeps the question after a failed request and retries it", async () => {
    mocks.askChat
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce({
        session_id: "session-1",
        user_message_id: "user-1",
        message_id: "answer-1",
        answer: "A supported answer.",
        citations: [4],
      });
    renderChat();

    const composer = await screen.findByRole("textbox", {
      name: "Ask about this book",
    });
    fireEvent.change(composer, { target: { value: "Keep my question" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Network unavailable")).toBeInTheDocument();
    expect(composer).toHaveValue("Keep my question");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("A supported answer.")).toBeInTheDocument();
    expect(mocks.askChat).toHaveBeenLastCalledWith(
      { book_id: "book-1", question: "Keep my question" },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("loads the saved session and historical messages", async () => {
    window.localStorage.setItem(
      "book-rag:chat-session:book-1",
      "session-saved",
    );
    mocks.getChatHistory.mockResolvedValue({
      messages: [
        {
          id: "old-answer",
          role: "assistant",
          content: "A historical answer [Page 12].",
          created_at: "2026-11-12T10:00:00.000Z",
        },
      ],
    });

    renderChat();

    expect(
      await screen.findByText("A historical answer [Page 12]."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 12" })).toBeInTheDocument();
    expect(mocks.getChatHistory).toHaveBeenCalledWith(
      "session-saved",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("disables chat until ingestion completes and displays failure errors", async () => {
    mocks.getBook.mockResolvedValue({
      book: {
        ...readyBook,
        status: "processing",
        ingestion: { stage: "embedding", progress: 45, error: null },
      },
    });
    mocks.getIngestion.mockResolvedValue({
      stage: "failed",
      progress: 45,
      error: "This PDF contains no extractable text.",
    });

    renderChat();

    expect(
      await screen.findAllByText("This PDF contains no extractable text."),
    ).not.toHaveLength(0);
    expect(
      screen.getByRole("textbox", { name: "Ask about this book" }),
    ).toBeDisabled();
  });

  it("enables chat automatically when ingestion completes", async () => {
    mocks.getBook.mockResolvedValue({
      book: {
        ...readyBook,
        status: "processing",
        ingestion: { stage: "embedding", progress: 90 },
      },
    });
    mocks.getIngestion.mockResolvedValue({ stage: "completed", progress: 100 });

    renderChat();

    expect(
      await screen.findByRole("textbox", { name: "Ask about this book" }),
    ).toBeEnabled();
    expect(mocks.getIngestion).toHaveBeenCalledWith(
      "book-1",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("cancels a chat request when leaving the book page", async () => {
    let activeSignal;
    mocks.askChat.mockImplementation((_request, { signal }) => {
      activeSignal = signal;
      return new Promise(() => {});
    });
    const { unmount } = renderChat();

    const composer = await screen.findByRole("textbox", {
      name: "Ask about this book",
    });
    fireEvent.change(composer, { target: { value: "Cancel me" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(activeSignal.aborted).toBe(false);

    unmount();
    expect(activeSignal.aborted).toBe(true);
  });
});
