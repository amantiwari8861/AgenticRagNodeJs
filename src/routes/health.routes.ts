import { Router } from "express";
import { env } from "../config/env";
import { checkOllama } from "../modules/llm/ollama.client";
import { getVectorStore } from "../modules/store/vector.store";

const router = Router();

router.get("/", async (_req, res) => {
  const ollama = await checkOllama();
  const store = await getVectorStore();
  const documents = await store.listDocuments();

  const requiredModels = [env.OLLAMA_CHAT_MODEL, env.OLLAMA_EMBED_MODEL];
  const missingModels = requiredModels.filter(
    (required) => !ollama.models.some((m) => m === required || m.startsWith(`${required}:`))
  );

  res.json({
    status: ollama.reachable && missingModels.length === 0 ? "ok" : "degraded",
    ollama: {
      reachable: ollama.reachable,
      baseUrl: env.OLLAMA_BASE_URL,
      chatModel: env.OLLAMA_CHAT_MODEL,
      embedModel: env.OLLAMA_EMBED_MODEL,
      missingModels,
    },
    vectorStore: {
      type: env.VECTOR_STORE,
      documentCount: documents.length,
    },
  });
});

export default router;
