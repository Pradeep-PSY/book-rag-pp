import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getPages: vi.fn() }));
vi.mock("../../services/api.js", () => ({ getPages: mocks.getPages }));

import { PagesTab } from "./PagesTab.jsx";

describe("PagesTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPages.mockResolvedValue({
      pages: [
        {
          page_number: 25,
          content: "The extracted text for page twenty-five.",
        },
      ],
      pagination: { page: 2, pageSize: 20, totalItems: 100, totalPages: 5 },
    });
  });

  it("jumps to and highlights the cited page", async () => {
    render(<PagesTab bookId="book-1" selectedPage={25} />);

    expect(
      await screen.findByText("The extracted text for page twenty-five."),
    ).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Page 25" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await waitFor(() => {
      expect(mocks.getPages).toHaveBeenLastCalledWith(
        "book-1",
        expect.objectContaining({
          page: 2,
          limit: 20,
          signal: expect.any(AbortSignal),
        }),
      );
    });
  });

  it("lets the reader jump by entering a page number", async () => {
    render(<PagesTab bookId="book-1" selectedPage={null} />);

    const jumpInput = await screen.findByRole("spinbutton", {
      name: "Jump to page",
    });
    fireEvent.change(jumpInput, { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Go to page" }));

    await waitFor(() => {
      expect(mocks.getPages).toHaveBeenLastCalledWith(
        "book-1",
        expect.objectContaining({
          page: 2,
          limit: 20,
          signal: expect.any(AbortSignal),
        }),
      );
    });
  });
});
