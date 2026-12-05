import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getAppliedJobsServerSnapshot,
  getAppliedJobsSnapshot,
  isJobApplied,
  loadAppliedJobs,
  markJobApplied,
  subscribeAppliedJobs,
  unmarkJobApplied,
} from "@/lib/applied-jobs";
import type { JobOpportunity, StartupProfile } from "@/lib/types";

const STORAGE_KEY = "sente_applied_jobs_v1";

function makeStartup(): StartupProfile {
  return {
    slug: "linear",
    name: "Linear",
    domain: "linear.app",
    atsType: "ashby",
    atsSlug: "linear",
    stage: "Series B",
    sector: "SaaS",
    fundingAmount: "$35M Series B",
    fundingDate: "Recent",
    leadInvestors: "Accel, Sequoia Capital",
    fundingSummary: "Expanding enterprise product planning.",
    hq: "San Francisco, CA",
    h1bVerified: true,
    h1bApprovalsRecent: 8,
    founderName: "Karri Saarinen",
    founderRole: "CEO & Co-Founder",
  };
}

function makeJob(id = "ashby:linear:1", title = "Product Operations Associate"): JobOpportunity {
  return {
    id,
    title,
    department: "Operations",
    roleFunction: "Ops & Chief of Staff",
    location: "San Francisco, CA",
    workMode: "Remote",
    applyUrl: `https://jobs.ashbyhq.com/linear/${id}`,
    sourceName: "Ashby ATS",
    sourceBoardUrl: "https://jobs.ashbyhq.com/linear",
    postedAt: new Date().toISOString(),
    hoursAgo: 2,
    isFresh24h: true,
    startup: makeStartup(),
    decisionMaker: {
      targetRole: "Head of Operations",
      linkedinSearchUrl: "https://www.linkedin.com/search/results/people/",
      emailPattern: "first@linear.app",
      outreachAngle: "Ops scaling",
    },
  };
}

interface GlobalMocks {
  window?: unknown;
  localStorage?: unknown;
}

