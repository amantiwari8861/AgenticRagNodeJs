import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const EnvSchema = z.object({
  PORT: z.coerce.number().default(5000),
  HOST: z.string().default("127.0.0.1"),

  OLLAMA_BASE_URL: z.string().default("http://localhost:11434"),
  OLLAMA_CHAT_MODEL: z.string().default("llama3.2:3b"),
  OLLAMA_EMBED_MODEL: z.string().default("nomic-embed-text"),

  VECTOR_STORE: z.enum(["file", "mongo"]).default("file"),
  DATA_DIR: z.string().default("./data"),

  MONGO_URI: z.string().optional(),
  MONGO_DB_NAME: z.string().default("agentic_rag"),

  CHUNK_SIZE: z.coerce.number().min(100).default(1000),
  CHUNK_OVERLAP: z.coerce.number().min(0).default(200),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:");
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
