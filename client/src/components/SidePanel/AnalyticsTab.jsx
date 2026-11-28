import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getAnalytics } from "../../services/api.js";
import { ErrorState, LoadingState } from "./TabStates.jsx";

function CostChart({ title, data, nameKey }) {
  return (
    <div className="mt-5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <h3 className="px-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </h3>
      <div className="mt-3 h-56 w-full" role="img" aria-label={title}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, bottom: 24, left: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#64748b"
              opacity={0.25}
            />
            <XAxis
              dataKey={nameKey}
              angle={-20}
              textAnchor="end"
              interval={0}
              fontSize={10}
            />
            <YAxis fontSize={10} />
            <Tooltip formatter={(value) => `$${Number(value).toFixed(6)}`} />
            <Bar dataKey="cost" fill="#2878c7" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function TokenChart({ title, data, nameKey }) {
  return (
    <div className="mt-5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <h3 className="px-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </h3>
      <div className="mt-3 h-56 w-full" role="img" aria-label={title}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, bottom: 24, left: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#64748b"
              opacity={0.25}
            />
            <XAxis
              dataKey={nameKey}
              angle={-20}
              textAnchor="end"
              interval={0}
              fontSize={10}
            />
            <YAxis fontSize={10} />
            <Tooltip />
            <Legend />
            <Bar
              dataKey="input_tokens"
              name="Input"
              fill="#2878c7"
              stackId="tokens"
            />
            <Bar
              dataKey="output_tokens"
              name="Output"
              fill="#33a67c"
              stackId="tokens"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function AnalyticsTab({ bookId }) {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getAnalytics(bookId, { signal: controller.signal })
      .then(setAnalytics)
      .catch((requestError) => {
        if (!requestError.cancelled) {
          setError(requestError.message || "Could not load book analytics.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [bookId, retry]);

  if (loading) return <LoadingState label="analytics" />;
  if (error)
    return (
      <ErrorState
        error={error}
        onRetry={() => setRetry((value) => value + 1)}
      />
    );

  const totals = analytics.totals;
  if (Number(totals.event_count) === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
        No usage yet
      </p>
    );
  }

  const operationData = analytics.by_operation.map((row) => ({
    ...row,
    label: row.operation,
  }));
  const modelData = analytics.by_model.map((row) => ({
    ...row,
    label: row.model,
  }));

  return (
    <section
      aria-label="Book analytics"
      className="overflow-y-auto xl:max-h-[calc(100vh-230px)]"
    >
      <dl className="grid grid-cols-2 gap-3 ">
        <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
          <dt className="text-xs text-slate-600 dark:text-slate-300">
            Input tokens
          </dt>
          <dd className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
            {totals.input_tokens}
          </dd>
        </div>
        <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
          <dt className="text-xs text-slate-600 dark:text-slate-300">
            Output tokens
          </dt>
          <dd className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
            {totals.output_tokens}
          </dd>
        </div>
        <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
          <dt className="text-xs text-slate-600 dark:text-slate-300">
            Total tokens
          </dt>
          <dd className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
            {totals.total_tokens}
          </dd>
        </div>
        <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
          <dt className="text-xs text-slate-600 dark:text-slate-300">Cost</dt>
          <dd className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
            ${Number(totals.cost).toFixed(6)}
          </dd>
        </div>
      </dl>
      <TokenChart
        title="Tokens by operation"
        data={operationData}
        nameKey="label"
      />
      <CostChart
        title="Cost by operation"
        data={operationData}
        nameKey="label"
      />
      <TokenChart title="Tokens by model" data={modelData} nameKey="label" />
      <CostChart title="Cost by model" data={modelData} nameKey="label" />
    </section>
  );
}
