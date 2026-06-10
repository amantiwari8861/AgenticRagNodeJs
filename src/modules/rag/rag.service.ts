import { randomUUID } from "crypto";
import { env } from "../../config/env";
import { Chunk, ChatMessage, DocumentMeta, RetrievedChunk } from "../../model/types";
import { chat, embed } from "../llm/ollama.client";
import { getVectorStore } from "../store/vector.store";
import { chunkText } from "./chunker";

const RAG_SYSTEM_PROMPT = `You are a precise assistant that answers questions using ONLY the provided context.
Rules:
- Base your answer strictly on the context blocks. Do not use outside knowledge.
- Cite the context blocks you used with bracketed numbers, e.g. [1] or [2][3].
- If the context does not contain the answer, say so plainly instead of guessing.
- Be concise and direct.`;

export interface IngestResult {
  docId: string;
  title: string;
  chunkCount: number;
}

export async function ingestText(input: {
  title: string;
  text: string;
  source?: string;
}): Promise<IngestResult> {
  const pieces = chunkText(input.text, env.CHUNK_SIZE, env.CHUNK_OVERLAP);
  if (pieces.length === 0) {
    throw new Error("No text content to ingest");
  }

  const embeddings = await embed(pieces);
  const docId = randomUUID();

  const doc: DocumentMeta = {
    id: docId,
    title: input.title,
    source: input.source,
    createdAt: new Date().toISOString(),
    chunkCount: pieces.length,
  };

  const chunks: Chunk[] = pieces.map((text, index) => ({
    id: randomUUID(),
    docId,
    index,
    text,
    embedding: embeddings[index],
  }));

  const store = await getVectorStore();
  await store.addDocument(doc, chunks);

  return { docId, title: doc.title, chunkCount: pieces.length };
}

export async function retrieve(
  query: string,
  topK = 5,
  minScore = 0.3
): Promise<RetrievedChunk[]> {
  const [queryEmbedding] = await embed([query]);
  const store = await getVectorStore();
  return store.search(queryEmbedding, topK, minScore);
}

export interface RagAnswer {
  answer: string;
  sources: RetrievedChunk[];
}

export async function answerQuestion(input: {
  question: string;
  topK?: number;
  minScore?: number;
}): Promise<RagAnswer> {
  const sources = await retrieve(input.question, input.topK ?? 5, input.minScore ?? 0.3);

  if (sources.length === 0) {
    return {
      answer:
        "I couldn't find anything relevant in the knowledge base. Try ingesting documents first via POST /api/rag/ingest.",
      sources: [],
    };
  }

  const context = sources
    .map((s, i) => `[${i + 1}] (from "${s.docTitle}")\n${s.text}`)
    .join("\n\n");

  const messages: ChatMessage[] = [
    { role: "system", content: RAG_SYSTEM_PROMPT },
    {
      role: "user",
      content: `Context:\n${context}\n\nQuestion: ${input.question}`,
    },
  ];

  const reply = await chat({ messages });
  return { answer: reply.content, sources };
}
