import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  ClientToServerMessage,
  RemoteRunnerMotion,
  RoomMatchSettings,
  RoomMember,
  RoomSnapshot,
  ServerToClientMessage,
} from './src/game/roomTypes.ts';
import type { CharacterAppearance, StageId } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALL_STAGE_IDS: StageId[] = [
  'obstacle_sprint',
  'whirly_seesaw',
  'hex_drop',
  'jump_sweeper',
  'crown_blitz',
];

interface ClientConnection {
  clientId: string;
  ws: WebSocket;
  roomCode: string | null;
}

interface ServerRoom {
  roomCode: string;
  hostClientId: string;
  status: 'waiting' | 'playing' | 'round_result' | 'podium';
  settings: RoomMatchSettings;
  playlist: StageId[];
  currentRoundIdx: number;
  matchSeed: number;
  members: Map<string, RoomMember>;
  motions: Map<string, RemoteRunnerMotion>;
  dirtyMotions: boolean;
}

const clients = new Map<string, ClientConnection>();
const rooms = new Map<string, ServerRoom>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_ALPHABET[crypto.randomInt(ROOM_CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `R${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

function sanitizeNickname(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 24);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeAppearance(raw: unknown): CharacterAppearance {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<CharacterAppearance>;
  const hexRe = /^#[0-9a-fA-F]{6}$/;
  const patterns = ['solid', 'twotone', 'stripe', 'star'];
  const visors = ['classic', 'happy', 'cool', 'wink'];
  const hats = ['none', 'crown', 'cap', 'antenna', 'halo', 'horns'];
  return {
    bodyColor: typeof input.bodyColor === 'string' && hexRe.test(input.bodyColor) ? input.bodyColor : '#f43f5e',
    pattern: patterns.includes(String(input.pattern)) ? (input.pattern as CharacterAppearance['pattern']) : 'twotone',
    patternColor:
      typeof input.patternColor === 'string' && hexRe.test(input.patternColor) ? input.patternColor : '#fef08a',
    visorStyle: visors.includes(String(input.visorStyle))
      ? (input.visorStyle as CharacterAppearance['visorStyle'])
      : 'classic',
    hatType: hats.includes(String(input.hatType)) ? (input.hatType as CharacterAppearance['hatType']) : 'none',
  };
}

function sanitizeSettings(raw: unknown): RoomMatchSettings {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<RoomMatchSettings>;
  const validRounds = [1, 3, 5, 7];
  const roundCount = validRounds.includes(Number(input.roundCount))
    ? (Number(input.roundCount) as 1 | 3 | 5 | 7)
    : 3;
  const mode = input.mode === 'team_cumulative' ? 'team_cumulative' : 'solo_knockout';
  const teamCount = input.teamCount === 4 ? 4 : 2;
  const stagePickMode = input.stagePickMode === 'manual' ? 'manual' : 'random';
  const rawStages = Array.isArray(input.selectedStages) ? input.selectedStages : [];
  const selectedStages: StageId[] = [];
  for (let i = 0; i < roundCount; i++) {
    const candidate = rawStages[i];
    selectedStages.push(
      ALL_STAGE_IDS.includes(candidate as StageId)
        ? (candidate as StageId)
        : ALL_STAGE_IDS[i % ALL_STAGE_IDS.length]
    );
  }
  return {
    roundCount,
    mode,
    teamCount,
    teamElimination: Boolean(input.teamElimination),
    stagePickMode,
    selectedStages,
    teacherMode: input.teacherMode === 'player' ? 'player' : 'spectator',
    fillWithBots: input.fillWithBots !== false,
  };
}

function buildAuthoritativePlaylist(settings: RoomMatchSettings): StageId[] {
  const count = settings.roundCount;
  if (settings.stagePickMode === 'manual') {
    return settings.selectedStages.slice(0, count);
  }
  const racePool: StageId[] = ['obstacle_sprint', 'whirly_seesaw'];
  const survivalPool: StageId[] = ['hex_drop', 'jump_sweeper'];
  if (count === 1) {
    return [ALL_STAGE_IDS[crypto.randomInt(ALL_STAGE_IDS.length)]];
  }
  const playlist: StageId[] = [];
  for (let i = 0; i < count - 1; i++) {
    const pool = i % 2 === 0 ? racePool : survivalPool;
    let pick = pool[crypto.randomInt(pool.length)];
    if (playlist.length > 0 && playlist[playlist.length - 1] === pick) {
      pick = pool.find((s) => s !== pick) || pick;
    }
    playlist.push(pick);
  }
  const finalPool: StageId[] =
    settings.mode === 'team_cumulative' ? ['crown_blitz'] : ['crown_blitz', 'hex_drop', 'jump_sweeper'];
  playlist.push(finalPool[crypto.randomInt(finalPool.length)]);
  return playlist;
}

function serializeRoom(room: ServerRoom): RoomSnapshot {
  return {
    roomCode: room.roomCode,
    hostClientId: room.hostClientId,
    status: room.status,
    settings: room.settings,
    playlist: room.playlist,
    currentRoundIdx: room.currentRoundIdx,
    matchSeed: room.matchSeed,
    members: Array.from(room.members.values()),
  };
}

function sendMsg(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: ServerRoom, msg: ServerToClientMessage): void {
  const encoded = JSON.stringify(msg);
  for (const memberId of room.members.keys()) {
    const conn = clients.get(memberId);
    if (conn && conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(encoded);
    }
  }
}

function removeClientFromCurrentRoom(conn: ClientConnection): void {
  if (!conn.roomCode) return;
  const room = rooms.get(conn.roomCode);
  conn.roomCode = null;
  if (!room) return;

  if (room.hostClientId === conn.clientId) {
    // Teacher left -> close room and notify students
    room.members.delete(conn.clientId);
    broadcastRoom(room, { type: 'room:closed', reason: '교사가 방을 종료했습니다.' });
    for (const memberId of room.members.keys()) {
      const peer = clients.get(memberId);
      if (peer) peer.roomCode = null;
    }
    rooms.delete(room.roomCode);
    return;
  }

  room.members.delete(conn.clientId);
  room.motions.delete(conn.clientId);
  broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
}

function handleClientMessage(conn: ClientConnection, raw: string): void {
  let msg: ClientToServerMessage;
  try {
    msg = JSON.parse(raw) as ClientToServerMessage;
  } catch {
    return;
  }

  if (msg.type === 'room:create') {
    removeClientFromCurrentRoom(conn);
    const roomCode = generateRoomCode();
    const settings = sanitizeSettings(msg.settings);
    const hostMember: RoomMember = {
      clientId: conn.clientId,
      nickname: sanitizeNickname(msg.nickname, '선생님'),
      role: 'teacher',
      appearance: sanitizeAppearance(msg.appearance),
      teamId: null,
      connected: true,
      eliminated: false,
      cumulativeScore: 0,
      roundScore: 0,
      finished: false,
      finishTimeMs: null,
    };
    const room: ServerRoom = {
      roomCode,
      hostClientId: conn.clientId,
      status: 'waiting',
      settings,
      playlist: buildAuthoritativePlaylist(settings),
      currentRoundIdx: 0,
      matchSeed: crypto.randomInt(1, 999999),
      members: new Map([[conn.clientId, hostMember]]),
      motions: new Map(),
      dirtyMotions: false,
    };
    rooms.set(roomCode, room);
    conn.roomCode = roomCode;
    sendMsg(conn.ws, { type: 'room:joined', clientId: conn.clientId, room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'room:join') {
    const code = typeof msg.roomCode === 'string' ? msg.roomCode.trim().toUpperCase() : '';
    const room = rooms.get(code);
    if (!room) {
      sendMsg(conn.ws, {
        type: 'room:error',
        message: '방 코드를 찾을 수 없습니다. 교사가 방을 만든 뒤 안내한 코드를 입력해 주세요.',
      });
      return;
    }
    if (room.status !== 'waiting') {
      sendMsg(conn.ws, { type: 'room:error', message: '이미 게임이 진행 중인 방입니다. 다음 판 대기 시간에 입장해 주세요.' });
      return;
    }
    if (room.members.size >= 32) {
      sendMsg(conn.ws, { type: 'room:error', message: '방 인원이 가득 찼습니다 (최대 32명).' });
      return;
    }

    removeClientFromCurrentRoom(conn);
    const studentMember: RoomMember = {
      clientId: conn.clientId,
      nickname: sanitizeNickname(msg.nickname, `학생 ${room.members.size}`),
      role: 'student',
      appearance: sanitizeAppearance(msg.appearance),
      teamId: null,
      connected: true,
      eliminated: false,
      cumulativeScore: 0,
      roundScore: 0,
      finished: false,
      finishTimeMs: null,
    };
    room.members.set(conn.clientId, studentMember);
    conn.roomCode = code;
    sendMsg(conn.ws, { type: 'room:joined', clientId: conn.clientId, room: serializeRoom(room) });
    broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'room:leave') {
    removeClientFromCurrentRoom(conn);
    return;
  }

  if (!conn.roomCode) return;
  const room = rooms.get(conn.roomCode);
  if (!room) return;

  if (msg.type === 'room:update_profile') {
    const member = room.members.get(conn.clientId);
    if (!member) return;
    member.nickname = sanitizeNickname(msg.nickname, member.nickname);
    member.appearance = sanitizeAppearance(msg.appearance);
    broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'room:update_settings') {
    if (room.hostClientId !== conn.clientId) return;
    room.settings = sanitizeSettings(msg.settings);
    room.playlist = buildAuthoritativePlaylist(room.settings);
    broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'room:kick') {
    if (room.hostClientId !== conn.clientId) return;
    if (msg.targetClientId === conn.clientId) return;
    const targetConn = clients.get(msg.targetClientId);
    room.members.delete(msg.targetClientId);
    room.motions.delete(msg.targetClientId);
    if (targetConn) {
      targetConn.roomCode = null;
      sendMsg(targetConn.ws, { type: 'room:kicked', reason: '교사에 의해 대기실에서 퇴장되었습니다.' });
    }
    broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'room:start_game') {
    if (room.hostClientId !== conn.clientId) return;
    const activeRunners = Array.from(room.members.values()).filter(
      (m) => m.role === 'student' || room.settings.teacherMode === 'player'
    );
    if (activeRunners.length === 0 && !room.settings.fillWithBots) {
      sendMsg(conn.ws, {
        type: 'room:error',
        message: '참여할 플레이어가 없습니다. 학생이 입장하거나 교사 참여 모드 또는 AI 봇 채우기를 켜 주세요.',
      });
      return;
    }

    room.playlist = buildAuthoritativePlaylist(room.settings);
    room.currentRoundIdx = 0;
    room.matchSeed = crypto.randomInt(1, 999999);
    room.status = 'playing';
    room.motions.clear();

    let runnerIdx = 0;
    for (const m of room.members.values()) {
      const isActiveRunner = m.role === 'student' || room.settings.teacherMode === 'player';
      m.teamId =
        isActiveRunner && room.settings.mode === 'team_cumulative'
          ? runnerIdx % room.settings.teamCount
          : null;
      if (isActiveRunner) runnerIdx++;
      m.eliminated = false;
      m.cumulativeScore = 0;
      m.roundScore = 0;
      m.finished = false;
      m.finishTimeMs = null;
    }

    broadcastRoom(room, { type: 'room:game_start', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'room:next_round') {
    if (room.hostClientId !== conn.clientId) return;
    if (room.currentRoundIdx + 1 >= room.playlist.length) {
      room.status = 'podium';
      broadcastRoom(room, { type: 'room:podium_open', room: serializeRoom(room) });
      return;
    }
    room.currentRoundIdx += 1;
    room.status = 'playing';
    room.motions.clear();
    for (const m of room.members.values()) {
      m.roundScore = 0;
      m.finished = false;
      m.finishTimeMs = null;
    }
    broadcastRoom(room, { type: 'room:round_advance', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'room:show_podium') {
    if (room.hostClientId !== conn.clientId) return;
    room.status = 'podium';
    broadcastRoom(room, { type: 'room:podium_open', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'room:return_waiting') {
    if (room.hostClientId !== conn.clientId) return;
    room.status = 'waiting';
    room.currentRoundIdx = 0;
    room.motions.clear();
    broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'player:motion') {
    const member = room.members.get(conn.clientId);
    if (!member) return;
    const mt = msg.motion;
    room.motions.set(conn.clientId, {
      clientId: conn.clientId,
      x: Number(mt.x) || 0,
      y: Number(mt.y) || 0,
      z: Number(mt.z) || 0,
      yaw: Number(mt.yaw) || 0,
      vx: Number(mt.vx) || 0,
      vz: Number(mt.vz) || 0,
      grounded: Boolean(mt.grounded),
      diving: Boolean(mt.diving),
      tumbling: Boolean(mt.tumbling),
      finished: Boolean(mt.finished),
      eliminated: Boolean(mt.eliminated),
      roundScore: Number(mt.roundScore) || 0,
      finishTimeMs: mt.finishTimeMs ?? null,
    });
    member.roundScore = Number(mt.roundScore) || 0;
    member.finished = Boolean(mt.finished);
    member.eliminated = Boolean(mt.eliminated);
    member.finishTimeMs = mt.finishTimeMs ?? null;
    room.dirtyMotions = true;
    return;
  }

  if (msg.type === 'room:round_finished') {
    if (room.hostClientId !== conn.clientId) return;
    room.status = 'round_result';
    broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
  }
}

// Broadcast batched motion frames at ~15Hz per active room
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.status !== 'playing' || !room.dirtyMotions || room.motions.size === 0) continue;
    room.dirtyMotions = false;
    broadcastRoom(room, {
      type: 'room:motions',
      motions: Array.from(room.motions.values()),
    });
  }
}, 66);

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '';
    if (reqUrl.startsWith('/ws')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    const clientId = `c_${crypto.randomBytes(6).toString('hex')}`;
    const conn: ClientConnection = { clientId, ws, roomCode: null };
    clients.set(clientId, conn);

    ws.on('message', (data) => {
      handleClientMessage(conn, data.toString());
    });

    ws.on('close', () => {
      removeClientFromCurrentRoom(conn);
      clients.delete(clientId);
    });

    ws.on('error', () => {
      removeClientFromCurrentRoom(conn);
      clients.delete(clientId);
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Tumble Royale server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
