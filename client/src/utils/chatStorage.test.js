import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  readChatSession,
  readPanelOpen,
  saveChatSession,
  savePanelOpen,
} from "./chatStorage.js";

describe("chat session storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("saves and reads the session scoped to a book id", () => {
    expect(saveChatSession("book-1", "session-1")).toBeNull();
    expect(readChatSession("book-1")).toEqual({
      sessionId: "session-1",
      error: null,
    });
    expect(readChatSession("book-2").sessionId).toBeNull();
  });

  it("surfaces browser storage failures without interrupting chat", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage disabled");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage disabled");
    });

    expect(readChatSession("book-1").error).toMatch(
      /Browser storage is unavailable/,
    );
    expect(saveChatSession("book-1", "session-1")).toMatch(
      /Browser storage is unavailable/,
    );
  });

  it("remembers whether the details panel is open", () => {
    expect(readPanelOpen().open).toBe(true);
    expect(savePanelOpen(false)).toBeNull();
    expect(readPanelOpen().open).toBe(false);
  });
});
