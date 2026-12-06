const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true, methods: ["GET", "POST"] },
  pingInterval: 25000,
  pingTimeout: 20000
});

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 10;
const rooms = new Map();

// El juego está en la raíz del repositorio; los recursos adicionales pueden ir en /public.
app.use(express.static(path.join(__dirname, "public")));
app.get("/", (_req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/health", (_req, res) => res.json({ ok: true, service: "among-world-online" }));

function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from({length: 6}, () => chars[crypto.randomInt(chars.length)]).join("");
  } while (rooms.has(code));
  return code;
}
function publicRoom(room) {
  return {
    code: room.code,
    visibility: room.visibility,
    state: room.state,
    players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, ready: p.ready })),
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
  if (room.players.size === 0) rooms.delete(code);
  else {
    if (room.hostId === socket.id) room.hostId = room.players.keys().next().value;
    emitRoom(room);
  }
}
io.on("connection", socket => {
  socket.emit("server:hello", { online: true, maxPlayers: MAX_PLAYERS });

  socket.on("room:create", ({name, visibility} = {}, ack = () => {}) => {
    leaveRoom(socket);
    const code = makeCode();
    const room = {
      code,
      visibility: visibility === "public" ? "public" : "private",
      state: "lobby",
      hostId: socket.id,
      players: new Map()
    };
    room.players.set(socket.id, {
      id: socket.id,
      name: String(name || "Jugador").trim().slice(0, 18) || "Jugador",
      ready: false
    });
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    ack({ ok: true, room: publicRoom(room), isHost: true });
    emitRoom(room);
  });

  socket.on("room:join", ({code, name} = {}, ack = () => {}) => {
    const clean = String(code || "").trim().toUpperCase();
    const room = rooms.get(clean);
    if (!room) return ack({ok:false, error:"No existe esa sala."});
    if (room.state !== "lobby") return ack({ok:false, error:"La partida ya ha comenzado."});
    if (room.players.size >= MAX_PLAYERS) return ack({ok:false, error:"La sala está llena."});
    leaveRoom(socket);
    room.players.set(socket.id, {
      id: socket.id,
      name: String(name || "Jugador").trim().slice(0, 18) || "Jugador",
      ready: false
    });
    socket.join(clean);
    socket.data.roomCode = clean;
    ack({ok:true, room:publicRoom(room), isHost:false});
    emitRoom(room);
  });

  socket.on("room:ready", ({ready} = {}) => {
    const room = rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.id);
    if (!player) return;
    player.ready = !!ready;
    emitRoom(room);
  });

  socket.on("room:start", (_data, ack = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id) return ack({ok:false, error:"Solo el anfitrión puede iniciar."});
    if (room.players.size < 2) return ack({ok:false, error:"Necesitáis al menos 2 jugadores."});
    room.state = "playing";
    io.to(room.code).emit("game:starting", {room:publicRoom(room)});
    emitRoom(room);
    ack({ok:true});
  });

  // Canal base para sincronizar posiciones/acciones cuando conectemos el motor del juego.
  socket.on("game:state", payload => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.state !== "playing") return;
    socket.to(room.code).emit("game:state", {
      playerId: socket.id,
      x: Number(payload?.x) || 0,
      y: Number(payload?.y) || 0,
      at: Date.now()
    });
  });

  socket.on("room:leave", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`AMONG WORLD online escuchando en el puerto ${PORT}`);
});
