import express from "express";
import { createClient } from "redis";
import cors from "cors";

const app = express();
const PORT = process.env.PORT || 3002;

// 🔌 Connect to Redis
const redis = createClient({ url: process.env.REDIS_URL });
await redis.connect();

// 🌐 CORS for web clients
app.use(cors());
app.options("*", cors());
app.use(express.json()); // Needed for POST /reset

// 🧠 Store vote clients per fileId
const clients = new Map();

// 🧠 Store global reset clients
let globalClients = [];

// 🔁 SSE endpoint: per image
app.get("/votes/:fileId", (req, res) => {
  const fileId = req.params.fileId;
  if (!fileId) return res.status(400).end();

  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "Access-Control-Allow-Origin": "*"
  });
  res.flushHeaders();

  if (!clients.has(fileId)) clients.set(fileId, []);
  clients.get(fileId).push(res);

  req.on("close", () => {
    clients.set(
      fileId,
      clients.get(fileId).filter((r) => r !== res)
    );
  });
});

// 🔁 SSE endpoint: global for resets
app.get("/", (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "Access-Control-Allow-Origin": "*"
  });
  res.flushHeaders();

  globalClients.push(res);

  req.on("close", () => {
    globalClients = globalClients.filter((c) => c !== res);
  });
});

// 🔔 Redis pub/sub for vote updates
const sub = createClient({ url: process.env.REDIS_URL });
await sub.connect();

sub.pSubscribe("vote:*", (message, channel) => {
  const fileId = channel.split(":")[1];
  const count = parseInt(message || "0", 10);

  if (clients.has(fileId)) {
    for (const res of clients.get(fileId)) {
      res.write(`data: ${JSON.stringify({ votes: count })}\n\n`);
    }
  }
});

// 🔁 POST /reset → broadcast event to all global clients
app.post("/reset", (req, res) => {
  console.log("🔁 Broadcasting RESET to all global clients");

  for (const client of globalClients) {
    client.write(`event: reset\ndata: {}\n\n`);
  }

  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`✅ Vote stream server running on :${PORT}`);
});
