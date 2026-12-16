const $ = (id) => document.getElementById(id);
const history = [];
function log(who, text) {
  history.push({ who, text });
  const li = document.createElement("li");
  li.textContent = `${who}: ${text}`;
  $("history").append(li);
}
async function poll(kind, id, statusEl) {
  for (let i = 0; i < 60; i++) {
    const r = await fetch(`/api/job/${kind}/${encodeURIComponent(id)}`);
    const d = await r.json();
    statusEl.textContent = `Status: ${d.status || r.status}`;
    if (["completed", "failed", "rejected"].includes(d.status)) return d;
    await new Promise((s) => setTimeout(s, 3000));
  }
  throw new Error("timed out waiting for the job");
}
function jobId(d) { return d.id || d.job_id || (d.location || "").split("/").pop(); }
function videoUrl(d) { return d.video_url || d.output_url || d.url || d.result?.video_url || d.file?.url || ""; }

async function translate(blob, mime) {
  $("signStatus").textContent = "Sending clip to IRIS 5…";
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = ""; for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode(...buf.subarray(i, i + 32768));
  const r = await fetch("/api/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: btoa(bin), mime_type: mime }) });
  let d = await r.json();
  if (!r.ok) throw new Error(d.error || `translation failed (${r.status})`);
  if (d.status && d.status !== "completed" && jobId(d)) d = await poll("translation", jobId(d), $("signStatus"));
  $("signStatus").textContent = d.demo ? "Demo mode result." : "Translation ready.";
  $("transcript").textContent = d.text || "(no text returned)";
  $("segments").replaceChildren(...(d.segments || []).map((s) => {
    const li = document.createElement("li");
    li.textContent = `${Number(s.start || 0).toFixed(1)}s, ${s.text || ""}`;
    return li;
  }));
  if (d.text) log("Customer (ASL)", d.text);
}

let stream, recorder, chunks = [];
$("camBtn").onclick = async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    $("preview").srcObject = stream;
    $("recBtn").disabled = false;
    $("signStatus").textContent = "Camera on. Frame your upper body and hands, then record.";
  } catch { $("signStatus").textContent = "Camera blocked. Upload a clip instead."; }
};
$("recBtn").onclick = () => {
  if (recorder?.state === "recording") { recorder.stop(); $("recBtn").textContent = "Record"; return; }
  chunks = [];
  recorder = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported("video/webm") ? "video/webm" : "video/mp4" });
  recorder.ondataavailable = (e) => chunks.push(e.data);
  recorder.onstop = () => translate(new Blob(chunks, { type: recorder.mimeType }), recorder.mimeType.split(";")[0]).catch((e) => $("signStatus").textContent = e.message);
  recorder.start();
  $("recBtn").textContent = "Stop and translate";
  $("signStatus").textContent = "Recording… sign now, then stop.";
};
$("file").onchange = (e) => {
  const f = e.target.files[0];
  if (f) translate(f, f.type || "video/mp4").catch((err) => $("signStatus").textContent = err.message);
};

const quick = ["Please wait here, we will call your number on screen.", "Can you show me your appointment card?", "The doctor will see you in ten minutes.", "Please sign the form on the tablet.", "Thank you, you are all set."];
for (const q of quick) {
  const b = document.createElement("button");
  b.type = "button"; b.textContent = q;
  b.onclick = () => { $("reply").value = q; $("reply").focus(); };
  $("quick").append(b);
}
$("genBtn").onclick = async () => {
  const text = $("reply").value.trim();
  if (!text) { $("genStatus").textContent = "Type a reply first."; return; }
  $("genStatus").textContent = "Asking the signing avatar…";
  try {
    const r = await fetch("/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
    let d = await r.json();
    if (!r.ok) throw new Error(d.error || `generation failed (${r.status})`);
    if (d.status && d.status !== "completed" && jobId(d)) d = await poll("generation", jobId(d), $("genStatus"));
    const url = videoUrl(d);
    if (url) { $("avatar").src = url; $("avatar").play().catch(() => {}); }
    $("replyText").textContent = text;
    $("genStatus").textContent = d.demo ? d.note : url ? "Signed reply ready." : "Job completed, no video URL in response, see server logs.";
    log("Staff", text);
  } catch (e) { $("genStatus").textContent = e.message; }
};
$("clearBtn").onclick = () => {
  history.length = 0;
  for (const id of ["history", "segments"]) $(id).replaceChildren();
  for (const id of ["transcript", "replyText"]) $(id).textContent = "";
  $("avatar").removeAttribute("src");
};
fetch("/api/health").then((r) => r.json()).then((d) => {
  $("mode").textContent = d.live ? `Live, Sign-Speak API connected, model ${d.model}.` : "Demo mode, API key not configured on the server yet. The flow works, results are placeholders until the key is set.";
}).catch(() => $("mode").textContent = "Server check failed.");
