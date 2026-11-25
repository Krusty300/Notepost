type MutationRecord = {
  id: string;
  label: string;
  startedAt: number;
};

type MutationSnapshot = Map<string, MutationRecord>;

const globalForMutations = global as unknown as {
  __noteMutationSnapshots?: MutationSnapshot;
};

const snapshots =
  globalForMutations.__noteMutationSnapshots ??
  new Map<string, MutationRecord>();

if (process.env.NODE_ENV !== "production") {
  globalForMutations.__noteMutationSnapshots = snapshots;
}

export function beginMutation(label: string) {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  snapshots.set(id, { id, label, startedAt: performance.now() });
  return id;
}

export function endMutation(id: string) {
  const record = snapshots.get(id);
  snapshots.delete(id);
  if (!record) return;

  const duration = performance.now() - record.startedAt;
  // Only surface genuinely slow UI updates; optimistic mutations should feel instant.
  if (duration >= 50) {
    console.warn(`[mutation] ${record.label} ${duration.toFixed(1)}ms`);
  }
}
