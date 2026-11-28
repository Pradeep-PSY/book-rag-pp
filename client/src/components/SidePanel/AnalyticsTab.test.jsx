import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getAnalytics: vi.fn() }));
vi.mock("../../services/api.js", () => ({ getAnalytics: mocks.getAnalytics }));

import { AnalyticsTab } from "./AnalyticsTab.jsx";

describe("AnalyticsTab", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows an empty state when the book has no usage", async () => {
    mocks.getAnalytics.mockResolvedValue({
      totals: {
        event_count: 0,
        input_tokens: 0,
        output_tokens: 0,
        total_tokens: 0,
        cost: 0,
      },
      by_operation: [],
      by_model: [],
    });

    render(<AnalyticsTab bookId="book-1" />);

    expect(await screen.findByText("No usage yet")).toBeInTheDocument();
  });

  it("renders token and cost charts grouped by operation and model", async () => {
    mocks.getAnalytics.mockResolvedValue({
      totals: {
        event_count: 1,
        input_tokens: 10,
        output_tokens: 4,
        total_tokens: 14,
        cost: 0.001,
      },
      by_operation: [
        {
          operation: "answer_generation",
          input_tokens: 10,
          output_tokens: 4,
          total_tokens: 14,
          cost: 0.001,
        },
      ],
      by_model: [
        {
          model: "model-a",
          input_tokens: 10,
          output_tokens: 4,
          total_tokens: 14,
          cost: 0.001,
        },
      ],
    });

    render(<AnalyticsTab bookId="book-1" />);

    expect(await screen.findByText("14")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Tokens by operation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Cost by model" }),
    ).toBeInTheDocument();
  });
});
