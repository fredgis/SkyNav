import express from "express";
import cors from "cors";
import { healthRouter } from "./routes/health.js";
import { copilotKitRouter } from "./routes/copilotkit.js";
import { telemetryRouter } from "./routes/telemetry.js";
import { webhookRouter } from "./routes/webhook.js";
import { ontologyRouter } from "./routes/ontology.js";
import { fabricAuthMiddleware } from "./middleware/fabric-auth.js";
import { webhookAuthMiddleware } from "./middleware/webhook-auth.js";

const app = express();
const PORT = process.env.PORT ?? 5002;

app.use(
  cors({
    origin:
      process.env.NODE_ENV === "development"
        ? true
        : ["https://skynav.fredgis.com", /\.fabric\.microsoft\.com$/],
    credentials: true,
  })
);
app.use(express.json());

// Routes
app.use("/health", healthRouter);
app.use("/api/copilotkit", fabricAuthMiddleware, copilotKitRouter);
app.use("/api/telemetry", fabricAuthMiddleware, telemetryRouter);
app.use("/api/webhook", webhookAuthMiddleware, webhookRouter);
app.use("/api/ontology", ontologyRouter);

app.listen(PORT, () => {
  console.log(`SkyNav Backend running on port ${PORT}`);
});

export { app };
