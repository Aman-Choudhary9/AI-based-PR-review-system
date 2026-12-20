import mongoose from "mongoose";
import Redis from "ioredis";
import { Queue } from "bullmq";
export const env = process.env;
export const url = env.APP_URL || "http://localhost:5173";
if (!env.JWT_SECRET || env.JWT_SECRET.length < 32)
  throw Error("Set JWT_SECRET (32+ random characters)");
export const redis = new Redis(env.REDIS_URL || "redis://127.0.0.1:6379", {
  maxRetriesPerRequest: null,
});
export const queue = new Queue("reviews", { connection: redis });
const owner = { type: mongoose.Schema.Types.ObjectId, required: true };
const model = (name, fields, index, unique = false) => {
  const schema = new mongoose.Schema(fields, { timestamps: true });
  if (index) schema.index(index, { unique });
  return mongoose.model(name, schema);
};
export const User = model("User", {
  email: { type: String, unique: true, sparse: true },
  password: String,
  githubId: { type: String, unique: true, sparse: true },
  login: String,
});
export const Repo = model(
  "Repo",
  { owner, name: String },
  { owner: 1, name: 1 },
  true,
);
export const Review = model(
  "Review",
  {
    owner,
    repo: String,
    number: Number,
    sha: String,
    status: { type: String, default: "queued" },
    score: Number,
    summary: String,
    engine: String,
    findings: [
      {
        category: String,
        severity: String,
        file: String,
        message: String,
        suggestion: String,
      },
    ],
  },
  { owner: 1, createdAt: -1 },
);
export async function connect() {
  await mongoose.connect(env.MONGO_URL || "mongodb://127.0.0.1:27017/reviews");
  await Promise.all([
    User.init(),
    Repo.init(),
    Review.init(),
    queue.waitUntilReady(),
  ]);
}
