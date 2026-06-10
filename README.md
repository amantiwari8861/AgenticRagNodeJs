# Agentic RAG (Node + Express + TypeScript + Ollama)

A fully **offline** Retrieval-Augmented Generation service with an **agent** that
decides when to search the knowledge base, save notes, or use tools. Powered by
local models via [Ollama](https://ollama.com) — no API keys, no cloud calls.

## Architecture

```
src/
├── index.ts                     entry point (server + graceful shutdown)
├── app.ts                       express wiring
├── config/env.ts                zod-validated environment config
├── model/types.ts               shared domain types
├── middleware/error.ts          AppError + central error handler
├── modules/
│   ├── llm/ollama.client.ts     chat / embeddings / tool-calls over Ollama REST
│   ├── store/
│   │   ├── vector.store.ts      VectorStore interface + factory + cosine
│   │   ├── file.vector.store.ts JSON-file store (default — no DB needed)
│   │   └── mongo.vector.store.ts optional MongoDB store
│   ├── rag/
│   │   ├── chunker.ts           boundary-aware text splitter with overlap
│   │   └── rag.service.ts       ingest → embed → retrieve → cited answer
│   └── agent/
│       ├── tools.ts             search_documents, save_note, calculator, ...
│       └── agent.service.ts     tool-calling loop (max 6 iterations)
└── routes/                      rag.routes, agent.routes, health.routes
```

**Storage:** by default everything persists to `data/vector-store.json` — no
database required. Set `VECTOR_STORE=mongo` + `MONGO_URI` in `.env` only if you
want MongoDB.

## Setup

1. Install [Ollama](https://ollama.com/download) and pull the local models
   (one-time download; everything runs offline afterwards):

   ```
   ollama pull llama3.2:3b
   ollama pull nomic-embed-text
   ```

2. Install dependencies and run:

   ```
   npm install
   npm run dev
   ```

The server starts at `http://127.0.0.1:5000` (configurable in `.env`).

## API

### Health
```
GET /api/health
```

### Ingest text
```
POST /api/rag/ingest
{ "title": "Company handbook", "text": "...", "source": "optional" }
```

### Ingest a local file (.txt / .md / .json / .csv)
```
POST /api/rag/ingest-file
{ "path": "D:/docs/notes.md", "title": "optional" }
```

### Ask a question (plain RAG with citations)
```
POST /api/rag/query
{ "question": "What is our refund policy?", "topK": 5 }
```

### Talk to the agent (it decides which tools to use)
```
POST /api/agent/chat
{ "message": "Search my docs for the refund policy and calculate 15% of 240" }
```
Response includes `answer` plus a `steps` array showing every tool call the
agent made (tool name, arguments, result).

### Manage documents
```
GET    /api/rag/documents
DELETE /api/rag/documents/:id
```

## PowerShell examples

```powershell
# Ingest
Invoke-RestMethod -Uri http://127.0.0.1:5000/api/rag/ingest -Method Post -ContentType "application/json" -Body (@{
  title = "Refund policy"
  text  = "Customers can request a full refund within 30 days of purchase."
} | ConvertTo-Json)

# Query
Invoke-RestMethod -Uri http://127.0.0.1:5000/api/rag/query -Method Post -ContentType "application/json" -Body (@{
  question = "How long do customers have to request a refund?"
} | ConvertTo-Json)

# Agent
Invoke-RestMethod -Uri http://127.0.0.1:5000/api/agent/chat -Method Post -ContentType "application/json" -Body (@{
  message = "What does the refund policy say? Also, what is 240 * 0.15?"
} | ConvertTo-Json)
```

## Choosing models

Any Ollama chat model that supports **tool calling** works (set
`OLLAMA_CHAT_MODEL` in `.env`):

| Model         | Size  | Notes                                   |
|---------------|-------|-----------------------------------------|
| `llama3.2:3b` | 2.0GB | default — fast on CPU, supports tools   |
| `qwen2.5:7b`  | 4.7GB | better quality, slower on CPU           |
| `llama3.1:8b` | 4.9GB | strong tool calling, needs decent RAM   |

Embedding model: `nomic-embed-text` (default) or `mxbai-embed-large`.

> Avoid `*-cloud` models (e.g. `qwen3-coder:480b-cloud`) — those run on
> Ollama's servers and are **not** offline.

## Switching to MongoDB

Set in `.env`:
```
VECTOR_STORE=mongo
MONGO_URI=mongodb://localhost:27017
MONGO_DB_NAME=agentic_rag
```
Similarity runs in the app, so any MongoDB works (no Atlas Vector Search
required). For corpora beyond ~50k chunks, consider Atlas `$vectorSearch`.
Note: a cloud Atlas URI breaks the offline guarantee — use a local `mongod`
if you need offline + Mongo.
