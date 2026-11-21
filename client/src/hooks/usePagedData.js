import { useEffect, useState } from 'react';

const PAGE_SIZE = 20;

export function usePagedData(bookId, loader, collection) {
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    loader(bookId, { page, limit: PAGE_SIZE, signal: controller.signal })
      .then(response => {
        if (!Array.isArray(response[collection])) {
          throw new Error(`The ${collection} response did not contain a list.`);
        }
        setItems(response[collection]);
        setPagination(response.pagination);
      })
      .catch(requestError => {
        if (!requestError.cancelled) {
          setError(requestError.message || `Could not load ${collection}.`);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [bookId, collection, loader, page, retry]);

  return {
    items,
    page,
    setPage,
    pagination,
    loading,
    error,
    retry: () => setRetry(value => value + 1),
  };
}
