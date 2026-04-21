const express = require("express");
const { createServer } = require("http");
const { join } = require("path");
const { Server } = require("socket.io");
const sqlite3 = require("sqlite3");
const { open } = require("sqlite");

const app = express();
const server = createServer(app);
const io = new Server(server, { connectionStateRecovery: {} });

const dbPromise = open({
  filename: "chat.db",
  driver: sqlite3.Database
}).then(async (db) => {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_offset TEXT UNIQUE,
      content TEXT
    )
  `);
  return db;
});

app.get("/", (req, res) => {
  res.sendFile(join(__dirname, "index.html"));
});

io.on("connection", async (socket) => {
  socket.on("chat message", async (msg) => {
    const db = await dbPromise;
    let result;
    try {
      result = await db.run(
        `INSERT INTO messages (content) VALUES (?)`,
        msg
      );
    } catch (e) {
      return;
    }
    io.emit("chat message", msg, result.lastID);
  });

  if (!socket.recovered) {
    const db = await dbPromise;
    try {
      await db.each(
        "SELECT id, content FROM messages WHERE id > ?",
        [socket.handshake.auth.serverOffset || 0],
        (_err, row) => {
          socket.emit("chat message", row.content, row.id);
        }
      );
    } catch (e) {
      socket.emit("chat message", "something went wrong");
    }
  }
});

server.listen(3000, () =>
  console.log("server started on http://localhost:3000")
);
