import { env } from "../../config/env";
import { Chunk, DocumentMeta, RetrievedChunk } from "../../model/types";

export interface VectorStore {
  init(): Promise<void>;
  addDocument(doc: DocumentMeta, chunks: Chunk[]): Promise<void>;
  search(embedding: number[], topK: number, minScore: number): Promise<RetrievedChunk[]>;
  listDocuments(): Promise<DocumentMeta[]>;
  deleteDocument(id: string): Promise<boolean>;
  close(): Promise<void>;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

let instance: VectorStore | null = null;

export async function getVectorStore(): Promise<VectorStore> {
  if (!instance) {
    if (env.VECTOR_STORE === "mongo") {
      const { MongoVectorStore } = await import("./mongo.vector.store");
      instance = new MongoVectorStore();
    } else {
      const { FileVectorStore } = await import("./file.vector.store");
      instance = new FileVectorStore();
    }
    await instance.init();
  }
  return instance;
}

export async function closeVectorStore(): Promise<void> {
  if (instance) {
    await instance.close();
    instance = null;
  }
}
