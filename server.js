import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("./public/", import.meta.url));
const port = Number(process.env.PORT || 4178);
const apiBase = (process.env.SIGN_SPEAK_API_BASE || "https://api.sign-speak.com/v1").replace(/\/$/, "");
const apiKey = process.env.SIGN_SPEAK_API_KEY || "";
const model = process.env.SIGN_SPEAK_MODEL || "iris.5.glance";
const generationModel = process.env.SIGN_SPEAK_GENERATION_MODEL || "slg.3.md";
const MAX_BODY = 12 * 1024 * 1024; // demo clips only, well under API 100 MB inline limit

const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };

export function validateTranslate(body) {
  if (!body || typeof body.data !== "string" || body.data.length < 100) return "video data is required";
  if (!/^video\/(mp4|webm|quicktime)$/.test(body.mime_type || "")) return "mime_type must be video/mp4, video/webm, or video/quicktime";
  if (body.data.length > MAX_BODY) return "clip too large for this demo, keep it under about 8 MB";
  return null;
}
export function validateGenerate(body) {
  const text = (body?.text || "").trim();
  if (!text) return "text is required";
  if (text.length > 500) return "keep counter replies under 500 characters";
  return null;
}
export function jobPath(kind, id) {
  if (!/^[A-Za-z0-9_-]{3,80}$/.test(id || "")) return null;
  return kind === "translation" ? `/sign/translations/${id}` : kind === "generation" ? `/sign/generations/${id}` : null;
}

async function upstream(path, payload) {
  const res = await fetch(apiBase + path, {
    method: payload ? "POST" : "GET",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 500) }; }
  return { status: res.status, data, location: res.headers.get("location") };
}

function send(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}
async function readBody(req) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > MAX_BODY) throw new Error("body too large"); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname === "/api/health") return send(res, 200, { ok: true, live: Boolean(apiKey), model, generationModel, demo: !apiKey });
    if (url.pathname === "/api/translate" && req.method === "POST") {
      const body = await readBody(req);
      const err = validateTranslate(body); if (err) return send(res, 400, { error: err });
      if (!apiKey) return send(res, 200, { demo: true, status: "completed", text: "Demo mode, no API key configured. Live mode sends this clip to IRIS 5 and shows the real translation here.", segments: [{ start: 0, end: 4, text: "Demo mode, no API key configured." }] });
      const r = await upstream("/sign/translations", { model, input: { data: body.data, mime_type: body.mime_type } });
      return send(res, r.status, { ...r.data, location: r.location });
    }
    if (url.pathname === "/api/generate" && req.method === "POST") {
      const body = await readBody(req);
      const err = validateGenerate(body); if (err) return send(res, 400, { error: err });
      if (!apiKey) return send(res, 200, { demo: true, status: "completed", text: body.text.trim(), note: "Demo mode, live mode returns a signing avatar video from POST /sign/generations." });
      const r = await upstream("/sign/generations", { model: generationModel, input: { text: body.text.trim() } });
      return send(res, r.status, { ...r.data, location: r.location });
    }
    const job = url.pathname.match(/^\/api\/job\/(translation|generation)\/([^/]+)$/);
    if (job && req.method === "GET") {
      const path = jobPath(job[1], decodeURIComponent(job[2]));
      if (!path) return send(res, 400, { error: "bad job id" });
      if (!apiKey) return send(res, 200, { demo: true, status: "completed" });
      const r = await upstream(path);
      return send(res, r.status, r.data);
    }
    if (req.method !== "GET") return send(res, 405, { error: "method not allowed" });
    const name = url.pathname === "/" ? "index.html" : normalize(url.pathname).replace(/^\/+/, "");
    if (name.includes("..")) return send(res, 400, { error: "bad path" });
    const file = await readFile(join(root, name));
    res.writeHead(200, { "Content-Type": types[extname(name)] || "application/octet-stream" });
    res.end(file);
  } catch (e) {
    send(res, e.code === "ENOENT" ? 404 : 500, { error: e.code === "ENOENT" ? "not found" : String(e.message || e) });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(port, () => console.log(`CounterBridge http://localhost:${port} live=${Boolean(apiKey)} model=${model} generationModel=${generationModel}`));
}
