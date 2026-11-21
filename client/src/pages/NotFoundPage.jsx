import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-start justify-center px-5 py-10 sm:px-8">
      <h1 className="text-3xl font-semibold text-slate-900 dark:text-slate-100">
        Page not found
      </h1>
      <p className="mt-3 text-slate-600 dark:text-slate-300">
        The page you requested does not exist.
      </p>
      <Link
        className="mt-6 rounded-lg bg-accent-600 px-4 py-2 font-medium text-white hover:bg-accent-700"
        to="/"
      >
        Return home
      </Link>
    </main>
  );
}
