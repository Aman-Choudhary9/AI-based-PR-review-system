import { Worker } from "bullmq";
import { connect, redis } from "./db.js";
import { processReview } from "./services/jobs.js";
await connect();
const worker = new Worker("reviews", processReview, {
  connection: redis,
  concurrency: 3,
});
worker.on("failed", (job, error) => console.error(job?.id, error.message));
worker.on("error", (error) => console.error(error.name));
await worker.waitUntilReady();
console.log("Review worker ready");
