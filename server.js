const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
const PORT = process.env.PORT || 3000;

app.use(express.static("public"));
app.get("/health", (_req, res) => res.json({ ok: true, game: "AMONG WORLD" }));

// Salas en memoria: se reinician si Render reinicia el servidor.
const rooms = new Map();
const makeCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();

function publicPlayers(room) {
  return [...room.players.values()].map(p => ({ id: p.id, name: p.name }));
}
function emitRoom(code) {
  const room = rooms.get(code);
  if (room) io.to(code).emit("room:update", {
    code, players: publicPlayers(room), state: room.state
  });
}
function leaveCurrent(socket) {
  const code = socket.data.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  socket.leave(code);
  socket.data.roomCode = null;
  if (!room) return;
  room.players.delete(socket.id);
  room.votes.delete(socket.id);
  if (room.players.size === 0) rooms.delete(code);
  else emitRoom(code);
}

io.on("connection", socket => {
  socket.on("room:create", ({ name } = {}, reply = () => {}) => {
    leaveCurrent(socket);
    const code = makeCode();
    const room = { players: new Map(), state: "lobby", roles: new Map(), votes: new Map() };
    room.players.set(socket.id, { id: socket.id, name: String(name || "Jugador").slice(0, 18) });
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    reply({ ok: true, code, players: publicPlayers(room) });
    emitRoom(code);
  });

  socket.on("room:join", ({ code, name } = {}, reply = () => {}) => {
    const key = String(code || "").trim().toUpperCase();
    const room = rooms.get(key);
    if (!room) return reply({ ok: false, error: "No existe esa sala." });
    if (room.state !== "lobby") return reply({ ok: false, error: "La partida ya ha comenzado." });
    if (room.players.size >= 10) return reply({ ok: false, error: "La sala está llena (máximo 10)." });
    leaveCurrent(socket);
    room.players.set(socket.id, { id: socket.id, name: String(name || "Jugador").slice(0, 18) });
    socket.join(key);
    socket.data.roomCode = key;
    reply({ ok: true, code: key, players: publicPlayers(room) });
    emitRoom(key);
  });

  socket.on("game:start", (_payload, reply = () => {}) => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);
    if (!room) return reply({ ok: false, error: "Primero entra en una sala." });
    if (room.players.size < 2) return reply({ ok: false, error: "Se necesitan al menos 2 jugadores." });
    if (room.state !== "lobby") return reply({ ok: false, error: "La partida ya está iniciada." });
    room.state = "playing";
    room.roles.clear();
    const ids = [...room.players.keys()];
    const impostorId = ids[Math.floor(Math.random() * ids.length)];
    ids.forEach(id => room.roles.set(id, id === impostorId ? "Impostor" : "Tripulante"));
    room.votes.clear();
    for (const id of ids) io.to(id).emit("game:role", { role: room.roles.get(id) });
    io.to(code).emit("game:started");
    emitRoom(code);
    reply({ ok: true });
  });

  socket.on("meeting:start", (_payload, reply = () => {}) => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);
    if (!room || room.state !== "playing") return reply({ ok: false, error: "No hay una partida activa." });
    room.state = "voting";
    room.votes.clear();
    io.to(code).emit("meeting:started", { players: publicPlayers(room) });
    emitRoom(code);
    reply({ ok: true });
  });

  socket.on("vote:cast", ({ targetId } = {}, reply = () => {}) => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);
    if (!room || room.state !== "voting") return reply({ ok: false, error: "No hay una votación abierta." });
    if (!room.players.has(socket.id) || !room.players.has(targetId)) return reply({ ok: false, error: "Voto no válido." });
    if (room.votes.has(socket.id)) return reply({ ok: false, error: "Ya has votado." });
    room.votes.set(socket.id, targetId);
    reply({ ok: true });
    io.to(code).emit("vote:progress", { count: room.votes.size, total: room.players.size });
    if (room.votes.size === room.players.size) {
      const counts = {};
      for (const target of room.votes.values()) counts[target] = (counts[target] || 0) + 1;
      const max = Math.max(...Object.values(counts));
      const winners = Object.keys(counts).filter(id => counts[id] === max);
      const ejectedId = winners.length === 1 ? winners[0] : null;
      room.state = "playing";
      room.votes.clear();
      io.to(code).emit("vote:result", {
        ejected: ejectedId ? room.players.get(ejectedId).name : null,
        tied: !ejectedId
      });
      emitRoom(code);
    }
  });

  socket.on("disconnect", () => leaveCurrent(socket));
});

server.listen(PORT, () => console.log(`AMONG WORLD server listening on ${PORT}`));
