import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import { env, getTodayIST, getWeekdayIST } from './config/env.js';
import { db, initDatabase } from './db/store.js';
import { isCashfreeConfigured } from './services/cashfree.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { sanitizeInputsMiddleware } from './middleware/sanitize.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import bookingRoutes from './routes/bookings.js';
import paymentRoutes from './routes/payment.js';
import adminRoutes from './routes/admin.js';
import ticketRoutes from './routes/tickets.js';
import feedbackRoutes from './routes/feedback.js';
import {
  approveAllPendingUsersAndNotify,
  approveUserByIdAndNotify,
  runScheduledApprovalDigest,
  verifyAdminApprovalActionToken,
} from './services/approvalDigest.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootIndexHtml = path.resolve(__dirname, '..', '..', 'index.html');
const rawIndexHtml = fs.readFileSync(rootIndexHtml);
const gzippedIndexHtml = zlib.gzipSync(rawIndexHtml);

const app = express();
app.set('trust proxy', 1);

// Built-in lightweight gzip compression for fast HTML & JSON delivery
app.use((req, res, next) => {
  const accept = String(req.headers['accept-encoding'] || '');
  if (!accept.includes('gzip') || req.method === 'HEAD') return next();
  const origSend = res.send.bind(res);
  res.send = (body) => {
    if (res.headersSent) return origSend(body);
    const type = String(res.getHeader('Content-Type') || '');
    const isCompressible =
      typeof body === 'string' ||
      Buffer.isBuffer(body) ||
      type.includes('json') ||
      type.includes('text') ||
      type.includes('xml');
    if (!isCompressible) return origSend(body);
    const raw = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
    if (raw.length < 1024) return origSend(body);
    try {
      const zipped = zlib.gzipSync(raw);
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', zipped.length);
      return res.end(zipped);
    } catch {
      return origSend(body);
    }
  };
  next();
});

// Basic security headers (without CSP so Cashfree JS v3 SDK iframe works cleanly)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const allowedOrigins = new Set([
  'http://localhost:5000',
  'http://127.0.0.1:5000',
  ...(env.clientUrl ? [env.clientUrl.replace(/\/$/, '')] : []),
]);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const clean = origin.replace(/\/$/, '');
      if (
        allowedOrigins.has(clean) ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(clean) ||
        /^https:\/\/[a-z0-9-]+\.onrender\.com$/i.test(clean)
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(
  express.json({
    limit: '10mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf.toString('utf8');
    },
  })
);
app.use(sanitizeInputsMiddleware);

const authLimiter = createRateLimiter({ windowMs: 60000, max: 40, keyPrefix: 'auth' });
const paymentLimiter = createRateLimiter({ windowMs: 60000, max: 30, keyPrefix: 'pay' });

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    database: db.isMongo() ? 'mongodb' : 'in-memory',
    cashfreeMode: env.cashfreeEnv,
    cashfreeConfigured: isCashfreeConfigured(),
    todayIST: getTodayIST(),
    todayWeekdayIST: getWeekdayIST(),
  });
});

