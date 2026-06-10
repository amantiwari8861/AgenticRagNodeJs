import { promises as fs } from "fs";
import path from "path";
import { Router } from "express";
import { z } from "zod";
import { AppError } from "../middleware/error";
import { answerQuestion, ingestText } from "../modules/rag/rag.service";
import { getVectorStore } from "../modules/store/vector.store";

const router = Router();

function parseOrThrow<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const detail = result.error.issues
      .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
      .join("; ");
    throw new AppError(400, `Invalid request: ${detail}`);
  }
  return result.data;
}

const IngestSchema = z.object({
  title: z.string().min(1),
  text: z.string().min(1),
  source: z.string().optional(),
});

router.post("/ingest", async (req, res) => {
  const input = parseOrThrow(IngestSchema, req.body);
  const result = await ingestText(input);
  res.status(201).json(result);
});

const IngestFileSchema = z.object({
  path: z.string().min(1),
  title: z.string().optional(),
});

const ALLOWED_EXTENSIONS = new Set([".txt", ".md", ".markdown", ".json", ".csv"]);

router.post("/ingest-file", async (req, res) => {
  const input = parseOrThrow(IngestFileSchema, req.body);
  const filePath = path.resolve(input.path);
  const ext = path.extname(filePath).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new AppError(400, `Unsupported file type "${ext}". Allowed: ${[...ALLOWED_EXTENSIONS].join(", ")}`);
  }

  let text: string;
  try {
    text = await fs.readFile(filePath, "utf8");
  } catch {
    throw new AppError(400, `Could not read file: ${filePath}`);
  }

  const result = await ingestText({
    title: input.title ?? path.basename(filePath),
    text,
    source: filePath,
  });
  res.status(201).json(result);
});

const QuerySchema = z.object({
  question: z.string().min(1),
  topK: z.number().int().min(1).max(20).optional(),
  minScore: z.number().min(0).max(1).optional(),
});

router.post("/query", async (req, res) => {
  const input = parseOrThrow(QuerySchema, req.body);
  const result = await answerQuestion(input);
  res.json(result);
});

router.get("/documents", async (_req, res) => {
  const store = await getVectorStore();
  res.json({ documents: await store.listDocuments() });
});

router.delete("/documents/:id", async (req, res) => {
  const store = await getVectorStore();
  const deleted = await store.deleteDocument(req.params.id);
  if (!deleted) throw new AppError(404, `Document not found: ${req.params.id}`);
  res.json({ deleted: true, id: req.params.id });
});

export default router;
