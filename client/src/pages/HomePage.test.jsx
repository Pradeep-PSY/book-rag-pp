import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getBooks: vi.fn() }));
vi.mock("../services/api.js", () => ({ getBooks: mocks.getBooks }));

import { HomePage } from "./HomePage.jsx";

const activeBook = {
  id: "active-book",
  title: "Processing book",
  status: "processing",
  ingestion: { stage: "embedding", progress: 45 },
};

function renderHome() {
  return render(
    <MemoryRouter
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
    >
      <HomePage />
    </MemoryRouter>,
  );
}

describe("HomePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows loading skeletons while books load", () => {
    mocks.getBooks.mockReturnValue(new Promise(() => {}));

    renderHome();

    expect(
      screen.getByRole("status", { name: "Loading books" }),
    ).toBeInTheDocument();
  });

  it("shows an empty state when no books exist", async () => {
    mocks.getBooks.mockResolvedValue({ books: [] });

    renderHome();

    expect(await screen.findByText("No books yet")).toBeInTheDocument();
  });

  it("shows an error with a working retry action", async () => {
    mocks.getBooks
      .mockRejectedValueOnce(new Error("Could not load books"))
      .mockResolvedValueOnce({
        books: [{ id: "ready-book", title: "Ready", status: "ready" }],
      });
    renderHome();

    expect(await screen.findByText("Could not load books")).toBeInTheDocument();
    await act(async () =>
      screen.getByRole("button", { name: "Retry" }).click(),
    );
    expect(await screen.findByText("Ready")).toBeInTheDocument();
  });

  it("pauses book polling while hidden and resumes when visible", async () => {
    vi.useFakeTimers();
    mocks.getBooks.mockResolvedValue({ books: [activeBook] });
    renderHome();
    await act(async () => {});
    expect(mocks.getBooks).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    await act(async () => vi.advanceTimersByTimeAsync(10000));
    expect(mocks.getBooks).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    await act(async () => {});
    expect(mocks.getBooks).toHaveBeenCalledTimes(2);
  });

  it("stops polling when every book is no longer processing", async () => {
    vi.useFakeTimers();
    mocks.getBooks
      .mockResolvedValueOnce({ books: [activeBook] })
      .mockResolvedValue({
        books: [{ id: "ready-book", title: "Ready", status: "ready" }],
      });
    renderHome();
    await act(async () => {});

    await act(async () => vi.advanceTimersByTimeAsync(4000));
    expect(mocks.getBooks).toHaveBeenCalledTimes(2);

    await act(async () => vi.advanceTimersByTimeAsync(20000));
    expect(mocks.getBooks).toHaveBeenCalledTimes(2);
  });

  it("cancels the active request when leaving the home page", () => {
    let activeSignal;
    mocks.getBooks.mockImplementation(({ signal }) => {
      activeSignal = signal;
      return new Promise(() => {});
    });
    const { unmount } = renderHome();

    expect(activeSignal.aborted).toBe(false);
    unmount();
    expect(activeSignal.aborted).toBe(true);
  });
});
