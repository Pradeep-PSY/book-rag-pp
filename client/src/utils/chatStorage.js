const SESSION_KEY_PREFIX = 'book-rag:chat-session:';
const PANEL_OPEN_KEY = 'book-rag:panel-open';

export function readChatSession(bookId) {
  try {
    return {
      sessionId: window.localStorage.getItem(`${SESSION_KEY_PREFIX}${bookId}`),
      error: null,
    };
  } catch {
    return {
      sessionId: null,
      error: 'Browser storage is unavailable; this conversation will not be restored after leaving.',
    };
  }
}

export function saveChatSession(bookId, sessionId) {
  try {
    window.localStorage.setItem(`${SESSION_KEY_PREFIX}${bookId}`, sessionId);
    return null;
  } catch {
    return 'Browser storage is unavailable; this conversation will not be restored after leaving.';
  }
}

export function readPanelOpen() {
  try {
    return {
      open: window.localStorage.getItem(PANEL_OPEN_KEY) !== 'false',
      error: null,
    };
  } catch {
    return {
      open: true,
      error: 'Browser storage is unavailable; panel state will not be remembered.',
    };
  }
}

export function savePanelOpen(open) {
  try {
    window.localStorage.setItem(PANEL_OPEN_KEY, String(open));
    return null;
  } catch {
    return 'Browser storage is unavailable; panel state will not be remembered.';
  }
}
