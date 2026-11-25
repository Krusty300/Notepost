type QueryMeta = {
  label: string;
  started: number;
};

const SLOW_QUERY_MS = 200;

function allowed(label: string, durationMs: number) {
  return durationMs >= SLOW_QUERY_MS || process.env.LOG_ALL_QUERIES === "true";
}

function report(meta: QueryMeta, durationMs: number) {
  if (!allowed(meta.label, durationMs)) return;

  const line = `[db] ${meta.label} ${durationMs.toFixed(1)}ms`;
  if (durationMs >= SLOW_QUERY_MS) {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function queryLog<T>(label: string, run: () => Promise<T>): Promise<T> {
  const meta: QueryMeta = { label, started: performance.now() };

  return run().finally(() => report(meta, performance.now() - meta.started));
}

// Record timing for already awaited work (e.g. a Prisma transaction callback).
export function logQueryDuration(
  label: string,
  started: number,
  durationMs = performance.now() - started,
) {
  report({ label, started }, durationMs);
}

export function startQueryClock() {
  return performance.now();
}

export { SLOW_QUERY_MS };
