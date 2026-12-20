import jwt from "jsonwebtoken";
import { User, env, url } from "../db.js";
import { browserPolicy } from "../browser-policy.js";
export const { cookie, sessionCookie, helmetOptions } = browserPolicy(
  url,
  env.EMBED_ORIGIN,
);
export function fail(status, message) {
  throw Object.assign(Error(message), { status });
}
export function session(res, user) {
  res.cookie(
    "session",
    jwt.sign({ sub: String(user._id) }, env.JWT_SECRET, { expiresIn: "8h" }),
    { ...sessionCookie, maxAge: 28800000 },
  );
}
export async function identify(req, res, next) {
  let id;
  try {
    id = jwt.verify(req.cookies.session, env.JWT_SECRET, {
      algorithms: ["HS256"],
    }).sub;
  } catch {
    return next();
  }
  req.user = await User.findById(id);
  next();
}
export function protect(req, res, next) {
  if (!req.user) fail(401, "Sign in first");
  next();
}
export function errors(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.code === 11000)
    return res.status(409).json({ error: "Already registered or connected" });
  if (err.name === "ZodError")
    return res.status(400).json({ error: err.issues[0].message });
  const status = err.status || 500;
  res.status(status).json({
    error:
      status === 500
        ? "Internal error"
        : err.type
          ? "Invalid request"
          : err.message,
  });
}
