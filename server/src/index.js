import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import { env, getTodayIST, getWeekdayIST } from './config/env.js';
import { db, initDatabase } from './db/store.js';
import { isCashfreeConfigured } from './services/cashfree.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import bookingRoutes from './routes/bookings.js';
import paymentRoutes from './routes/payment.js';
import adminRoutes from './routes/admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootIndexHtml = path.resolve(__dirname, '..', '..', 'index.html');

const app = express();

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

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payment/cashfree', paymentRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.get('*', (_req, res) => {
  res.sendFile(rootIndexHtml);
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled server error:', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error.' });
});

initDatabase()
  .then(() => {
    app.listen(env.port, () => {
      console.log(
        `LaundryShare server running on http://localhost:${env.port} (${db.isMongo() ? 'MongoDB' : 'In-Memory'} | Cashfree: ${env.cashfreeEnv}${isCashfreeConfigured() ? ' configured' : ' unconfigured'})`
      );
    });
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
