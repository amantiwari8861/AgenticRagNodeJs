import { Router } from "express";
import { z } from "zod";
import { AppError } from "../middleware/error";
import { runAgent } from "../modules/agent/agent.service";

const router = Router();

const ChatSchema = z.object({
  message: z.string().min(1),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .max(50)
    .optional(),
});

router.post("/chat", async (req, res) => {
  const result = ChatSchema.safeParse(req.body);
  if (!result.success) {
    const detail = result.error.issues
      .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
      .join("; ");
    throw new AppError(400, `Invalid request: ${detail}`);
  }
  const { message, history } = result.data;
  const agentResult = await runAgent({ message, history });
  res.json(agentResult);
});

export default router;
