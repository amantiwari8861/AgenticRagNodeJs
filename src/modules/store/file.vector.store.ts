import { promises as fs } from "fs";
import path from "path";
import { env } from "../../config/env";
import { Chunk, DocumentMeta, RetrievedChunk } from "../../model/types";
import { cosineSimilarity, VectorStore } from "./vector.store";

interface StoreFile {
  documents: DocumentMeta[];
  chunks: Chunk[];
}

/**
 * Zero-dependency vector store persisted as a single JSON file.
 * Brute-force cosine search — comfortably handles tens of thousands of
 * chunks, which is plenty for a local single-user knowledge base.
 */
export class FileVectorStore implements VectorStore {
  private documents: DocumentMeta[] = [];
  private chunks: Chunk[] = [];
  private readonly filePath = path.resolve(env.DATA_DIR, "vector-store.json");
  private writeQueue: Promise<void> = Promise.resolve();

  async init(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      const data = JSON.parse(raw) as StoreFile;
      this.documents = data.documents ?? [];
      this.chunks = data.chunks ?? [];
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
  }

  private persist(): Promise<void> {
    // Serialize writes so concurrent mutations never interleave on disk.
    this.writeQueue = this.writeQueue.then(async () => {
      const payload: StoreFile = { documents: this.documents, chunks: this.chunks };
      const tmpPath = `${this.filePath}.tmp`;
      await fs.writeFile(tmpPath, JSON.stringify(payload), "utf8");
      await fs.rename(tmpPath, this.filePath);
    });
    return this.writeQueue;
  }

  async addDocument(doc: DocumentMeta, chunks: Chunk[]): Promise<void> {
    this.documents.push(doc);
    this.chunks.push(...chunks);
    await this.persist();
  }

  async search(embedding: number[], topK: number, minScore: number): Promise<RetrievedChunk[]> {
    const titleByDocId = new Map(this.documents.map((d) => [d.id, d.title]));
    return this.chunks
      .map((chunk) => ({
        id: chunk.id,
        docId: chunk.docId,
        docTitle: titleByDocId.get(chunk.docId) ?? "unknown",
        index: chunk.index,
        text: chunk.text,
        score: cosineSimilarity(embedding, chunk.embedding),
      }))
      .filter((r) => r.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  async listDocuments(): Promise<DocumentMeta[]> {
    return [...this.documents];
  }

  async deleteDocument(id: string): Promise<boolean> {
    const before = this.documents.length;
    this.documents = this.documents.filter((d) => d.id !== id);
    if (this.documents.length === before) return false;
    this.chunks = this.chunks.filter((c) => c.docId !== id);
    await this.persist();
    return true;
  }

  async close(): Promise<void> {
    await this.writeQueue;
  }
}
