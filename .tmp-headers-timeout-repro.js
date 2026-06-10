// Repro: simulate Ollama handling POST /api/chat with stream:false where the
// generation takes > 5 minutes. The server accepts the connection and reads the
// request, but sends NO response bytes (no status line, no headers) -- exactly
// what a Go net/http handler looks like to the client until it writes its JSON.
const net = require("net");

const server = net.createServer((sock) => {
  sock.on("data", () => {}); // consume request, never respond
  sock.on("error", () => {});
});

server.listen(0, "127.0.0.1", async () => {
  const port = server.address().port;
  const t0 = Date.now();
  try {
    // Identical shape to post() in src/modules/llm/ollama.client.ts: bare fetch, no signal.
    const res = await fetch(`http://127.0.0.1:${port}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "x", messages: [], stream: false }),
    });
    console.log("UNEXPECTED OK", res.status);
  } catch (err) {
    const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
    console.log("elapsed_seconds:", elapsed);
    console.log("err.name:", err.name);
    console.log("err.message:", err.message);
    console.log("err.cause.name:", err.cause && err.cause.name);
    console.log("err.cause.code:", err.cause && err.cause.code);
    console.log("err.cause.message:", err.cause && err.cause.message);
    // What ollama.client.ts line 20-22 would surface to the caller:
    console.log(
      "OllamaError message would be:",
      `Cannot reach Ollama at http://127.0.0.1:${port}. Is "ollama serve" running? (${err.message})`
    );
  }
  server.close();
  process.exit(0);
});
