import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Message } from "./Message.jsx";

describe("Message", () => {
  it("renders assistant content as plain text and shows page citation controls", () => {
    render(
      <Message
        message={{
          id: "answer-id",
          role: "assistant",
          content: "<img src=x onerror=alert(1)> [Page 8]",
        }}
        onCitation={vi.fn()}
        onViewSources={vi.fn()}
      />,
    );

    expect(
      screen.getByText("<img src=x onerror=alert(1)> [Page 8]"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 8" })).toBeInTheDocument();
    expect(document.querySelector("img")).not.toBeInTheDocument();
  });

  it("shows the no-answer notice when the answer has no citations", () => {
    render(
      <Message
        message={{
          id: "answer-id",
          role: "assistant",
          content: "I could not find a match.",
        }}
        onCitation={vi.fn()}
        onViewSources={vi.fn()}
      />,
    );

    expect(
      screen.getByText("I couldn't find that in the book"),
    ).toBeInTheDocument();
  });
});
