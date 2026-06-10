import { Collection, Db, MongoClient } from "mongodb";
import { env } from "../../config/env";
import { Chunk, DocumentMeta, RetrievedChunk } from "../../model/types";
import { cosineSimilarity, VectorStore } from "./vector.store";

type DocumentRecord = Omit<DocumentMeta, "id"> & { _id: string };
type ChunkRecord = Omit<Chunk, "id"> & { _id: string };

/**
 * Optional MongoDB-backed store, used only when VECTOR_STORE=mongo.
 * Similarity is computed in the app, so it works against any MongoDB
 * (local or Atlas) without requiring Atlas Vector Search. For corpora
 * beyond ~50k chunks, switch the search method to Atlas $vectorSearch.
 */
export class MongoVectorStore implements VectorStore {
  private client!: MongoClient;
  private db!: Db;
  private documents!: Collection<DocumentRecord>;
  private chunks!: Collection<ChunkRecord>;

  async init(): Promise<void> {
    if (!env.MONGO_URI) {
      throw new Error("VECTOR_STORE=mongo requires MONGO_URI to be set in .env");
    }
    this.client = new MongoClient(env.MONGO_URI);
    await this.client.connect();
    this.db = this.client.db(env.MONGO_DB_NAME);
    this.documents = this.db.collection<DocumentRecord>("documents");
    this.chunks = this.db.collection<ChunkRecord>("chunks");
    await this.chunks.createIndex({ docId: 1 });
  }

  async addDocument(doc: DocumentMeta, chunks: Chunk[]): Promise<void> {
    const { id, ...docRest } = doc;
    await this.documents.insertOne({ _id: id, ...docRest });
    if (chunks.length > 0) {
      await this.chunks.insertMany(
        chunks.map(({ id: chunkId, ...rest }) => ({ _id: chunkId, ...rest }))
      );
    }
  }

  async search(embedding: number[], topK: number, minScore: number): Promise<RetrievedChunk[]> {
    const docs = await this.documents.find({}, { projection: { title: 1 } }).toArray();
    const titleByDocId = new Map(docs.map((d) => [d._id, d.title]));
    const allChunks = await this.chunks.find({}).toArray();
    return allChunks
      .map((chunk) => ({
        id: chunk._id,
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
    const docs = await this.documents.find({}).toArray();
    return docs.map(({ _id, ...rest }) => ({ id: _id, ...rest }));
  }

  async deleteDocument(id: string): Promise<boolean> {
    const result = await this.documents.deleteOne({ _id: id });
    if (result.deletedCount === 0) return false;
    await this.chunks.deleteMany({ docId: id });
    return true;
  }

  async close(): Promise<void> {
    await this.client?.close();
  }
}
