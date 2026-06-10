import { AgentStep, ChatMessage } from "../../model/types";
import { chat } from "../llm/ollama.client";
import { toolDefinitions, tools } from "./tools";

const AGENT_SYSTEM_PROMPT = `You are a helpful local assistant with access to tools.

Guidelines:
- For questions about facts, documents, or stored knowledge, ALWAYS use search_documents before answering. Never invent document contents.
- Use the calculator tool for any arithmetic.
- Use save_note when the user asks you to remember something.
- After gathering what you need, give a clear, direct final answer. Mention which documents your answer came from when relevant.
- If the knowledge base has nothing relevant, say so honestly.`;

const MAX_ITERATIONS = 6;
const MAX_TOOL_RESULT_CHARS = 4000;

export interface AgentResult {
  answer: string;
  steps: AgentStep[];
}

function parseArgs(raw: Record<string, unknown> | string | undefined): Record<string, unknown> {
  if (raw === undefined) return {};
  // Ollama normally returns parsed objects, but guard against models
  // that emit arguments as a JSON string.
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return typeof parsed === "object" && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return raw;
}

export async function runAgent(input: {
  message: string;
  history?: ChatMessage[];
}): Promise<AgentResult> {
  const messages: ChatMessage[] = [
    { role: "system", content: AGENT_SYSTEM_PROMPT },
    ...(input.history ?? []),
    { role: "user", content: input.message },
  ];
  const steps: AgentStep[] = [];

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const reply = await chat({ messages, tools: toolDefinitions });
    messages.push(reply);

    if (!reply.tool_calls || reply.tool_calls.length === 0) {
      return { answer: reply.content, steps };
    }

    for (const call of reply.tool_calls) {
      const name = call.function.name;
      const args = parseArgs(call.function.arguments);
      const tool = tools[name];

      let result: string;
      if (!tool) {
        result = `Unknown tool: ${name}. Available tools: ${Object.keys(tools).join(", ")}`;
      } else {
        try {
          result = await tool.execute(args);
        } catch (err) {
          result = `Tool error: ${(err as Error).message}`;
        }
      }

      if (result.length > MAX_TOOL_RESULT_CHARS) {
        result = `${result.slice(0, MAX_TOOL_RESULT_CHARS)}\n...[truncated]`;
      }

      steps.push({ tool: name, args, result });
      messages.push({ role: "tool", content: result, tool_name: name });
    }
  }

  // Iteration budget exhausted — force a final answer without tools.
  messages.push({
    role: "user",
    content:
      "Stop using tools now. Give your best final answer based on the information gathered so far.",
  });
  const final = await chat({ messages });
  return { answer: final.content, steps };
}
