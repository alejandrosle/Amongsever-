const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  // El cliente y Socket.IO se sirven desde el mismo origen.
  pingInterval: 25000,
  pingTimeout: 20000
});

const PORT = Number(process.env.PORT) || 3000;
const MAX_PLAYERS = 10;
const WORLD = { width: 1500, height: 950 };
const PLAYER_COLORS = [
  "#ef4444", "#22c55e", "#3b82f6", "#eab308", "#a855f7",
  "#f97316", "#06b6d4", "#ec4899", "#84cc16", "#14b8a6"
];
const rooms = new Map();

app.use(express.static(path.join(__dirname, "public")));
app.get("/", (_req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/health", (_req, res) => res.json({ ok: true, service: "among-world-online" }));

function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from({ length: 6 }, () => chars[crypto.randomInt(chars.length)]).join("");
  } while (rooms.has(code));
  return code;
}

function publicRoom(room) {
  return {
    code: room.code,
    visibility: room.visibility,
    state: room.state,
    players: [...room.players.values()].map(({ id, name, ready, color, x, y }) => ({
      id, name, ready, color, x, y
    })),
    count: room.players.size,
    maxPlayers: MAX_PLAYERS
  };
}

function emitRoom(room) {
  io.to(room.code).emit("room:update", publicRoom(room));
}

function leaveRoom(socket) {
  const code = socket.data.roomCode;
  if (!code) return;

  const room = rooms.get(code);
  socket.leave(code);
  socket.data.roomCode = null;
  if (!room) return;

  room.players.delete(socket.id);
  io.to(code).emit("player:left", { playerId: socket.id });
  if (room.players.size === 0) {
    rooms.delete(code);
    return;
  }
  if (room.hostId === socket.id) room.hostId = room.players.keys().next().value;
  emitRoom(room);
}

io.on("connection", socket => {
  socket.emit("server:hello", { online: true, maxPlayers: MAX_PLAYERS });

  socket.on("room:create", (data = {}, ack = () => {}) => {
    leaveRoom(socket);
    const code = makeCode();
    const room = {
      code,
      visibility: data.visibility === "public" ? "public" : "private",
      state: "lobby",
      hostId: socket.id,
      players: new Map()
    };
    room.players.set(socket.id, {
      id: socket.id,
      name: String(data.name || "Jugador").trim().slice(0, 18) || "Jugador",
      ready: false,
      color: PLAYER_COLORS[0],
      x: WORLD.width / 2,
      y: WORLD.height / 2
    });
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    ack({ ok: true, room: publicRoom(room), isHost: true });
    emitRoom(room);
  });

  socket.on("room:join", (data = {}, ack = () => {}) => {
    const code = String(data.code || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return ack({ ok: false, error: "No existe esa sala. Revisa el código." });

    // No abandonar y volver a insertar al mismo socket: si era el único
    // jugador, leaveRoom eliminaba la sala del Map y dejaba esta referencia huérfana.
    if (socket.data.roomCode === code && room.players.has(socket.id)) {
      return ack({ ok: true, room: publicRoom(room), isHost: room.hostId === socket.id });
    }

    if (room.state !== "lobby") return ack({ ok: false, error: "La partida ya ha comenzado." });
    if (room.players.size >= MAX_PLAYERS) return ack({ ok: false, error: "La sala está llena." });

    leaveRoom(socket);
    const usedColors = new Set([...room.players.values()].map(player => player.color));
    const color = PLAYER_COLORS.find(candidate => !usedColors.has(candidate)) || PLAYER_COLORS[room.players.size % PLAYER_COLORS.length];
    const slot = room.players.size;
    room.players.set(socket.id, {
      id: socket.id,
      name: String(data.name || "Jugador").trim().slice(0, 18) || "Jugador",
      ready: false,
      color,
      x: WORLD.width / 2 + ((slot % 5) - 2) * 55,
      y: WORLD.height / 2 + (Math.floor(slot / 5) - 0.5) * 70
    });
    socket.join(code);
    socket.data.roomCode = code;
    ack({ ok: true, room: publicRoom(room), isHost: false });
    emitRoom(room);
  });

  socket.on("room:start", (_data, ack = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id) return ack({ ok: false, error: "Solo el anfitrión puede iniciar." });
    if (room.players.size < 2) return ack({ ok: false, error: "Necesitáis al menos 2 jugadores." });
    room.state = "playing";
    io.to(room.code).emit("game:starting", { room: publicRoom(room) });
    emitRoom(room);
    ack({ ok: true });
  });

  socket.on("game:state", payload => {
    const room = rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.id);
    if (!room || room.state !== "playing" || !player) return;

    const x = Number(payload?.x);
    const y = Number(payload?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;

    player.x = Math.max(24, Math.min(WORLD.width - 24, x));
    player.y = Math.max(30, Math.min(WORLD.height - 24, y));
    socket.to(room.code).emit("game:state", {
      playerId: socket.id,
      name: player.name,
      color: player.color,
      x: player.x,
      y: player.y
    });
  });

  socket.on("room:leave", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`AMONG WORLD online escuchando en el puerto ${PORT}`);
});
