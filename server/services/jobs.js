import { Review, queue } from "../db.js";
import { github } from "./github.js";
import { sample, analyze } from "./analyze.js";
export const demo = "studio/sample";
export async function enqueue(owner, repo, number) {
  const review = await Review.create({ owner, repo, number });
  try {
    await queue.add(
      "review",
      { id: review.id },
      { jobId: review.id, removeOnComplete: 500, removeOnFail: 500 },
    );
  } catch (err) {
    await review.updateOne({ status: "failed" });
    throw err;
  }
  return review;
}
export async function processReview({ data: { id } }) {
  const review = await Review.findById(id);
  if (!review) return;
  try {
    await review.updateOne({ status: "running" });
    let files = sample,
      sha = "example",
      partial = false;
    if (review.repo !== demo) {
      const path = "/repos/" + review.repo + "/pulls/" + review.number;
      const pr = await github(path);
      sha = pr.head.sha;
      const changes = await github(path + "/files?per_page=100");
      files = [];
      let remaining = 48000;
      partial = pr.changed_files > changes.length;
      for (const { filename, patch } of changes) {
        if (!patch || !remaining) {
          partial = true;
          continue;
        }
        if (patch.length > remaining) partial = true;
        files.push({ filename, patch: patch.slice(0, remaining) });
        remaining = Math.max(0, remaining - patch.length);
      }
      if (!files.length) throw Error("No readable patches");
    }
    const result = await analyze(
      files,
      review.repo === demo ? "mock" : undefined,
    );
    if (partial)
      result.summary =
        "Partial diff. Some changes were omitted. " + result.summary;
    await review.updateOne({ ...result, sha, status: "complete" });
  } catch (err) {
    await review.updateOne({
      status: "failed",
      summary:
        "Check PR visibility, readable changes, GitHub quota and AI configuration.",
    });
    throw Error("Review failed: " + err.name);
  }
}
