import { AppliedJobRecord, JobOpportunity } from "./types";

const STORAGE_KEY = "sente_applied_jobs_v1";
const EMPTY_APPLIED_MAP: Record<string, AppliedJobRecord> = {};

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined = undefined;
let cachedSnapshot: Record<string, AppliedJobRecord> = EMPTY_APPLIED_MAP;
let storageListenerAttached = false;

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function parseAppliedJobsJson(raw: string | null): Record<string, AppliedJobRecord> {
  if (!raw) return EMPTY_APPLIED_MAP;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return EMPTY_APPLIED_MAP;
    }
    return parsed as Record<string, AppliedJobRecord>;
  } catch {
    return EMPTY_APPLIED_MAP;
  }
}

function attachStorageListener(): void {
  if (storageListenerAttached || typeof window === "undefined") return;
  storageListenerAttached = true;
  window.addEventListener("storage", (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEY) {
      cachedRaw = undefined;
      notifyListeners();
    }
  });
}

export function loadAppliedJobs(): Record<string, AppliedJobRecord> {
  if (typeof window === "undefined") return EMPTY_APPLIED_MAP;
  try {
    return parseAppliedJobsJson(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return EMPTY_APPLIED_MAP;
  }
}

export function getAppliedJobsSnapshot(): Record<string, AppliedJobRecord> {
  if (typeof window === "undefined") return EMPTY_APPLIED_MAP;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    cachedSnapshot = parseAppliedJobsJson(raw);
    return cachedSnapshot;
  } catch {
    return EMPTY_APPLIED_MAP;
  }
}

export function getAppliedJobsServerSnapshot(): Record<string, AppliedJobRecord> {
  return EMPTY_APPLIED_MAP;
}

export function subscribeAppliedJobs(listener: () => void): () => void {
  attachStorageListener();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function writeAppliedJobs(nextMap: Record<string, AppliedJobRecord>): Record<string, AppliedJobRecord> {
  if (typeof window === "undefined") return nextMap;
  try {
    const serialized = JSON.stringify(nextMap);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = nextMap;
  } catch {
    cachedSnapshot = nextMap;
  }
  notifyListeners();
  return nextMap;
}

export function markJobApplied(
  job: JobOpportunity,
  status: AppliedJobRecord["status"] = "applied"
): Record<string, AppliedJobRecord> {
  const current = loadAppliedJobs();
  const nextMap: Record<string, AppliedJobRecord> = {
    ...current,
    [job.id]: {
      jobId: job.id,
      title: job.title,
      company: job.startup.name,
      applyUrl: job.applyUrl,
      appliedAt: new Date().toISOString(),
      status,
    },
  };
  return writeAppliedJobs(nextMap);
}

export function unmarkJobApplied(jobId: string): Record<string, AppliedJobRecord> {
  const current = loadAppliedJobs();
  if (!Object.prototype.hasOwnProperty.call(current, jobId)) {
    return current;
  }
  const nextMap: Record<string, AppliedJobRecord> = { ...current };
  delete nextMap[jobId];
  return writeAppliedJobs(nextMap);
}

export function isJobApplied(
  map: Record<string, AppliedJobRecord>,
  jobId: string
): boolean {
  return Boolean(map && Object.prototype.hasOwnProperty.call(map, jobId));
}
