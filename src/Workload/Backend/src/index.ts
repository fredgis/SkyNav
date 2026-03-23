import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { healthRouter } from "./routes/health.js";
import { chatRouter } from "./routes/chat.js";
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

// Trust first proxy (Azure App Service / reverse proxy) for accurate req.ip
app.set("trust proxy", 1);

// ---------------------------------------------------------------------------
// Rate limiters
// ---------------------------------------------------------------------------

/** Sidebar chat fallback — user initiated messages only. */
const chatRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 40,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipFailedRequests: true,
  message: { error: "Too many requests" },
});

/** Copilot runtime background traffic — suggestions/state sync can be chatty. */
const copilotRuntimeRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 180,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipFailedRequests: true,
  message: { error: "Too many requests" },
});

/** Webhook — 30 req / min per IP. */
const webhookRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests" },
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
app.use("/health", healthRouter);
app.use("/api/chat", chatRateLimiter, chatRouter);
app.use("/api/copilotkit", copilotRuntimeRateLimiter, copilotKitRouter);
app.use("/api/telemetry", fabricAuthMiddleware, telemetryRouter);
app.use("/api/webhook", webhookRateLimiter, webhookAuthMiddleware, webhookRouter);
app.use("/api/ontology", fabricAuthMiddleware, ontologyRouter);

app.listen(PORT, () => {
  console.log(`SkyNav Backend running on port ${PORT}`);
});

export { app };
