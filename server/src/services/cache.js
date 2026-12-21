import net from 'net';
import tls from 'tls';

const MAX_MEM_ENTRIES = 1500;
const memStore = new Map();

let redisConfig = null;
let redisSocket = null;
let redisConnected = false;
let redisConnecting = null;
let redisBuffer = Buffer.alloc(0);
const pendingReplies = [];

const cacheStats = {
  backend: 'memory',
  hits: 0,
  misses: 0,
  sets: 0,
  deletes: 0,
};

function parseRedisUrl(rawUrl) {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    return {
      host: u.hostname,
      port: Number(u.port || 6379),
      password: u.password ? decodeURIComponent(u.password) : '',
      username: u.username ? decodeURIComponent(u.username) : '',
      db: u.pathname && u.pathname.length > 1 ? Number(u.pathname.slice(1)) : 0,
      useTls: u.protocol === 'rediss:',
    };
  } catch {
    return null;
  }
}

function encodeRespCommand(args) {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const str = String(arg ?? '');
    out += `$${Buffer.byteLength(str)}\r\n${str}\r\n`;
  }
  return Buffer.from(out, 'utf8');
}

function tryParseRespValue(buf, offset = 0) {
  if (offset >= buf.length) return null;
  const prefix = String.fromCharCode(buf[offset]);
  const lineEnd = buf.indexOf('\r\n', offset);
  if (lineEnd === -1) return null;

  if (prefix === '+' || prefix === '-' || prefix === ':') {
    const raw = buf.slice(offset + 1, lineEnd).toString('utf8');
    if (prefix === '-') {
      return { value: new Error(raw), nextOffset: lineEnd + 2, isError: true };
    }
    if (prefix === ':') {
      return { value: Number(raw), nextOffset: lineEnd + 2 };
    }
    return { value: raw, nextOffset: lineEnd + 2 };
  }

  if (prefix === '$') {
    const len = Number(buf.slice(offset + 1, lineEnd).toString('utf8'));
    if (len === -1) return { value: null, nextOffset: lineEnd + 2 };
    const bodyStart = lineEnd + 2;
    const bodyEnd = bodyStart + len;
    if (buf.length < bodyEnd + 2) return null;
    return {
      value: buf.slice(bodyStart, bodyEnd).toString('utf8'),
      nextOffset: bodyEnd + 2,
    };
  }

  if (prefix === '*') {
    const count = Number(buf.slice(offset + 1, lineEnd).toString('utf8'));
    if (count === -1) return { value: null, nextOffset: lineEnd + 2 };
    let cursor = lineEnd + 2;
    const items = [];
    for (let i = 0; i < count; i += 1) {
      const parsed = tryParseRespValue(buf, cursor);
      if (!parsed) return null;
      items.push(parsed.value);
      cursor = parsed.nextOffset;
    }
    return { value: items, nextOffset: cursor };
  }

  return { value: null, nextOffset: lineEnd + 2 };
}

function flushRedisQueue(err) {
  while (pendingReplies.length > 0) {
    const p = pendingReplies.shift();
    clearTimeout(p.timer);
    p.reject(err);
  }
}

async function ensureRedisConnection() {
  if (!redisConfig) return null;
  if (redisConnected && redisSocket && !redisSocket.destroyed) return redisSocket;
  if (redisConnecting) return redisConnecting;

  redisConnecting = new Promise((resolve) => {
    const onFail = () => {
      redisConnected = false;
      redisConnecting = null;
      if (redisSocket && !redisSocket.destroyed) redisSocket.destroy();
      redisSocket = null;
      flushRedisQueue(new Error('Redis disconnected'));
      resolve(null);
    };

    const socket = redisConfig.useTls
      ? tls.connect({ host: redisConfig.host, port: redisConfig.port, servername: redisConfig.host })
      : net.createConnection({ host: redisConfig.host, port: redisConfig.port });

    const connectTimer = setTimeout(() => {
      onFail();
    }, 3000);
    connectTimer.unref?.();

    socket.on('data', (chunk) => {
      redisBuffer = Buffer.concat([redisBuffer, chunk]);
      while (pendingReplies.length > 0) {
        const parsed = tryParseRespValue(redisBuffer, 0);
        if (!parsed) break;
        redisBuffer = redisBuffer.slice(parsed.nextOffset);
        const item = pendingReplies.shift();
        clearTimeout(item.timer);
        if (parsed.isError) item.reject(parsed.value);
        else item.resolve(parsed.value);
      }
    });

    socket.on('error', () => onFail());
    socket.on('close', () => {
      redisConnected = false;
      redisSocket = null;
      flushRedisQueue(new Error('Redis connection closed'));
    });

    socket.on('connect', async () => {
      clearTimeout(connectTimer);
      redisSocket = socket;
      redisConnected = true;
      redisBuffer = Buffer.alloc(0);
      try {
        if (redisConfig.password) {
          const authArgs = redisConfig.username
            ? ['AUTH', redisConfig.username, redisConfig.password]
            : ['AUTH', redisConfig.password];
          await sendRedisCommand(authArgs);
        }
        if (redisConfig.db > 0) {
          await sendRedisCommand(['SELECT', String(redisConfig.db)]);
        }
        cacheStats.backend = 'redis';
        redisConnecting = null;
        resolve(socket);
      } catch {
        onFail();
      }
    });
  });

  return redisConnecting;
}

