import express from 'express';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type { PlayerCount, Suit, ThreePlayerMode } from './src/game/types.ts';
import { RoomManager } from './server/roomManager.ts';
import {
  claimInitialAdminCredentials,
  clearFailedAttempts,
  createAdminSession,
  getAdminAuthStatus,
  isAdminAuthConfigured,
  isRateLimited,
  recordFailedAttempt,
  revokeAdminSession,
  updateAdminCredentials,
  verifyAdminCredentials,
  verifyAdminSession,
} from './server/adminAuth.ts';
import { AnnouncementsStore } from './server/announcementsStore.ts';
import {
  getCachedProjectZip,
  getProjectPackageStats,
} from './server/zipBuilder.ts';
import {
  ANDROID_PACKAGE_ID,
  ANDROID_VERSION_CODE,
  APP_VERSION,
  PREVIOUS_VERSION,
} from './src/game/version.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

export interface LanAddressInfo {
  name: string;
  address: string;
}

export function getLanAddresses(): LanAddressInfo[] {
  const ifaces = os.networkInterfaces();
  const list: LanAddressInfo[] = [];
  for (const [name, entries] of Object.entries(ifaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal && entry.address) {
        list.push({ name, address: entry.address });
      }
    }
  }
  list.sort((a, b) => {
    const aScore = a.address.startsWith('192.168.') ? 0 : a.address.startsWith('10.') ? 1 : 2;
    const bScore = b.address.startsWith('192.168.') ? 0 : b.address.startsWith('10.') ? 1 : 2;
    return aScore - bScore;
  });
  return list;
}

interface ClientSocketMeta {
  ws: WebSocket;
  roomCode: string | null;
  token: string | null;
  isAlive: boolean;
}

const clients = new Set<ClientSocketMeta>();

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function detachSocketFromPreviousRoom(
  meta: ClientSocketMeta,
  roomManager: RoomManager,
  nextRoomCode?: string
) {
  const prevRoom = meta.roomCode;
  const prevToken = meta.token;
  if (!prevRoom || !prevToken) return;
  if (nextRoomCode && prevRoom === nextRoomCode) return;

  meta.roomCode = null;
  const stillConnected = Array.from(clients).some(
    (c) => c !== meta && c.roomCode === prevRoom && c.token === prevToken
  );
  if (!stillConnected) {
    roomManager.setConnected(prevRoom, prevToken, false);
  }
}

function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  if (
    origin === 'https://appassets.androidplatform.net' ||
    origin === 'capacitor://localhost' ||
    origin === 'ionic://localhost' ||
    origin.startsWith('http://localhost:') ||
    origin.startsWith('http://127.0.0.1:') ||
    origin.startsWith('http://192.168.') ||
    origin.startsWith('http://10.') ||
    origin.startsWith('http://172.')
  ) {
    return true;
  }
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && origin === appUrl) return true;
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return extra.includes(origin);
}

const announcementsStore = new AnnouncementsStore();

function broadcastAnnouncementToAllClients(payload: unknown) {
  for (const client of clients) {
    sendJson(client.ws, payload);
  }
}

const roomManager = new RoomManager((roomCode) => {
  for (const client of clients) {
    if (client.roomCode === roomCode && client.token) {
      const view = roomManager.buildViewForToken(roomCode, client.token);
      if (view) {
        sendJson(client.ws, { type: 'room:state', room: view });
      }
    }
  }
});

// Clean up idle rooms periodically
setInterval(() => {
  roomManager.pruneStaleRooms();
}, 15 * 60 * 1000).unref();

