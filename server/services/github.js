import { fail } from "../middleware/auth.js";
import { redis } from "../db.js";
export async function github(path, token) {
  const key = "github:" + path;
  if (!token) {
    const hit = await redis.get(key);
    if (hit) return JSON.parse(hit);
  }
  const response = await fetch("https://api.github.com" + path, {
    headers: token ? { Authorization: "Bearer " + token } : {},
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    fail(
      502,
      "GitHub request failed (" +
        response.status +
        "). Check public access and API quota.",
    );
  const data = await response.json();
  if (!token) await redis.set(key, JSON.stringify(data), "EX", 30);
  return data;
}