describe("Applied Jobs Store (localStorage + useSyncExternalStore)", () => {
  const originalGlobals: GlobalMocks = {
    window: (globalThis as Record<string, unknown>).window,
    localStorage: (globalThis as Record<string, unknown>).localStorage,
  };

  let storeData: Map<string, string>;
  let storageListeners: Array<(event: { key?: string | null }) => void> = [];
  let mockStorage: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
    clear(): void;
  };
  let mockWindow: {
    localStorage: typeof mockStorage;
    addEventListener(type: string, listener: (event: { key?: string | null }) => void): void;
    removeEventListener(type: string, listener: (event: { key?: string | null }) => void): void;
  };

  function installBrowserMock() {
    if (!storeData) {
      storeData = new Map<string, string>();
    } else {
      storeData.clear();
    }

    if (!mockStorage) {
      mockStorage = {
        getItem(key: string): string | null {
          return storeData.has(key) ? (storeData.get(key) ?? null) : null;
        },
        setItem(key: string, value: string): void {
          storeData.set(key, String(value));
        },
        removeItem(key: string): void {
          storeData.delete(key);
        },
        clear(): void {
          storeData.clear();
        },
      };
    }

    if (!mockWindow) {
      mockWindow = {
        localStorage: mockStorage,
        addEventListener(type: string, listener: (event: { key?: string | null }) => void): void {
          if (type === "storage") storageListeners.push(listener);
        },
        removeEventListener(type: string, listener: (event: { key?: string | null }) => void): void {
          if (type === "storage") {
            storageListeners = storageListeners.filter((l) => l !== listener);
          }
        },
      };
    }

    (globalThis as Record<string, unknown>).localStorage = mockStorage;
    (globalThis as Record<string, unknown>).window = mockWindow;
  }

  function clearBrowserMock() {
    delete (globalThis as Record<string, unknown>).window;
    delete (globalThis as Record<string, unknown>).localStorage;
  }

  beforeEach(() => {
    installBrowserMock();
  });

  afterEach(() => {
    if (originalGlobals.window !== undefined) {
      (globalThis as Record<string, unknown>).window = originalGlobals.window;
    } else {
      delete (globalThis as Record<string, unknown>).window;
    }
    if (originalGlobals.localStorage !== undefined) {
      (globalThis as Record<string, unknown>).localStorage = originalGlobals.localStorage;
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  });

  it("returns a stable server snapshot reference across calls and handles SSR safely", () => {
    clearBrowserMock();
    const snap1 = getAppliedJobsServerSnapshot();
    const snap2 = getAppliedJobsServerSnapshot();
    assert.deepEqual(snap1, {});
    assert.equal(snap1, snap2, "Server snapshot must be referentially stable for React 19");
    assert.deepEqual(loadAppliedJobs(), {});
  });

  it("handles corrupt JSON in localStorage gracefully", () => {
    storeData.set(STORAGE_KEY, "{broken-json");
    assert.deepEqual(loadAppliedJobs(), {});
  });

  it("persists marked jobs under sente_applied_jobs_v1, notifies subscribers, and unmarks cleanly", () => {
    const job1 = makeJob("ashby:linear:1", "Product Operations Associate");
    const job2 = makeJob("ashby:linear:2", "Growth Marketing Intern");

    let notifications = 0;
    const unsubscribe = subscribeAppliedJobs(() => {
      notifications++;
    });

    const afterMark1 = markJobApplied(job1);
    assert.equal(notifications, 1);
    assert.equal(isJobApplied(afterMark1, job1.id), true);
    assert.equal(isJobApplied(afterMark1, job2.id), false);
    assert.equal(afterMark1[job1.id]?.company, "Linear");
    assert.equal(afterMark1[job1.id]?.title, "Product Operations Associate");
    assert.equal(afterMark1[job1.id]?.status, "applied");
    assert.equal(afterMark1[job1.id]?.applyUrl, job1.applyUrl);

    // Verify persistence in localStorage under exact key
    const rawPersisted = storeData.get(STORAGE_KEY);
    assert.ok(rawPersisted, "Expected applied jobs serialized under sente_applied_jobs_v1");
    const parsed = JSON.parse(rawPersisted) as Record<string, { jobId: string }>;
    assert.equal(parsed[job1.id]?.jobId, job1.id);

    // Verify snapshot reference stability when state hasn't changed
    const snapA = getAppliedJobsSnapshot();
    const snapB = getAppliedJobsSnapshot();
    assert.equal(snapA, snapB, "getAppliedJobsSnapshot must return cached reference between mutations");
    assert.equal(isJobApplied(snapA, job1.id), true);

    // Mark second job and then unmark first job
    markJobApplied(job2, "interviewing");
    assert.equal(notifications, 2);
    assert.equal(getAppliedJobsSnapshot()[job2.id]?.status, "interviewing");

    const afterUnmark = unmarkJobApplied(job1.id);
    assert.equal(notifications, 3);
    assert.equal(isJobApplied(afterUnmark, job1.id), false);
    assert.equal(isJobApplied(afterUnmark, job2.id), true);

    unsubscribe();
    unmarkJobApplied(job2.id);
    assert.equal(notifications, 3, "Listener should not be called after unsubscribe");
  });

  it("syncs snapshot and notifies subscribers on cross-tab storage events", () => {
    const job3 = makeJob("ashby:linear:3", "Revenue Operations Analyst");
    let notifications = 0;
    const unsubscribe = subscribeAppliedJobs(() => {
      notifications++;
    });

    const externalPayload = {
      [job3.id]: {
        jobId: job3.id,
        title: job3.title,
        company: job3.startup.name,
        applyUrl: job3.applyUrl,
        appliedAt: new Date().toISOString(),
        status: "applied",
      },
    };
    storeData.set(STORAGE_KEY, JSON.stringify(externalPayload));

    for (const listener of storageListeners) {
      listener({ key: STORAGE_KEY });
    }

    assert.equal(notifications, 1);
    const synced = getAppliedJobsSnapshot();
    assert.equal(isJobApplied(synced, job3.id), true);
    assert.equal(synced[job3.id]?.title, "Revenue Operations Analyst");

    unsubscribe();
  });
});
