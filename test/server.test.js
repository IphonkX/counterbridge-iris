import test from "node:test";
import assert from "node:assert/strict";
import { validateTranslate, validateGenerate, jobPath, server } from "../server.js";

test("translate validation", () => {
  assert.match(validateTranslate({}), /required/);
  assert.match(validateTranslate({ data: "x".repeat(200), mime_type: "text/plain" }), /mime_type/);
  assert.equal(validateTranslate({ data: "x".repeat(200), mime_type: "video/webm" }), null);
});
test("generate validation", () => {
  assert.match(validateGenerate({ text: " " }), /required/);
  assert.match(validateGenerate({ text: "x".repeat(501) }), /500/);
  assert.equal(validateGenerate({ text: "Please wait here." }), null);
});
test("job path cannot escape", () => {
  assert.equal(jobPath("translation", "../admin"), null);
  assert.equal(jobPath("translation", "job_123"), "/sign/translations/job_123");
  assert.equal(jobPath("generation", "job_123"), "/sign/generations/job_123");
  assert.equal(jobPath("other", "job_123"), null);
});
test("health and demo flow over HTTP", async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const health = await (await fetch(base + "/api/health")).json();
    assert.equal(health.ok, true);
    assert.equal(health.model, "iris.5.glance");
    const home = await (await fetch(base + "/")).text();
    assert.match(home, /CounterBridge/);
    const gen = await (await fetch(base + "/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "Please wait here." }) })).json();
    assert.equal(gen.text, "Please wait here.");
    const bad = await fetch(base + "/api/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    assert.equal(bad.status, 400);
  } finally { server.close(); }
});
