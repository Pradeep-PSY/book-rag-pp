import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SourcesTab } from "./SourcesTab.jsx";

describe("SourcesTab", () => {
  it("shows the guidance empty state before a message is selected", () => {
    render(<SourcesTab retrievals={[]} />);

    expect(
      screen.getByText("Click View sources on an answer"),
    ).toBeInTheDocument();
  });

  it("renders retrieval ranks, scores, page ranges, and passage text", () => {
    render(
      <SourcesTab
        messageId="message-1"
        retrievals={[
          {
            rank: 1,
            similarity_score: 0.82,
            page_start: 25,
            page_end: 26,
            chunk_content: "A source passage.",
          },
        ]}
      />,
    );

    expect(screen.getByText("Rank 1")).toBeInTheDocument();
    expect(screen.getByText("0.820")).toBeInTheDocument();
    expect(screen.getByText("Pages 25–26")).toBeInTheDocument();
    expect(screen.getByText("A source passage.")).toBeInTheDocument();
  });
});
