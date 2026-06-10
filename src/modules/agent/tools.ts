import { ToolDefinition } from "../../model/types";
import { ingestText, retrieve } from "../rag/rag.service";
import { getVectorStore } from "../store/vector.store";

export interface AgentTool {
  definition: ToolDefinition;
  execute(args: Record<string, unknown>): Promise<string>;
}

/** Tiny recursive-descent parser so the calculator never touches eval(). */
function evaluateExpression(expr: string): number {
  const compact = expr.replace(/\s+/g, "");
  const tokens = compact.match(/\d+(?:\.\d+)?|[+\-*/()^%]/g);
  if (!tokens || tokens.join("") !== compact) {
    throw new Error(`Invalid expression: "${expr}"`);
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function parsePrimary(): number {
    const token = next();
    if (token === "(") {
      const value = parseAddSub();
      if (next() !== ")") throw new Error("Missing closing parenthesis");
      return value;
    }
    if (token === "-") return -parsePrimary();
    if (token === undefined || Number.isNaN(Number(token))) {
      throw new Error(`Invalid expression: "${expr}"`);
    }
    return Number(token);
  }

  function parsePower(): number {
    const base = parsePrimary();
    if (peek() === "^") {
      next();
      return base ** parsePower();
    }
    return base;
  }

  function parseMulDiv(): number {
    let value = parsePower();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const op = next();
      const rhs = parsePower();
      value = op === "*" ? value * rhs : op === "/" ? value / rhs : value % rhs;
    }
    return value;
  }

  function parseAddSub(): number {
    let value = parseMulDiv();
    while (peek() === "+" || peek() === "-") {
      const op = next();
      const rhs = parseMulDiv();
      value = op === "+" ? value + rhs : value - rhs;
    }
    return value;
  }

  const result = parseAddSub();
  if (pos !== tokens.length) throw new Error(`Invalid expression: "${expr}"`);
  return result;
}

function requireString(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`Missing required string argument "${key}"`);
  }
  return value;
}

export const tools: Record<string, AgentTool> = {
  search_documents: {
    definition: {
      type: "function",
      function: {
        name: "search_documents",
        description:
          "Search the local knowledge base for passages relevant to a query. Use this whenever the user asks about facts, documents, or anything that might be stored in the knowledge base.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "The search query" },
            top_k: { type: "number", description: "How many passages to return (default 5)" },
          },
          required: ["query"],
        },
      },
    },
    async execute(args) {
      const query = requireString(args, "query");
      const topK = typeof args.top_k === "number" ? Math.min(args.top_k, 10) : 5;
      const results = await retrieve(query, topK);
      if (results.length === 0) {
        return "No relevant passages found in the knowledge base.";
      }
      return results
        .map(
          (r, i) =>
            `[${i + 1}] (doc: "${r.docTitle}", score: ${r.score.toFixed(3)})\n${r.text}`
        )
        .join("\n\n");
    },
  },

  list_documents: {
    definition: {
      type: "function",
      function: {
        name: "list_documents",
        description: "List all documents currently stored in the knowledge base.",
        parameters: { type: "object", properties: {} },
      },
    },
    async execute() {
      const store = await getVectorStore();
      const docs = await store.listDocuments();
      if (docs.length === 0) return "The knowledge base is empty.";
      return docs
        .map((d) => `- "${d.title}" (id: ${d.id}, chunks: ${d.chunkCount}, added: ${d.createdAt})`)
        .join("\n");
    },
  },

  save_note: {
    definition: {
      type: "function",
      function: {
        name: "save_note",
        description:
          "Save a note or piece of information into the knowledge base so it can be retrieved later. Use when the user asks you to remember or store something.",
        parameters: {
          type: "object",
          properties: {
            title: { type: "string", description: "Short title for the note" },
            content: { type: "string", description: "The content to store" },
          },
          required: ["title", "content"],
        },
      },
    },
    async execute(args) {
      const title = requireString(args, "title");
      const content = requireString(args, "content");
      const result = await ingestText({ title, text: content, source: "agent-note" });
      return `Saved note "${result.title}" (${result.chunkCount} chunk(s), id: ${result.docId}).`;
    },
  },

  calculator: {
    definition: {
      type: "function",
      function: {
        name: "calculator",
        description:
          "Evaluate a basic arithmetic expression. Supports + - * / % ^ and parentheses. Use for any math instead of computing it yourself.",
        parameters: {
          type: "object",
          properties: {
            expression: { type: "string", description: "e.g. (2 + 3) * 4 ^ 2" },
          },
          required: ["expression"],
        },
      },
    },
    async execute(args) {
      const expression = requireString(args, "expression");
      const value = evaluateExpression(expression);
      return `${expression} = ${value}`;
    },
  },

  get_current_time: {
    definition: {
      type: "function",
      function: {
        name: "get_current_time",
        description: "Get the current local date and time.",
        parameters: { type: "object", properties: {} },
      },
    },
    async execute() {
      return new Date().toString();
    },
  },
};

export const toolDefinitions: ToolDefinition[] = Object.values(tools).map((t) => t.definition);
