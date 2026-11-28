import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AppRoutes } from "./App.jsx";

function renderAt(path) {
  return render(
    <MemoryRouter
      initialEntries={[path]}
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
    >
      <AppRoutes />
    </MemoryRouter>,
  );
}

describe("App routes", () => {
  it("renders the home route", () => {
    renderAt("/");
    expect(
      screen.getByText("Pick a book to Chat based on book context"),
    ).toBeInTheDocument();
  });

  it("renders the direct upload route", () => {
    renderAt("/upload");
    expect(
      screen.getByRole("heading", { name: "Upload book" }),
    ).toBeInTheDocument();
  });

  it("renders a not-found page for unknown routes", () => {
    renderAt("/unknown");
    expect(
      screen.getByRole("heading", { name: "Page not found" }),
    ).toBeInTheDocument();
  });
});