app.use('/api', (req, res, next) => {
  const start = Date.now();
  const pathUrl = req.originalUrl.split('?')[0];
  console.log(`[API ->] ${req.method} ${pathUrl}`);
  res.on('finish', () => {
    const ms = Date.now() - start;
    console.log(`[API <-] ${req.method} ${pathUrl} ${res.statusCode} (${ms}ms)`);
  });
  next();
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/reset-password-google', authLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payment/cashfree/create-order', paymentLimiter);
app.use('/api/payment/cashfree/verify', paymentLimiter);
app.use('/api/payment/cashfree', paymentRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/feedback', feedbackRoutes);
app.get('/api/admin/one-click-approve', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const renderPage = (title, msg, ok = true) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${esc(title)} — LaundryShare</title></head>
<body style="font-family:Inter,Arial,sans-serif;background:#f9f8f6;color:#18181b;padding:32px 16px;">
<div style="max-width:480px;margin:40px auto;background:#fff;border:1px solid #e6e4df;border-radius:16px;padding:28px;">
  <div style="font-size:12px;font-weight:700;color:${ok ? '#15803d' : '#b91c1c'};text-transform:uppercase;margin-bottom:8px;">${ok ? 'One-Click Approval Complete' : 'Approval Link Invalid'}</div>
  <h1 style="margin:0 0 12px;font-size:20px;">${esc(title)}</h1>
  <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#52525b;">${msg}</p>
  <a href="/admin" style="display:inline-block;background:#d94e1f;color:#fff;text-decoration:none;font-weight:700;font-size:13px;padding:10px 18px;border-radius:10px;">Open Admin Control Center</a>
</div></body></html>`;

  try {
    const payload = verifyAdminApprovalActionToken(req.query?.token);
    if (!payload) {
      return res
        .status(400)
        .type('text/html')
        .send(renderPage('Link Expired or Invalid', 'This one-click approval link is invalid or expired (48h limit). Please open your Admin dashboard to review pending users.', false));
    }

    if (payload.act === 'approve_all') {
      const result = await approveAllPendingUsersAndNotify();
      const names = result.approved.map((u) => `${esc(u.name)} (${esc(u.email)})`).join(', ');
      const msg =
        result.approvedCount > 0
          ? `Approved <strong>${result.approvedCount}</strong> waiting student(s): ${names}.`
          : 'No waiting students remained pending approval.';
      return res.type('text/html').send(renderPage('All Waiting Students Approved', msg, true));
    }

    const resOne = await approveUserByIdAndNotify(payload.uid);
    if (!resOne.found) {
      return res
        .status(404)
        .type('text/html')
        .send(renderPage('Student Not Found', 'This student account no longer exists.', false));
    }
    const u = resOne.user;
    const msg = resOne.alreadyApproved
      ? `<strong>${esc(u.name)}</strong> (${esc(u.email)}) was already permanently approved.`
      : `<strong>${esc(u.name)}</strong> (${esc(u.email)}, Reg: ${esc(u.registrationNumber || 'N/A')}) is now permanently approved and notified by email.`;
    return res.type('text/html').send(renderPage(resOne.alreadyApproved ? 'Already Approved' : 'Student Approved', msg, true));
  } catch (err) {
    return res
      .status(500)
      .type('text/html')
      .send(renderPage('Approval Error', esc(err.message || 'Could not complete approval.'), false));
  }
});

app.get('/api/cron/approval-digest', async (req, res) => {
  try {
    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const host = req.get('host');
    const baseUrl =
      host && !host.includes('localhost') && !host.includes('127.0.0.1')
        ? `${proto}://${host}`
        : undefined;
    const result = await runScheduledApprovalDigest({ force: false, baseUrl });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Approval digest check failed.' });
  }
});

app.use('/api/admin', adminRoutes);
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.get('/favicon.ico', (_req, res) => {
  res.status(204).end();
});

app.get('/robots.txt', (req, res) => {
  const host = req.get('host');
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
  const baseUrl = host ? `${proto}://${host}` : 'https://laundry-sharing-platform.onrender.com';
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nAllow: /contact\nAllow: /terms\nAllow: /refunds\nAllow: /privacy\nSitemap: ${baseUrl}/sitemap.xml\n`
  );
});

app.get('/sitemap.xml', (req, res) => {
  const host = req.get('host');
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
  const baseUrl = host ? `${proto}://${host}` : 'https://laundry-sharing-platform.onrender.com';
  const urls = ['/', '/contact', '/terms', '/refunds', '/privacy'];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(
      (p) =>
        `  <url>\n    <loc>${baseUrl}${p}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>${p === '/' ? '1.0' : '0.8'}</priority>\n  </url>`
    )
    .join('\n')}\n</urlset>\n`;
  res.type('application/xml').send(xml);
});

app.get('*', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  const accept = String(req.headers['accept-encoding'] || '');
  if (accept.includes('gzip')) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Length', gzippedIndexHtml.length);
    return res.end(gzippedIndexHtml);
  }
  res.setHeader('Content-Length', rawIndexHtml.length);
  return res.end(rawIndexHtml);
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled server error:', err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error.' });
});

initDatabase()
  .then(() => {
    const server = app.listen(env.port, () => {
      console.log(
        `LaundryShare server running on http://localhost:${env.port} (${db.isMongo() ? 'MongoDB' : 'In-Memory'} | Cashfree: ${env.cashfreeEnv}${isCashfreeConfigured() ? ' configured' : ' unconfigured'})`
      );
    });
    server.keepAliveTimeout = 65000;
    server.headersTimeout = 66000;

    if (process.env.NODE_ENV !== 'test') {
      setTimeout(() => {
        runScheduledApprovalDigest({ force: false }).catch((err) => {
          console.error('[DIGEST] Initial check error:', err.message);
        });
      }, 15000).unref();
      setInterval(() => {
        runScheduledApprovalDigest({ force: false }).catch((err) => {
          console.error('[DIGEST] Interval check error:', err.message);
        });
      }, 5 * 60 * 1000).unref();
    }
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
