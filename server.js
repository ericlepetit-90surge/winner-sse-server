import express from "express";
import cors from "cors";

const app = express();
const PORT = process.env.PORT || 3001;

let latestWinner = null;
const clients = [];

app.use(cors());

app.get("/events", (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
  });
  res.flushHeaders();

  // Send initial winner
  if (latestWinner) {
    res.write(`data: ${JSON.stringify({ winner: latestWinner })}\n\n`);
  }

  clients.push(res);
  req.on("close", () => {
    const idx = clients.indexOf(res);
    if (idx !== -1) clients.splice(idx, 1);
  });
});

app.post("/broadcast", express.json(), (req, res) => {
  const { winner } = req.body;
  if (!winner) return res.status(400).json({ error: "Missing winner" });

  latestWinner = winner;
  for (const client of clients) {
    client.write(`data: ${JSON.stringify({ winner })}\n\n`);
  }

  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`✅ SSE server running at http://localhost:${PORT}`);
});
