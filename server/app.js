import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { api } from "./routes/api.js";
import { errors } from "./middleware/auth.js";
import { redis, User, url } from "./db.js";
export const app = express();
app.use(
  helmet(
    url.startsWith("https:")
      ? {}
      : {
          strictTransportSecurity: false,
          contentSecurityPolicy: {
            directives: { upgradeInsecureRequests: null },
          },
        },
  ),
  cookieParser(),
);
app.get("/health", async (req, res) => {
  await Promise.all([redis.ping(), User.db.db.admin().ping()]);
  res.json({ ok: true });
});
app.use(
  "/api",
  rateLimit({ limit: 240, windowMs: 60000 }),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  },
  api,
);
app.use(express.static("dist"), errors);
