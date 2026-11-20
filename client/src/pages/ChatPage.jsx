import { Link, useParams } from 'react-router-dom';

export function ChatPage() {
  const { id } = useParams();

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-5 py-8 sm:px-8">
      <Link className="text-sm font-medium text-accent-700 dark:text-accent-100" to="/">
        Back to books
      </Link>
      <h1 className="mt-6 text-2xl font-semibold text-slate-900 dark:text-slate-100">
        Book {id}
      </h1>
    </main>
  );
}