function buildProjectInfoPayload() {
  const pkg = getProjectPackageStats(__dirname);
  return {
    currentVersion: APP_VERSION,
    previousVersion: PREVIOUS_VERSION,
    androidPackageId: ANDROID_PACKAGE_ID,
    androidVersionCode: ANDROID_VERSION_CODE,
    zipFileCount: pkg.zipFileCount,
    androidFileCount: pkg.androidFileCount,
    distBundled: pkg.distBundled,
    apkReady: pkg.apkReady,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isOriginAllowed(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader(
        'Access-Control-Expose-Headers',
        'Content-Disposition, Content-Length, X-Zip-Total-Bytes, X-Zip-Total-Chunks, X-Zip-Chunk-Index'
      );
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'local', serverTime: Date.now() });
  });

  app.get('/api/announcements', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      announcements: announcementsStore.list(),
      serverTime: Date.now(),
    });
  });

  app.get('/api/lan-info', (_req, res) => {
    res.json({
      ok: true,
      port: PORT,
      defaultHotspotPort: 8765,
      addresses: getLanAddresses(),
      serverTime: Date.now(),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({
      ok: true,
      rooms: roomManager.listActiveRoomSummaries(),
    });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const summary = roomManager.getRoomSummary(req.params.code);
    if (!summary) {
      res.status(404).json({ ok: false, error: 'اتاق پیدا نشد' });
      return;
    }
    res.json({ ok: true, room: summary });
  });

  app.get('/api/project/info', (req, res) => {
    const status = getAdminAuthStatus();
    const session = verifyAdminSession(req);
    if (!session) {
      res.json({
        ok: true,
        authRequired: true,
        needsSetup: status.needsSetup,
        projectInfo: buildProjectInfoPayload(),
      });
      return;
    }
    res.json({
      ok: true,
      authRequired: true,
      needsSetup: false,
      username: session.username,
      stats: roomManager.getStats(clients.size),
      projectInfo: buildProjectInfoPayload(),
      announcements: announcementsStore.list(),
    });
  });

  app.post('/api/admin/setup', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'تلاش‌های ناموفق زیاد بوده است؛ چند دقیقه بعد دوباره امتحان کنید',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const claimed = claimInitialAdminCredentials(username, password);
    if (!claimed.ok) {
      res.status(claimed.status).json({ ok: false, error: claimed.error });
      return;
    }

    clearFailedAttempts(clientIp);
    const session = createAdminSession(claimed.username);
    res.status(201).json({
      ok: true,
      token: session.token,
      username: claimed.username,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const status = getAdminAuthStatus();
    if (status.needsSetup) {
      res.status(428).json({
        ok: false,
        needsSetup: true,
        error: 'ابتدا نام کاربری و رمز عبور مالکیت را تعریف کنید',
      });
      return;
    }

    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'تلاش‌های ناموفق زیاد بوده است؛ چند دقیقه بعد دوباره امتحان کنید',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!verifyAdminCredentials(username, password)) {
      recordFailedAttempt(clientIp);
      res.status(401).json({
        ok: false,
        error: 'نام کاربری یا رمز عبور اشتباه است',
      });
      return;
    }

    clearFailedAttempts(clientIp);
    const session = createAdminSession(username.trim());
    res.json({
      ok: true,
      token: session.token,
      username: username.trim(),
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/logout', (req, res) => {
    revokeAdminSession(req);
    res.json({ ok: true });
  });

  app.post('/api/admin/change-credentials', (req, res) => {
    const session = verifyAdminSession(req);
    if (!session) {
      res.status(401).json({ ok: false, error: 'ابتدا وارد پنل مالکیت شوید' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newUsername = typeof body.newUsername === 'string' ? body.newUsername : session.username;
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    const updated = updateAdminCredentials(currentPassword, newUsername, newPassword);
    if (!updated.ok) {
      res.status(updated.status).json({ ok: false, error: updated.error });
      return;
    }
    session.username = updated.username;
    res.json({ ok: true, username: updated.username });
  });

  app.get('/api/admin/stats', (req, res) => {
    const session = verifyAdminSession(req);
    if (!session) {
      res.status(401).json({ ok: false, error: 'نیاز به ورود مجدد به پنل مالکیت است' });
      return;
    }
    res.json({
      ok: true,
      username: session.username,
      stats: roomManager.getStats(clients.size),
      projectInfo: buildProjectInfoPayload(),
      announcements: announcementsStore.list(),
    });
  });

  app.post('/api/admin/announcements', (req, res) => {
    const session = verifyAdminSession(req);
    if (!session) {
      res.status(401).json({ ok: false, error: 'ابتدا وارد پنل مالکیت شوید' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title : '';
    const text = typeof body.body === 'string' ? body.body : '';
    const result = announcementsStore.publish(title, text, session.username);
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }

    broadcastAnnouncementToAllClients({
      type: 'announcement:new',
      announcement: result.announcement,
    });
    broadcastAnnouncementToAllClients({
      type: 'announcements:list',
      announcements: announcementsStore.list(),
    });

    res.status(201).json({
      ok: true,
      announcement: result.announcement,
      announcements: announcementsStore.list(),
    });
  });

  app.delete('/api/admin/announcements/:id', (req, res) => {
    const session = verifyAdminSession(req);
    if (!session) {
      res.status(401).json({ ok: false, error: 'ابتدا وارد پنل مالکیت شوید' });
      return;
    }
    const deleted = announcementsStore.remove(String(req.params.id || ''));
    if (!deleted) {
      res.status(404).json({ ok: false, error: 'اعلان مورد نظر یافت نشد' });
      return;
    }
    const latest = announcementsStore.list();
    broadcastAnnouncementToAllClients({
      type: 'announcements:list',
      announcements: latest,
    });
    res.json({ ok: true, announcements: latest });
  });

  const handleProjectZipDownload = (req: express.Request, res: express.Response) => {
    if (!isAdminAuthConfigured() || !verifyAdminSession(req)) {
      res.status(401).json({ ok: false, error: 'برای دریافت فایل پروژه ابتدا وارد پنل مالکیت شوید' });
      return;
    }
    try {
      const zip = getCachedProjectZip(__dirname);
      const totalBytes = zip.buffer.length;
      const requestedChunkSize = Number(req.query.chunkSize);
      const chunkSize =
        Number.isFinite(requestedChunkSize) && requestedChunkSize > 0
          ? Math.min(Math.max(Math.floor(requestedChunkSize), 1024 * 1024), 16 * 1024 * 1024)
          : 8 * 1024 * 1024;
      const totalChunks = Math.max(1, Math.ceil(totalBytes / chunkSize));
      const filename = `hokm-project-v${APP_VERSION}-android.zip`;

      if (req.query.meta === '1') {
        res.setHeader('Cache-Control', 'no-store');
        res.json({
          ok: true,
          filename,
          totalBytes,
          chunkSize,
          totalChunks,
          fileCount: zip.fileCount,
          androidFileCount: zip.androidFileCount,
          distBundled: zip.distBundled,
        });
        return;
      }

      if (req.query.chunk !== undefined) {
        const chunkIdx = Number(req.query.chunk);
        if (!Number.isInteger(chunkIdx) || chunkIdx < 0 || chunkIdx >= totalChunks) {
          res.status(400).json({ ok: false, error: 'شماره بخش فایل نامعتبر است' });
          return;
        }
        const start = chunkIdx * chunkSize;
        const end = Math.min(start + chunkSize, totalBytes);
        const slice = zip.buffer.subarray(start, end);
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Length', String(slice.length));
        res.setHeader('X-Zip-Total-Bytes', String(totalBytes));
        res.setHeader('X-Zip-Total-Chunks', String(totalChunks));
        res.setHeader('X-Zip-Chunk-Index', String(chunkIdx));
        res.setHeader('Cache-Control', 'no-store');
        res.send(slice);
        return;
      }

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(totalBytes));
      res.setHeader('Cache-Control', 'no-store');
      res.send(zip.buffer);
    } catch (err) {
      console.error('Failed to build project zip:', err);
      res.status(500).json({ ok: false, error: 'خطا در آماده‌سازی فایل ZIP' });
    }
  };

  app.get('/api/project/zip', handleProjectZipDownload);
  app.get('/api/admin/project.zip', handleProjectZipDownload);

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  // Server-side WS heartbeat to detect dead local Wi-Fi sockets promptly
  const wsHeartbeat = setInterval(() => {
    for (const meta of clients) {
      if (!meta.isAlive) {
        meta.ws.terminate();
        continue;
      }
      meta.isAlive = false;
      try {
        meta.ws.ping();
      } catch {
        meta.ws.terminate();
      }
    }
  }, 15000);
  wsHeartbeat.unref();

  wss.on('connection', (ws) => {
    const meta: ClientSocketMeta = { ws, roomCode: null, token: null, isAlive: true };
    clients.add(meta);

    sendJson(ws, {
      type: 'announcements:list',
      announcements: announcementsStore.list(),
    });

    ws.on('pong', () => {
      meta.isAlive = true;
    });

    ws.on('message', (raw) => {
      meta.isAlive = true;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        sendJson(ws, { type: 'error', message: 'درخواست نامعتبر' });
        return;
      }

      const type = String(msg.type || '');

      if (type === 'ping') {
        sendJson(ws, { type: 'pong', serverTime: Date.now() });
        return;
      }

      if (type === 'room:create') {
        const count = Number(msg.playerCount);
        const playerCount: PlayerCount =
          count === 2 || count === 3 || count === 4 || count === 6 ? count : 4;
        const threePlayerMode: ThreePlayerMode =
          msg.threePlayerMode === 'jarimeh' ? 'jarimeh' : 'normal';
        const playerName = String(msg.playerName || 'میزبان');
        const token = typeof msg.playerToken === 'string' ? msg.playerToken : undefined;
        detachSocketFromPreviousRoom(meta, roomManager);
        const created = roomManager.createRoom(playerCount, playerName, token, threePlayerMode);
        meta.roomCode = created.roomCode;
        meta.token = created.playerToken;
        sendJson(ws, {
          type: 'room:joined',
          playerToken: created.playerToken,
          room: created.view,
        });
        return;
      }

      if (type === 'room:join') {
        const roomCode = String(msg.roomCode || '');
        const playerName = String(msg.playerName || 'بازیکن');
        const token = typeof msg.playerToken === 'string' ? msg.playerToken : undefined;
        const res = roomManager.joinRoom(roomCode, playerName, token);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error });
          return;
        }
        detachSocketFromPreviousRoom(meta, roomManager, res.roomCode);
        meta.roomCode = res.roomCode;
        meta.token = res.playerToken;
        sendJson(ws, {
          type: 'room:joined',
          playerToken: res.playerToken,
          room: res.view,
        });
        return;
      }

      if (type === 'room:reconnect') {
        const roomCode = String(msg.roomCode || '');
        const playerName = typeof msg.playerName === 'string' ? msg.playerName : undefined;
        const token = typeof msg.playerToken === 'string' ? msg.playerToken : undefined;
        const res = roomManager.reconnectRoom(roomCode, token, playerName);
        if (!res.ok) {
          sendJson(ws, {
            type: 'reconnect:failed',
            roomCode,
            message: res.error,
          });
          return;
        }
        detachSocketFromPreviousRoom(meta, roomManager, res.roomCode);
        meta.roomCode = res.roomCode;
        meta.token = res.playerToken;
        sendJson(ws, {
          type: 'room:joined',
          playerToken: res.playerToken,
          room: res.view,
        });
        return;
      }

      if (type === 'room:leave') {
        if (meta.roomCode && meta.token) {
          const prevCode = meta.roomCode;
          const prevToken = meta.token;
          meta.roomCode = null;
          roomManager.leaveRoom(prevCode, prevToken);
        }
        sendJson(ws, { type: 'room:left' });
        return;
      }

      if (!meta.roomCode || !meta.token) {
        sendJson(ws, { type: 'error', message: 'ابتدا وارد یک اتاق شوید' });
        return;
      }

      if (type === 'chat:send') {
        const text = typeof msg.text === 'string' ? msg.text : '';
        const res = roomManager.handleSendChat(meta.roomCode, meta.token, text);
        if (!res.ok) sendJson(ws, { type: 'error', message: res.error });
        return;
      }

      if (type === 'room:fill_bots') {
        const res = roomManager.fillBots(meta.roomCode, meta.token);
        if (!res.ok) sendJson(ws, { type: 'error', message: res.error });
        return;
      }

      if (type === 'room:kick_slot') {
        const slotIndex = Number(msg.slotIndex);
        const res = roomManager.kickOrClearSlot(meta.roomCode, meta.token, slotIndex);
        if (!res.ok) sendJson(ws, { type: 'error', message: res.error });
        return;
      }

      if (type === 'room:replace_bot') {
        const slotIndex = Number(msg.slotIndex);
        const res = roomManager.replaceDisconnectedWithBot(meta.roomCode, meta.token, slotIndex);
        if (!res.ok) sendJson(ws, { type: 'error', message: res.error });
        return;
      }

      if (type === 'room:start') {
        const res = roomManager.startMatch(meta.roomCode, meta.token);
        if (!res.ok) sendJson(ws, { type: 'error', message: res.error });
        return;
      }

      if (type === 'game:choose_hokm') {
        const suit = String(msg.suit || '') as Suit;
        if (!['spades', 'hearts', 'diamonds', 'clubs'].includes(suit)) {
          sendJson(ws, { type: 'error', message: 'خال حکم نامعتبر است' });
          return;
        }
        const res = roomManager.handleChooseHokm(meta.roomCode, meta.token, suit);
        if (!res.ok) sendJson(ws, { type: 'error', message: res.error });
        return;
      }

      if (type === 'game:discard2p') {
        const cardIds = Array.isArray(msg.cardIds)
          ? msg.cardIds.map((v) => String(v))
          : [];
        const res = roomManager.handleDiscard2P(meta.roomCode, meta.token, cardIds);
        if (!res.ok) sendJson(ws, { type: 'error', message: res.error });
        return;
      }

      if (type === 'game:draw2p') {
        const keep = Boolean(msg.keep);
        const res = roomManager.handleDrawDecision2P(meta.roomCode, meta.token, keep);
        if (!res.ok) sendJson(ws, { type: 'error', message: res.error });
        return;
      }

      if (type === 'game:play_card') {
        const cardId = String(msg.cardId || '');
        const res = roomManager.handlePlayCard(meta.roomCode, meta.token, cardId);
        if (!res.ok) sendJson(ws, { type: 'error', message: res.error });
        return;
      }

      if (type === 'game:jarimeh_give') {
        const cardId = String(msg.cardId || '');
        const res = roomManager.handleJarimehGiveCard(meta.roomCode, meta.token, cardId);
        if (!res.ok) sendJson(ws, { type: 'error', message: res.error });
        return;
      }

      if (type === 'game:jarimeh_return') {
        const cardId = String(msg.cardId || '');
        const res = roomManager.handleJarimehReturnCard(meta.roomCode, meta.token, cardId);
        if (!res.ok) sendJson(ws, { type: 'error', message: res.error });
        return;
      }

      if (type === 'game:next_hand') {
        const res = roomManager.handleNextHand(meta.roomCode, meta.token);
        if (!res.ok) sendJson(ws, { type: 'error', message: res.error });
        return;
      }
    });

    ws.on('close', () => {
      clients.delete(meta);
      if (meta.roomCode && meta.token) {
        const stillConnected = Array.from(clients).some(
          (c) => c.roomCode === meta.roomCode && c.token === meta.token
        );
        if (!stillConnected) {
          roomManager.setConnected(meta.roomCode, meta.token, false);
        }
      }
    });
  });

  const handleShutdown = () => {
    roomManager.dispose();
    clearInterval(wsHeartbeat);
    process.exit(0);
  };
  process.once('SIGTERM', handleShutdown);
  process.once('SIGINT', handleShutdown);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`HOKM local server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start HOKM server:', err);
  process.exit(1);
});
