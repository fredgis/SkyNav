import express from "express";
import cors from "cors";
import { healthRouter } from "./routes/health.js";
import { copilotKitRouter } from "./routes/copilotkit.js";
import { telemetryRouter } from "./routes/telemetry.js";
import { webhookRouter } from "./routes/webhook.js";
import { ontologyRouter } from "./routes/ontology.js";

const app = express();
const PORT = process.env.PORT ?? 5002;

app.use(cors());
app.use(express.json());

// Routes
app.use("/health", healthRouter);
app.use("/api/copilotkit", copilotKitRouter);
app.use("/api/telemetry", telemetryRouter);
app.use("/api/webhook", webhookRouter);
app.use("/api/ontology", ontologyRouter);

app.listen(PORT, () => {
  console.log(`SkyNav Backend running on port ${PORT}`);
});

export { app };
