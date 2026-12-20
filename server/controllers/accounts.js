import { z } from "zod";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { User, env, url, redis } from "../db.js";
import { cookie, fail, session } from "../middleware/auth.js";
import { github } from "../services/github.js";
const credentials = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z
    .string()
    .min(10)
    .refine((p) => Buffer.byteLength(p) <= 72, "Use at most 72 password bytes"),
});
export async function register(req, res) {
  const { email, password } = credentials.parse(req.body);
  session(
    res,
    await User.create({ email, password: await bcrypt.hash(password, 12) }),
  );
  res.sendStatus(201);
}
export async function login(req, res) {
  const { email, password } = credentials.parse(req.body);
  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.password)))
    fail(401, "Incorrect email or password");
  session(res, user);
  res.sendStatus(204);
}
export const enabled = Boolean(
  env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET,
);
const params = {
  client_id: env.GITHUB_CLIENT_ID,
  redirect_uri: url + "/api/auth/github/callback",
};
export async function oauth(req, res) {
  if (!enabled) fail(503, "Configure GitHub OAuth first");
  const state = randomUUID();
  await redis.set(
    "oauth:" + state,
    String(req.user?._id || "guest"),
    "EX",
    600,
  );
  res.cookie("state", state, { ...cookie, maxAge: 600000 });
  res.redirect(
    "https://github.com/login/oauth/authorize?" +
      new URLSearchParams({ ...params, state, scope: "read:user" }),
  );
}
export async function callback(req, res) {
  const { code, state } = z
    .object({ state: z.uuid(), code: z.string() })
    .parse(req.query);
  if (
    !enabled ||
    state !== req.cookies.state ||
    (await redis.getdel("oauth:" + state)) !== String(req.user?._id || "guest")
  )
    fail(403, "Expired OAuth state");
  res.clearCookie("state", cookie);
  const r = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams({
      ...params,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
    }),
    signal: AbortSignal.timeout(10000),
  });
  const token = (await r.json()).access_token;
  if (!token) fail(401, "GitHub authorization failed");
  const { id, login } = await github("/user", token);
  const githubId = String(id);
  if (req.user?.githubId && req.user.githubId !== githubId)
    fail(409, "Another GitHub account is linked");
  const user = await User.findOneAndUpdate(
    req.user ? { _id: req.user._id } : { githubId },
    { githubId, login },
    { upsert: !req.user, returnDocument: "after" },
  );
  session(res, user);
  res.redirect(url);
}
