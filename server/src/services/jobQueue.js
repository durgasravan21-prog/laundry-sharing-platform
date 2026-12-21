import crypto from 'crypto';

const CONCURRENCY = 3;
const MAX_RECENT_JOBS = 40;
const DEFAULT_JOB_TIMEOUT_MS = 25000;

const queue = [];
let activeCount = 0;

const stats = {
  queued: 0,
  active: 0,
  completed: 0,
  failed: 0,
  retried: 0,
  totalDurationMs: 0,
};

const recentJobs = [];

function recordRecentJob(entry) {
  recentJobs.unshift(entry);
  if (recentJobs.length > MAX_RECENT_JOBS) {
    recentJobs.length = MAX_RECENT_JOBS;
  }
}

async function runWithTimeout(fn, timeoutMs) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(fn),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Job timed out after ${timeoutMs}ms`)), timeoutMs);
        timer.unref?.();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function drainQueue() {
  while (activeCount < CONCURRENCY && queue.length > 0) {
    const job = queue.shift();
    if (!job) continue;
    stats.queued = queue.length;
    activeCount += 1;
    stats.active = activeCount;
    const started = Date.now();

    runWithTimeout(job.fn, job.timeoutMs)
      .then((res) => {
        const ms = Date.now() - started;
        stats.completed += 1;
        stats.totalDurationMs += ms;
        recordRecentJob({
          id: job.id,
          name: job.name,
          status: 'completed',
          attempts: job.attempts + 1,
          durationMs: ms,
          finishedAt: new Date().toISOString(),
        });
        job.resolve?.(res);
      })
      .catch((err) => {
        const ms = Date.now() - started;
        if (job.attempts < job.maxRetries) {
          job.attempts += 1;
          stats.retried += 1;
          const backoffMs = Math.min(8000, 600 * Math.pow(2, job.attempts - 1));
          const timer = setTimeout(() => {
            queue.push(job);
            stats.queued = queue.length;
            drainQueue();
          }, backoffMs);
          timer.unref?.();
        } else {
          stats.failed += 1;
          stats.totalDurationMs += ms;
          console.error(`[JOB_QUEUE] "${job.name}" (${job.id}) failed:`, err?.message || err);
          recordRecentJob({
            id: job.id,
            name: job.name,
            status: 'failed',
            attempts: job.attempts + 1,
            durationMs: ms,
            error: err?.message || String(err),
            finishedAt: new Date().toISOString(),
          });
          job.reject?.(err);
        }
      })
      .finally(() => {
        activeCount -= 1;
        stats.active = activeCount;
        drainQueue();
      });
  }
}

export function enqueueJob(name, fn, { retries = 2, delayMs = 0, timeoutMs = DEFAULT_JOB_TIMEOUT_MS } = {}) {
  const id = `job_${crypto.randomBytes(5).toString('hex')}`;
  let resolveFn = null;
  let rejectFn = null;
  const promise = new Promise((resolve, reject) => {
    resolveFn = resolve;
    rejectFn = reject;
  });
  // Prevent Node unhandledRejection when callers fire-and-forget without awaiting
  promise.catch(() => {});
  promise.jobId = id;
  promise.queued = true;

  const job = {
    id,
    name: String(name || 'background_task'),
    fn,
    attempts: 0,
    maxRetries: Math.max(0, Number(retries ?? 2)),
    timeoutMs: Math.max(1000, Number(timeoutMs || DEFAULT_JOB_TIMEOUT_MS)),
    resolve: resolveFn,
    reject: rejectFn,
  };

  const schedule = () => {
    queue.push(job);
    stats.queued = queue.length;
    setImmediate(drainQueue);
  };

  if (delayMs > 0) {
    const t = setTimeout(schedule, delayMs);
    t.unref?.();
  } else {
    schedule();
  }

  return promise;
}

export function getJobQueueStats() {
  const totalFinished = stats.completed + stats.failed;
  return {
    ...stats,
    avgDurationMs: totalFinished > 0 ? Math.round(stats.totalDurationMs / totalFinished) : 0,
    recentJobs: recentJobs.slice(0, 15),
  };
}
