import { env } from "../../config/env";
import { ChatMessage, ToolDefinition } from "../../model/types";

export class OllamaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OllamaError";
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.OLLAMA_BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new OllamaError(
      `Cannot reach Ollama at ${env.OLLAMA_BASE_URL}. Is "ollama serve" running? (${(err as Error).message})`
    );
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new OllamaError(`Ollama ${path} failed with status ${res.status}: ${detail}`);
  }
  return (await res.json()) as T;
}

export async function chat(opts: {
  messages: ChatMessage[];
  tools?: ToolDefinition[];
  temperature?: number;
}): Promise<ChatMessage> {
  const data = await post<{ message: ChatMessage }>("/api/chat", {
    model: env.OLLAMA_CHAT_MODEL,
    messages: opts.messages,
    tools: opts.tools,
    stream: false,
    options: { temperature: opts.temperature ?? 0.2 },
  });
  return data.message;
}

const EMBED_BATCH_SIZE = 16;

export async function embed(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const all: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
    const data = await post<{ embeddings: number[][] }>("/api/embed", {
      model: env.OLLAMA_EMBED_MODEL,
      input: batch,
    });
    if (!Array.isArray(data.embeddings) || data.embeddings.length !== batch.length) {
      throw new OllamaError("Ollama /api/embed returned an unexpected response shape");
    }
    all.push(...data.embeddings);
  }
  return all;
}

export async function checkOllama(): Promise<{ reachable: boolean; models: string[] }> {
  try {
    const res = await fetch(`${env.OLLAMA_BASE_URL}/api/tags`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return { reachable: false, models: [] };
    const data = (await res.json()) as { models?: { name: string }[] };
    return { reachable: true, models: (data.models ?? []).map((m) => m.name) };
  } catch {
    return { reachable: false, models: [] };
  }
}
