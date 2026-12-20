import test from "node:test";
import assert from "node:assert/strict";
import { analyze, sample } from "../server/services/analyze.js";
test("deducts severity weights and supplies fixes", async () => {
  const report = await analyze(sample, "mock");
  assert.equal(report.score, 66);
  assert.deepEqual(
    report.findings.map((f) => f.category),
    ["security", "bug", "quality"],
  );
  assert.ok(report.findings.every((f) => f.suggestion));
});
test("ignores removed lines and bounds score", async () => {
  assert.equal(
    (await analyze([{ filename: "a", patch: "-eval(x)\n+safe()" }], "mock"))
      .score,
    100,
  );
  assert.equal((await analyze(Array(5).fill(sample[0]), "mock")).score, 0);
});
test("OpenAI adapter requests structured output and scores the response", async (t) => {
  const { createServer } = await import("node:http");
  let body;
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    body = JSON.parse(raw);
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        choices: [
          {
            index: 0,
            finish_reason: "stop",
            message: {
              role: "assistant",
              content: JSON.stringify({ summary: "Checked", findings: [] }),
            },
          },
        ],
      }),
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  process.env.OPENAI_BASE_URL =
    "http://127.0.0.1:" + server.address().port + "/v1";
  process.env.OPENAI_API_KEY = crypto.randomUUID();
  process.env.OPENAI_MODEL = "test-model";
  const result = await analyze(sample, "openai");
  assert.equal(body.model, "test-model");
  assert.equal(body.response_format.type, "json_schema");
  assert.equal(result.summary, "Checked");
  assert.equal(result.score, 100);
});
