export interface DocumentMeta {
  id: string;
  title: string;
  source?: string;
  createdAt: string;
  chunkCount: number;
}

export interface Chunk {
  id: string;
  docId: string;
  index: number;
  text: string;
  embedding: number[];
}

export interface RetrievedChunk {
  id: string;
  docId: string;
  docTitle: string;
  index: number;
  text: string;
  score: number;
}

export interface ToolCall {
  function: {
    name: string;
    arguments: Record<string, unknown> | string;
  };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: ToolCall[];
  tool_name?: string;
}

export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, unknown>;
      required?: string[];
    };
  };
}

export interface AgentStep {
  tool: string;
  args: Record<string, unknown>;
  result: string;
}
