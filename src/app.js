import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import helmet from "helmet";
import { ensureDb } from "./config/db.js";
import routes from "./routes/index.js";
import { errorMiddleware, notFound } from "./middleware/middleware.js";

dotenv.config();

const app = express();

// Security headers
app.use(
  helmet({
    // allow the frontend to be served and fonts/images loaded locally
    contentSecurityPolicy: false,
  })
);

// Body parsers
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true }));

// DB connection (Vercel serverless me per-request, local me cached)
app.use(ensureDb);

// Static frontend (HTML/CSS/JS)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.join(__dirname, "..", "public")));

// API routes
app.use("/api", routes);

// 404 + error handlers
app.use(notFound);
app.use(errorMiddleware);

// Local dev/prod me hi listen karo — Vercel (serverless) me nahi
if (!process.env.VERCEL) {
  const startServer = async () => {
    const { connectDB } = await import("./config/db.js");
    await connectDB();

    const port = process.env.PORT || process.env.port || 5000;
    app.listen(port, () => {
      console.log(`Server running at http://localhost:${port}`);
    });
  };

  startServer();
}

export default app;
