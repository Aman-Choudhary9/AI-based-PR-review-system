import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import request from "supertest";
import { Worker } from "bullmq";
import mongoose from "mongoose";
Object.assign(process.env, {
  GITHUB_CLIENT_ID: randomUUID(),
  GITHUB_CLIENT_SECRET: randomUUID(),
  JWT_SECRET: randomUUID(),
  MONGO_URL: "mongodb://127.0.0.1:27017/test_" + randomUUID(),
  REDIS_URL: "redis://127.0.0.1:6379/14",
  APP_URL: "http://localhost:5173",
  AI_MODE: "mock",
});
const { app } = await import("../server/app.js");
const { connect, redis, queue } = await import("../server/db.js");
const { processReview } = await import("../server/services/jobs.js");
await connect();
const worker = new Worker("reviews", processReview, { connection: redis });
after(async () => {
  await worker.close();
  await queue.close();
  await redis.quit();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
test("auth, ownership, webhook delivery and asynchronous review history", async () => {
  const client = request.agent(app);
  const post = (path, body = {}, agent = client) =>
    agent
      .post("/api/" + path)
      .set("Origin", process.env.APP_URL)
      .send(body);
  const account = { email: "dev@example.com", password: randomUUID() };
  await client.get("/api/dashboard").expect(401);
  await client.post("/api/auth/register").send(account).expect(403);
  await post("auth/register", account).expect(201);
  await post("logout").expect(204);
  await post("auth/login", { ...account, password: randomUUID() }).expect(401);
  await post("auth/login", account).expect(204);
  await post("repos", { name: "../bad" }).expect(400);
  const repo = "example/" + randomUUID();
  const base = "/repos/" + repo;
  await redis.set(
    "github:" + base,
    JSON.stringify({ full_name: repo }),
    "EX",
    60,
  );
  await redis.set(
    "github:" + base + "/pulls/1",
    JSON.stringify({ head: { sha: "abc" }, changed_files: 1 }),
    "EX",
    60,
  );
  await redis.set(
    "github:" + base + "/pulls/1/files?per_page=100",
    JSON.stringify([{ filename: "test.js", patch: "+eval(input)" }]),
    "EX",
    60,
  );
  const {
    body: { _id },
  } = await post("repos", { name: repo }).expect(201);
  const path = "/api/repos/" + _id;
  const other = request.agent(app);
  await post(
    "auth/register",
    { ...account, email: "other@example.com" },
    other,
  ).expect(201);
  await other.get(path + "/hook").expect(404);
  const {
    body: { secret },
  } = await client.get(path + "/hook").expect(200);
  const payload = {
    action: "opened",
    repository: { full_name: repo },
    number: 1,
  };
  const send = (sig) =>
    client
      .post("/api/hooks/" + _id)
      .set("X-GitHub-Event", "pull_request")
      .set("X-Hub-Signature-256", sig)
      .send(payload);
  const signature =
    "sha256=" +
    createHmac("sha256", secret).update(JSON.stringify(payload)).digest("hex");
  await send("invalid").expect(401);
  await send(signature).expect(202);
  await send(signature).expect(204);
  await post("demo").expect(202);
  let results;
  for (let i = 0; i < 50; i++) {
    results = (await client.get("/api/dashboard").expect(200)).body.reviews;
    if (results.length === 2 && results.every((r) => r.status === "complete"))
      break;
    await sleep(100);
  }
  assert.deepEqual(results.map((r) => r.score).sort(), [66, 80]);
  assert.equal((await other.get("/api/dashboard")).body.reviews.length, 0);
  await client.delete(path).set("Origin", process.env.APP_URL).expect(204);
});
test("OAuth callback binds the session and rejects replay", async (t) => {
  const client = request.agent(app);
  const start = await client.get("/api/auth/github").expect(302);
  const state = new URL(start.headers.location).searchParams.get("state");
  const callback =
    "/api/auth/github/callback?code=" + randomUUID() + "&state=" + state;
  await request(app).get(callback).expect(403);
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url === "https://github.com/login/oauth/access_token")
      return Response.json({ access_token: randomUUID() });
    assert.equal(url, "https://api.github.com/user");
    return Response.json({ id: 123, login: "octocat" });
  });
  await client.get(callback).expect(302);
  assert.equal((await client.get("/api/me")).body.user.login, "octocat");
  await client.get(callback).expect(403);
});