function sendRedisCommand(args) {
  return new Promise((resolve, reject) => {
    if (!redisSocket || redisSocket.destroyed) {
      return reject(new Error('Redis socket unavailable'));
    }
    const timer = setTimeout(() => {
      const idx = pendingReplies.findIndex((p) => p.reject === reject);
      if (idx !== -1) pendingReplies.splice(idx, 1);
      reject(new Error('Redis command timeout'));
    }, 1500);
    timer.unref?.();
    pendingReplies.push({ resolve, reject, timer });
    redisSocket.write(encodeRespCommand(args));
  });
}

async function execRedis(args) {
  const sock = await ensureRedisConnection();
  if (!sock) return null;
  try {
    return await sendRedisCommand(args);
  } catch {
    return null;
  }
}

export async function initCache(redisUrl = process.env.REDIS_URL || '') {
  redisConfig = parseRedisUrl(String(redisUrl || '').trim());
  if (redisConfig) {
    const sock = await ensureRedisConnection();
    if (sock) {
      console.log(`Cache connected to Redis (${redisConfig.host}:${redisConfig.port})`);
      return 'redis';
    }
    console.warn('REDIS_URL unreachable; using fast in-memory LRU cache fallback.');
  }
  cacheStats.backend = 'memory';
  return 'memory';
}

function memSet(key, value, ttlMs) {
  if (memStore.size >= MAX_MEM_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of memStore.entries()) {
      if (now >= v.expiresAt || memStore.size >= MAX_MEM_ENTRIES) {
        memStore.delete(k);
        if (memStore.size < MAX_MEM_ENTRIES - 100) break;
      }
    }
  }
  memStore.delete(key);
  memStore.set(key, {
    value,
    expiresAt: Date.now() + Math.max(500, ttlMs),
  });
}

export async function cacheGet(key) {
  const k = String(key);
  if (redisConfig) {
    const raw = await execRedis(['GET', k]);
    if (raw !== null && raw !== undefined) {
      cacheStats.hits += 1;
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    }
  }
  const entry = memStore.get(k);
  if (!entry || Date.now() >= entry.expiresAt) {
    if (entry) memStore.delete(k);
    cacheStats.misses += 1;
    return null;
  }
  // LRU bump
  memStore.delete(k);
  memStore.set(k, entry);
  cacheStats.hits += 1;
  return entry.value;
}

export async function cacheSet(key, value, ttlSeconds = 30) {
  const k = String(key);
  const ttlMs = Math.max(1, Number(ttlSeconds || 30)) * 1000;
  cacheStats.sets += 1;
  memSet(k, value, ttlMs);
  if (redisConfig) {
    await execRedis(['SET', k, JSON.stringify(value), 'EX', String(Math.ceil(ttlMs / 1000))]);
  }
}

export async function cacheGetOrSet(key, ttlSeconds, loaderFn) {
  const cached = await cacheGet(key);
  if (cached !== null) return cached;
  const fresh = await loaderFn();
  if (fresh !== undefined && fresh !== null) {
    await cacheSet(key, fresh, ttlSeconds);
  }
  return fresh;
}

export async function cacheDel(key) {
  const k = String(key);
  cacheStats.deletes += 1;
  memStore.delete(k);
  if (redisConfig) {
    await execRedis(['DEL', k]);
  }
}

export async function cacheInvalidatePrefix(prefix) {
  const p = String(prefix || '');
  if (!p) return;
  for (const k of memStore.keys()) {
    if (k.startsWith(p)) memStore.delete(k);
  }
  if (redisConfig) {
    const keys = await execRedis(['KEYS', `${p}*`]);
    if (Array.isArray(keys) && keys.length > 0) {
      await execRedis(['DEL', ...keys]);
    }
  }
}

export async function cacheTtl(key) {
  const k = String(key);
  if (redisConfig) {
    const r = await execRedis(['TTL', k]);
    if (typeof r === 'number' && r > 0) return r;
  }
  const entry = memStore.get(k);
  if (!entry) return 0;
  const rem = Math.ceil((entry.expiresAt - Date.now()) / 1000);
  return rem > 0 ? rem : 0;
}

export function getCacheStats() {
  const total = cacheStats.hits + cacheStats.misses;
  return {
    ...cacheStats,
    keysInMemory: memStore.size,
    hitRatePercent: total > 0 ? Math.round((cacheStats.hits / total) * 1000) / 10 : 0,
  };
}
