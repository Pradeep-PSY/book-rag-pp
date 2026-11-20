const SESSION_KEY_PREFIX = 'book-rag:chat-session:';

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
