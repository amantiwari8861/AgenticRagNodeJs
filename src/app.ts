import express from "express";
import { errorHandler } from "./middleware/error";
import agentRoutes from "./routes/agent.routes";
import healthRoutes from "./routes/health.routes";
import ragRoutes from "./routes/rag.routes";

export function createApp(): express.Express {
  const app = express();

  app.use(express.json({ limit: "10mb" }));

  app.use("/api/health", healthRoutes);
  app.use("/api/rag", ragRoutes);
  app.use("/api/agent", agentRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use(errorHandler);

  return app;
}
