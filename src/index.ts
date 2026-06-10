import { env } from "./config/env";
import { createApp } from "./app";
import { checkOllama } from "./modules/llm/ollama.client";
import { closeVectorStore, getVectorStore } from "./modules/store/vector.store";

async function main(): Promise<void> {
  const store = await getVectorStore();
  const documents = await store.listDocuments();

  const app = createApp();
  const server = app.listen(env.PORT, env.HOST, () => {
    console.log(`Agentic RAG server running at http://${env.HOST}:${env.PORT}`);
    console.log(`  Vector store : ${env.VECTOR_STORE} (${documents.length} document(s))`);
    console.log(`  Chat model   : ${env.OLLAMA_CHAT_MODEL}`);
    console.log(`  Embed model  : ${env.OLLAMA_EMBED_MODEL}`);
    console.log("Endpoints:");
    console.log("  GET    /api/health");
    console.log("  POST   /api/rag/ingest         { title, text, source? }");
    console.log("  POST   /api/rag/ingest-file    { path, title? }");
    console.log("  POST   /api/rag/query          { question, topK?, minScore? }");
    console.log("  GET    /api/rag/documents");
    console.log("  DELETE /api/rag/documents/:id");
    console.log("  POST   /api/agent/chat         { message, history? }");
  });

  const ollama = await checkOllama();
  if (!ollama.reachable) {
    console.warn(`WARNING: Ollama is not reachable at ${env.OLLAMA_BASE_URL}. Start it with "ollama serve".`);
  }

  const shutdown = async (signal: string) => {
    console.log(`\n${signal} received, shutting down...`);
    server.close();
    await closeVectorStore();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
