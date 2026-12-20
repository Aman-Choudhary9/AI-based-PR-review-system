import express from "express";
import { rateLimit } from "express-rate-limit";
import { identify, protect, sessionCookie, fail } from "../middleware/auth.js";
import { url } from "../db.js";
import * as auth from "../controllers/accounts.js";
import * as review from "../controllers/reviews.js";
import { enqueue, demo } from "../services/jobs.js";
export const api = express.Router();
api.post(
  "/hooks/:id",
  express.raw({ type: "application/json", limit: "2mb" }),
  review.webhook,
);
api.use(
  (req, res, next) => {
    if (req.method !== "GET" && req.get("origin") !== url)
      fail(403, "Invalid origin");
    next();
  },
  express.json({ limit: "10kb" }),
  identify,
);
api.get("/me", (req, res) =>
  res.json({
    user: req.user ? { email: req.user.email, login: req.user.login } : null,
    oauth: auth.enabled,
  }),
);
api.use("/auth", rateLimit({ windowMs: 600000, limit: 25 }));
api.post("/auth/register", auth.register);
api.post("/auth/login", auth.login);
api.get("/auth/github", auth.oauth);
api.get("/auth/github/callback", auth.callback);
api.post("/logout", (req, res) =>
  res.clearCookie("session", sessionCookie).sendStatus(204),
);
api.use(protect);
api.get("/dashboard", review.dashboard);
api.post("/repos", review.add);
api.delete("/repos/:id", review.remove);
api.get("/repos/:id/hook", review.hookInfo);
api.post(
  "/repos/:id/reviews",
  rateLimit({ windowMs: 60000, limit: 10, keyGenerator: (req) => req.user.id }),
  review.run,
);
api.post("/demo", async (req, res) =>
  res.status(202).json(await enqueue(req.user.id, demo, 42)),
);
