import test from "node:test";
import assert from "node:assert/strict";
import { browserPolicy } from "../server/browser-policy.js";
import express from "express";
import helmet from "helmet";
import request from "supertest";

async function headers(parent) {
  const { cookie, sessionCookie, helmetOptions } = browserPolicy(
    "https://app.example",
    parent,
  );
  const app = express();
  app.use(helmet(helmetOptions));
  app.get("/", (req, res) =>
    res
      .cookie("session", "test", sessionCookie)
      .cookie("state", "test", cookie)
      .sendStatus(200),
  );
  return (await request(app).get("/").expect(200)).headers;
}

test("default policy keeps same-origin frames and Lax sessions", async () => {
  const h = await headers();
  assert.match(h["content-security-policy"], /frame-ancestors 'self';/);
  assert.match(h["set-cookie"][0], /SameSite=Lax/);
});

test("preview permits only the configured parent and isolates the session by top-level site", async () => {
  const h = await headers("https://panel.example");
  assert.match(
    h["content-security-policy"],
    /frame-ancestors 'self' https:\/\/panel\.example;/,
  );
  const [session, state] = h["set-cookie"];
  for (const attribute of [
    "HttpOnly",
    "Secure",
    "Partitioned",
    "SameSite=None",
  ])
    assert.ok(session.includes(attribute));
  assert.match(state, /SameSite=Lax/);
});

test("preview rejects insecure, wildcard and multi-origin settings", () => {
  for (const parent of [
    "http://panel.example",
    "https://*.example",
    "https://panel.example/path",
    "https://a.example https://b.example",
  ]) {
    assert.throws(() => browserPolicy("https://app.example", parent));
  }
  assert.throws(() =>
    browserPolicy("http://localhost:3000", "https://panel.example"),
  );
});
