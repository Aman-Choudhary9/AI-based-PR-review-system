import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { Repo, Review, redis, env, url } from "../db.js";
import { fail } from "../middleware/auth.js";
import { github } from "../services/github.js";
import { enqueue, demo } from "../services/jobs.js";
const name = z
  .string()
  .regex(/^[\w-]+\/[\w-][\w.-]*$/, "Enter owner/repository")
  .max(150)
  .toLowerCase();
const number = z.number().int().positive().max(2147483647);
const key = (id) =>
  createHmac("sha256", env.JWT_SECRET)
    .update("hook:" + id)
    .digest("hex");
async function owned(req) {
  const repo = await Repo.findOne({
    _id: z
      .string()
      .regex(/^[a-f0-9]{24}$/)
      .parse(req.params.id),
    owner: req.user.id,
  });
  if (!repo) fail(404, "Repository not found");
  return repo;
}
export async function dashboard(req, res) {
  const owner = req.user.id;
  const repos = await Repo.find({ owner }).sort("-createdAt");
  const reviews = await Review.find({ owner }).sort("-createdAt").limit(100);
  res.json({ repos, reviews });
}
export async function add(req, res) {
  const repo = name.parse(req.body?.name);
  if (repo === demo) fail(400, "Reserved demo name");
  const data = await github("/repos/" + repo);
  if (data.private || data.full_name.toLowerCase() !== repo)
    fail(400, "Use the current public repository name");
  res.status(201).json(await Repo.create({ owner: req.user.id, name: repo }));
}
export async function remove(req, res) {
  await (await owned(req)).deleteOne();
  res.sendStatus(204);
}
export async function run(req, res) {
  const repo = await owned(req);
  res
    .status(202)
    .json(
      await enqueue(req.user.id, repo.name, number.parse(req.body?.number)),
    );
}
export async function hookInfo(req, res) {
  const repo = await owned(req);
  res.json({ url: url + "/api/hooks/" + repo.id, secret: key(repo.id) });
}
export async function webhook(req, res) {
  if (!Buffer.isBuffer(req.body)) fail(415, "Use application/json");
  const id = z
    .string()
    .regex(/^[a-f0-9]{24}$/)
    .parse(req.params.id);
  const signature = Buffer.from(req.get("x-hub-signature-256") || "");
  const expected = Buffer.from(
    "sha256=" + createHmac("sha256", key(id)).update(req.body).digest("hex"),
  );
  if (
    signature.length !== expected.length ||
    !timingSafeEqual(signature, expected)
  )
    fail(401, "Bad signature");
  let event;
  try {
    event = JSON.parse(req.body);
  } catch {
    fail(400, "Invalid JSON");
  }
  if (
    req.get("x-github-event") !== "pull_request" ||
    !["opened", "synchronize", "reopened"].includes(event.action)
  )
    return res.sendStatus(204);
  const repo = await Repo.findById(id);
  if (!repo || repo.name !== name.parse(event.repository?.full_name))
    fail(403, "Repository mismatch");
  const n = number.parse(event.number);
  const delivery = "delivery:" + id + ":" + expected.toString("hex");
  if (!(await redis.set(delivery, "1", "EX", 86400, "NX")))
    return res.sendStatus(204);
  try {
    await enqueue(repo.owner, repo.name, n);
  } catch (err) {
    await redis.del(delivery);
    throw err;
  }
  res.sendStatus(202);
}
