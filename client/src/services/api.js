import axios from "axios";

const client = axios.create({
  baseURL: import.meta.env.VITE_SERVER_API_BASE_URL || "",
  headers: { Accept: "application/json" },
});

export class ApiError extends Error {
  constructor(message, { status, code, cancelled = false, cause } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.cancelled = cancelled;
    this.cause = cause;
  }
}

function normalizeError(error) {
  if (error instanceof ApiError) return error;

  const cancelled =
    error?.code === "ERR_CANCELED" || error?.name === "CanceledError";
  const status = error?.response?.status;
  const apiError = error?.response?.data?.error;
  const message = cancelled
    ? "Request cancelled"
    : apiError?.message ||
      (status
        ? `Request failed with status ${status}`
        : "Unable to connect to the Book-RAG API. Check the connection and try again.");

  return new ApiError(message, {
    status,
    code: apiError?.code || error?.code,
    cancelled,
    cause: error,
  });
}

async function request(promise) {
  try {
    const response = await promise;
    return response.data;
  } catch (error) {
    throw normalizeError(error);
  }
}

export function getBooks({ signal } = {}) {
  console.log("API Base URL:", client.defaults.baseURL); // Debugging line
  return request(client.get("/api/books", { signal }));
}

export function getBook(bookId, { signal } = {}) {
  return request(client.get(`/api/books/${bookId}`, { signal }));
}

export function getIngestion(bookId, { signal } = {}) {
  return request(client.get(`/api/books/${bookId}/ingestion`, { signal }));
}

function getPaginated(path, { page = 1, limit = 20, signal } = {}) {
  return request(client.get(path, { params: { page, limit }, signal }));
}

export function getPages(bookId, options = {}) {
  return getPaginated(`/api/books/${bookId}/pages`, options);
}

export function getChunks(bookId, options = {}) {
  return getPaginated(`/api/books/${bookId}/chunks`, options);
}

export function getAnalytics(bookId, { signal } = {}) {
  return request(client.get(`/api/books/${bookId}/analytics`, { signal }));
}

export function reindexBook(bookId, { signal } = {}) {
  return request(
    client.post(`/api/books/${bookId}/reindex`, undefined, { signal }),
  );
}

export function askChat(payload, { signal } = {}) {
  return request(client.post("/api/chat", payload, { signal }));
}

export function getChatHistory(sessionId, { signal } = {}) {
  return request(client.get(`/api/chat/${sessionId}`, { signal }));
}

export function getRetrievals(messageId, { signal } = {}) {
  return request(client.get(`/api/chat/${messageId}/retrieval`, { signal }));
}

export function uploadBook(file, { signal, onUploadProgress } = {}) {
  const formData = new FormData();
  formData.append("file", file);

  return request(
    client.post("/api/books/upload", formData, {
      signal,
      onUploadProgress,
    }),
  );
}
