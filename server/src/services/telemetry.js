import crypto from 'crypto';
import { enqueueJob } from './jobQueue.js';

const SLOW_THRESHOLD_MS = Number(process.env.OTEL_SLOW_MS || 250);
const MAX_SLOW_TRACES = 30;
const slowTraces = [];
const recentLatencies = [];
const webVitalsSamples = {
  LCP: [],
  INP: [],
  CLS: [],
  FCP: [],
  TTFB: [],
};

function randomHex(bytes) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function parseTraceparent(header) {
  const match = String(header || '')
    .trim()
    .match(/^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i);
  if (!match) return null;
  return {
    traceId: match[1].toLowerCase(),
    parentSpanId: match[2].toLowerCase(),
    traceFlags: match[3].toLowerCase(),
  };
}

function maybeExportOtlpSpan(span) {
  const endpoint = String(process.env.OTEL_EXPORTER_OTLP_ENDPOINT || '').trim();
  if (!endpoint) return;
  const url = `${endpoint.replace(/\/$/, '')}/v1/traces`;
  enqueueJob(
    'otel-export',
    async () => {
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resourceSpans: [
            {
              resource: {
                attributes: [{ key: 'service.name', value: { stringValue: 'laundryshare-api' } }],
              },
              scopeSpans: [
                {
                  scope: { name: 'laundryshare.tracer', version: '1.0.0' },
                  spans: [
                    {
                      traceId: span.traceId,
                      spanId: span.spanId,
                      parentSpanId: span.parentSpanId || undefined,
                      name: span.name,
                      kind: 2,
                      startTimeUnixNano: String(span.startMs * 1e6),
                      endTimeUnixNano: String(span.endMs * 1e6),
                      attributes: Object.entries(span.attributes || {}).map(([k, v]) => ({
                        key: k,
                        value: typeof v === 'number' ? { intValue: String(Math.round(v)) } : { stringValue: String(v) },
                      })),
                      status: { code: span.statusCode >= 500 ? 2 : 1 },
                    },
                  ],
                },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(4000),
      });
    },
    { retries: 0, timeoutMs: 5000 }
  );
}

export function startSpan(name, { traceId, parentSpanId, attributes = {} } = {}) {
  const tId = traceId || randomHex(16);
  const sId = randomHex(8);
  const startMs = Date.now();
  const startHr = process.hrtime.bigint();

  return {
    traceId: tId,
    spanId: sId,
    parentSpanId: parentSpanId || '',
    end({ statusCode = 200, extraAttributes = {} } = {}) {
      const endMs = Date.now();
      const durationMs = Number((process.hrtime.bigint() - startHr) / 1000000n);
      recentLatencies.push(durationMs);
      if (recentLatencies.length > 200) recentLatencies.shift();

      const span = {
        traceId: tId,
        spanId: sId,
        parentSpanId: parentSpanId || '',
        name,
        startMs,
        endMs,
        durationMs,
        statusCode,
        attributes: { ...attributes, ...extraAttributes, 'http.status_code': statusCode },
        recordedAt: new Date(endMs).toISOString(),
      };

      if (durationMs >= SLOW_THRESHOLD_MS) {
        slowTraces.unshift(span);
        if (slowTraces.length > MAX_SLOW_TRACES) slowTraces.length = MAX_SLOW_TRACES;
        console.warn(`[OTEL/SLOW] ${name} ${durationMs}ms traceId=${tId} status=${statusCode}`);
        maybeExportOtlpSpan(span);
      }
      return span;
    },
  };
}

export function recordWebVital({ name, value, path }) {
  const key = String(name || '').toUpperCase();
  if (!webVitalsSamples[key]) return false;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return false;
  const list = webVitalsSamples[key];
  list.push({ value: num, path: String(path || '/'), at: Date.now() });
  if (list.length > 100) list.shift();
  return true;
}

function summarizeValues(arr) {
  if (!arr.length) return { count: 0, avg: 0, p75: 0, p95: 0 };
  const sorted = [...arr].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  const p75 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.75))];
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  return {
    count: sorted.length,
    avg: Math.round((sum / sorted.length) * 100) / 100,
    p75: Math.round(p75 * 100) / 100,
    p95: Math.round(p95 * 100) / 100,
  };
}

export function getTelemetrySummary() {
  const vitals = {};
  for (const [k, list] of Object.entries(webVitalsSamples)) {
    vitals[k] = summarizeValues(list.map((x) => x.value));
  }
  return {
    slowThresholdMs: SLOW_THRESHOLD_MS,
    backendLatency: summarizeValues(recentLatencies),
    slowTraces: slowTraces.slice(0, 15),
    webVitals: vitals,
  };
}
