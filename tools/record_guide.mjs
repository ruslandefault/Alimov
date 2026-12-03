// Qo'llanma (yordam oynasi) videolarini saytning o'zidan yozib oladi.
//   node tools/record_guide.mjs            — hammasini
//   node tools/record_guide.mjs vaqt globus — faqat tanlanganlarini
// Kerak: Node 22+ va kompyuterda Google Chrome (yoki Edge). Hech narsa yuklab olinmaydi:
// Chrome "headless" rejimda DevTools protokoli orqali boshqariladi, kadrlar shu Chrome'ning o'zida
// WebM (VP9) videoga yig'iladi. Natija: media/guide/<nom>.webm va <nom>.jpg (muqova).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "media", "guide");
const PORT = 8799, CDP_PORT = 9333;
const OUT_W = 800, OUT_H = 500; // 16:10
// Asosiy oyna: xarita + vaqt chizig'i aynan 16:10 bo'lishi uchun (1516 - 330 = 1186; 800 - 59 = 741)
const VIEW = { width: 1516, height: 800 };

const CHROME = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!CHROME) throw new Error("Chrome topilmadi: CHROME=... bilan yo'lini ko'rsating");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Kichik statik server (+ kadrlar va natijani saqlash) ----------
let frames = [];
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webm": "video/webm" };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname.startsWith("/__frame/")) {
    res.writeHead(200, { "content-type": "image/jpeg" });
    return res.end(frames[+u.pathname.slice(9)].buf);
  }
  if (u.pathname === "/__blank") { res.writeHead(200, { "content-type": "text/html" }); return res.end(`<body style='margin:0;background:#000'><script>${MUX_JS}</script>`); }
  if (u.pathname === "/__save" && req.method === "POST") {
    const name = path.basename(u.searchParams.get("f"));
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => { fs.writeFileSync(path.join(OUT, name), Buffer.concat(chunks)); res.end("ok"); });
    return;
  }
  const file = path.join(ROOT, decodeURIComponent(u.pathname === "/" ? "/index.html" : u.pathname));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  fs.createReadStream(file).pipe(res);
});

// ---------- DevTools protokoli ----------
class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0; this.wait = new Map(); this.handlers = {};
    this.ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && this.wait.has(d.id)) {
        const { res, rej } = this.wait.get(d.id); this.wait.delete(d.id);
        d.error ? rej(new Error(d.error.message)) : res(d.result);
      } else if (d.method && this.handlers[d.method]) this.handlers[d.method](d.params);
    };
    this.ready = new Promise((r) => (this.ws.onopen = r));
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.wait.set(id, { res, rej }));
  }
  on(ev, fn) { this.handlers[ev] = fn; }
}


// Oddiy WebM (Matroska) yig'uvchi: davomiylik va Cues bilan — fayl to'g'ri aylanadi va suriladi
const MUX_JS = `
function muxWebM(chunks, W, H, durMs) {
  const cat = (a) => { const n = a.reduce((s, x) => s + x.length, 0), o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  const size = (n) => { const b = new Uint8Array(8); b[0] = 1; for (let i = 7; i > 0; i--) { b[i] = n % 256; n = Math.floor(n / 256); } return b; };
  const uint = (n, len = 0) => { const a = []; do { a.unshift(n % 256); n = Math.floor(n / 256); } while (n > 0); while (a.length < len) a.unshift(0); return new Uint8Array(a); };
  const f64 = (x) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, x); return b; };
  const str = (s) => new TextEncoder().encode(s);
  const el = (id, ...parts) => { const body = cat(parts); return cat([new Uint8Array(id), size(body.length), body]); };
  const ID = { Info: [0x15, 0x49, 0xa9, 0x66], Tracks: [0x16, 0x54, 0xae, 0x6b], Cues: [0x1c, 0x53, 0xbb, 0x6b] };
  const ebml = el([0x1a, 0x45, 0xdf, 0xa3], el([0x42, 0x86], uint(1)), el([0x42, 0xf7], uint(1)), el([0x42, 0xf2], uint(4)),
    el([0x42, 0xf3], uint(8)), el([0x42, 0x82], str("webm")), el([0x42, 0x87], uint(4)), el([0x42, 0x85], uint(2)));
  const info = el(ID.Info, el([0x2a, 0xd7, 0xb1], uint(1000000)), el([0x44, 0x89], f64(durMs)),
    el([0x4d, 0x80], str("tarix-xaritasi")), el([0x57, 0x41], str("tarix-xaritasi")));
  const tracks = el(ID.Tracks, el([0xae], el([0xd7], uint(1)), el([0x73, 0xc5], uint(1)), el([0x83], uint(1)),
    el([0x86], str("V_VP9")), el([0xe0], el([0xb0], uint(W)), el([0xba], uint(H)))));
  // Klasterlar: har bir kalit kadrdan yangisi boshlanadi
  const clusters = []; let cur = null;
  for (const c of chunks) {
    if (c.key || !cur) { cur = { t: Math.round(c.t), blocks: [] }; clusters.push(cur); }
    const rel = Math.round(c.t) - cur.t, hdr = new Uint8Array(4);
    hdr[0] = 0x81; new DataView(hdr.buffer).setInt16(1, rel); hdr[3] = c.key ? 0x80 : 0;
    cur.blocks.push(el([0xa3], hdr, c.d));
  }
  const clBytes = clusters.map((k) => el([0x1f, 0x43, 0xb6, 0x75], el([0xe7], uint(k.t)), ...k.blocks));
  const seekHead = (pos) => el([0x11, 0x4d, 0x9b, 0x74], ...[["Info", pos.info], ["Tracks", pos.tracks], ["Cues", pos.cues]]
    .map(([k, p]) => el([0x4d, 0xbb], el([0x53, 0xab], new Uint8Array(ID[k])), el([0x53, 0xac], uint(p, 8)))));
  const shLen = seekHead({ info: 0, tracks: 0, cues: 0 }).length;
  let off = shLen + info.length + tracks.length;
  const cuePts = clusters.map((k, i) => { const p = off; off += clBytes[i].length; return { t: k.t, p }; });
  const cues = el(ID.Cues, ...cuePts.map((q) => el([0xbb], el([0xb3], uint(q.t)), el([0xb7], el([0xf7], uint(1)), el([0xf1], uint(q.p))))));
  const head = seekHead({ info: shLen, tracks: shLen + info.length, cues: off });
  const body = cat([head, info, tracks, ...clBytes, cues]);
  return new Blob([ebml, el([0x18, 0x53, 0x80, 0x67], body)], { type: "video/webm" });
}`;

let cdp;
async function js(expr) {
  const r = await cdp.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error("JS: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
async function rect(sel) {
  const r = await js(`(() => { const b = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return b && { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  if (!r) throw new Error("topilmadi: " + sel);
  return r;
}

// ---------- Sichqoncha (ko'rinadigan kursor bilan) ----------
let mx = VIEW.width / 2, my = VIEW.height / 2, held = false;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
async function moveTo(x, y, ms = 700) {
  // Vaqtga qarab: sahifa sekin javob bersa ham harakat belgilangan vaqtda tugaydi
  const x0 = mx, y0 = my, t0 = Date.now();
  for (let done = false; !done;) {
    const k = Math.min(1, (Date.now() - t0) / ms);
    done = k >= 1;
    const t = ease(k);
    mx = x0 + (x - x0) * t; my = y0 + (y - y0) * t;
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: mx, y: my, button: held ? "left" : "none", buttons: held ? 1 : 0 });
    await sleep(16);
  }
}
async function down() { held = true; await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: mx, y: my, button: "left", buttons: 1, clickCount: 1 }); }
async function up() { held = false; await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: mx, y: my, button: "left", buttons: 0, clickCount: 1 }); }
async function click(x, y, ms) { await moveTo(x, y, ms); await sleep(150); await down(); await sleep(70); await up(); }
async function clickEl(sel, ms) { const p = await rect(sel); await click(p.x, p.y, ms); }
async function wheel(dy, times = 1) {
  for (let i = 0; i < times; i++) { await cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: mx, y: my, deltaX: 0, deltaY: dy }); await sleep(120); }
}
async function typeText(s) { for (const ch of s) { await cdp.send("Input.insertText", { text: ch }); await sleep(140); } }

// Sahifaga soxta kursor: headless Chrome'da tizim kursori kadrga tushmaydi
const CURSOR_JS = `
try { localStorage.setItem("tarixXaritasi.guideSeen", "1"); localStorage.setItem("tarixXaritasi.hintSeen2", "1"); } catch (e) {}
addEventListener("DOMContentLoaded", () => {
  const st = document.createElement("style");
  st.textContent = "#__cur{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:26px;height:26px;margin:-2px 0 0 -3px;filter:drop-shadow(0 2px 3px #0008)}" +
    ".__rip{position:fixed;z-index:2147483646;pointer-events:none;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:3px solid #ffb36b;animation:__rip .55s ease-out forwards}" +
    "@keyframes __rip{from{transform:scale(.2);opacity:1}to{transform:scale(1.25);opacity:0}}";
  document.head.appendChild(st);
  const c = document.createElement("div");
  c.id = "__cur";
  c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2.5l15 9.2-6.6 1.4 3.9 7.3-2.8 1.5-3.9-7.4L4.6 19z" fill="#fff" stroke="#1b130c" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  document.body.appendChild(c);
  const pos = (e) => (c.style.transform = "translate(" + e.clientX + "px," + e.clientY + "px)");
  addEventListener("mousemove", pos, true);
  addEventListener("pointermove", pos, true);
  addEventListener("pointerdown", (e) => {
    const r = document.createElement("div"); r.className = "__rip";
    r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px";
    document.body.appendChild(r); setTimeout(() => r.remove(), 600);
  }, true);
});`;

async function open(hash, view = VIEW) {
  await cdp.send("Emulation.setDeviceMetricsOverride", { ...view, deviceScaleFactor: 1, mobile: false });
  await cdp.send("Page.navigate", { url: `http://localhost:${PORT}/?rec=${Date.now()}#${hash}` });
  for (let i = 0; i < 100; i++) {
    await sleep(200);
    if (await js("typeof regions !== 'undefined' && regions.length > 0 && typeof openInfo === 'function'").catch(() => false)) break;
  }
  mx = view.width * 0.62; my = view.height * 0.45;
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: mx, y: my, button: "none", buttons: 0 });
  await sleep(1800); // xarita plitkalari yuklansin
}

// ---------- Yozish va videoga yig'ish ----------
async function record(name, crop, scene) {
  frames = [];
  let firstAt = 0;
  cdp.on("Page.screencastFrame", (p) => {
    if (!frames.length) firstAt = Date.now();
    frames.push({ buf: Buffer.from(p.data, "base64"), ts: p.metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 85, everyNthFrame: 1 });
  await sleep(400);
  await scene();
  await sleep(300);
  // Oxirida hech narsa o'zgarmasa kadr kelmaydi — davomiylikni soat bo'yicha olamiz
  const dur = (Date.now() - firstAt) / 1000;
  await cdp.send("Page.stopScreencast");
  cdp.on("Page.screencastFrame", () => {});
  // Vaqt belgilari qat'iy o'suvchi bo'lsin (kodlovchi talabi)
  frames.sort((a, b) => a.ts - b.ts);
  frames = frames.filter((f, i) => i === 0 || f.ts - frames[i - 1].ts > 0.002);
  const ts = frames.map((f) => f.ts);
  if (process.env.DEBUG) { const h = {}; ts.forEach((t) => { const s = Math.floor(t - ts[0]); h[s] = (h[s] || 0) + 1; }); console.log("  kadr/s:", JSON.stringify(h)); }
  console.log(`  ${name}: ${frames.length} kadr, ${dur.toFixed(1)} s — videoga yig'ilmoqda…`);

  await cdp.send("Emulation.setDeviceMetricsOverride", { width: OUT_W, height: OUT_H, deviceScaleFactor: 1, mobile: false });
  await cdp.send("Page.navigate", { url: `http://localhost:${PORT}/__blank` });
  await sleep(600);
  const size = await js(`(async () => {
    const dur = ${dur}, ts = ${JSON.stringify(ts)}, crop = ${JSON.stringify(crop)}, W = ${OUT_W}, H = ${OUT_H}, name = ${JSON.stringify(name)};
    const blobs = await Promise.all(ts.map((_, i) => fetch("/__frame/" + i).then((r) => r.blob())));
    const c = document.createElement("canvas"); c.width = W; c.height = H; document.body.appendChild(c);
    const g = c.getContext("2d"); g.imageSmoothingQuality = "high";
    const draw = async (i) => {
      const bmp = await createImageBitmap(blobs[i]);
      g.drawImage(bmp, crop.x, crop.y, crop.w, crop.h, 0, 0, W, H); bmp.close();
    };
    await draw(0);
    const poster = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
    await fetch("/__save?f=" + name + ".jpg", { method: "POST", body: poster });
    // WebCodecs: har kadr asl vaqt belgisi bilan kodlanadi (real vaqtda o'ynatish shart emas)
    const chunks = [];
    const enc = new VideoEncoder({ output: (ch) => { const d = new Uint8Array(ch.byteLength); ch.copyTo(d); chunks.push({ t: ch.timestamp / 1000, key: ch.type === "key", d }); }, error: (e) => { throw e; } });
    enc.configure({ codec: "vp09.00.31.08", width: W, height: H, bitrate: 1100000, framerate: 30, latencyMode: "quality" });
    // Oxirgi kadrni videoning oxirida takrorlaymiz — sahna to'liq uzunlikda qoladi
    const times = ts.map((t) => t - ts[0]).concat([Math.max(dur - 0.04, ts.at(-1) - ts[0] + 0.04)]);
    let lastKey = -99;
    for (let i = 0; i < times.length; i++) {
      await draw(Math.min(i, ts.length - 1));
      const t = times[i];
      const vf = new VideoFrame(c, { timestamp: Math.round(t * 1e6), duration: Math.max(1000, Math.round(((times[i + 1] ?? t + 0.04) - t) * 1e6)) });
      const key = t - lastKey >= 2;
      if (key) lastKey = t;
      enc.encode(vf, { keyFrame: key });
      vf.close();
      while (enc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 5));
    }
    await enc.flush();
    const blob = muxWebM(chunks, W, H, dur * 1000);
    await fetch("/__save?f=" + name + ".webm", { method: "POST", body: blob });
    return blob.size;
  })()`);
  console.log(`  ${name}.webm — ${(size / 1024).toFixed(0)} KB`);
}

// Asosiy oyna (xarita + vaqt chizig'i) qirqimi
const MAIN = { x: 330, y: 59, w: 1186, h: 741 };

const SCENES = {
  // 1. Vaqt chizig'ini surish — chegaralar o'zgaradi
  async vaqt() {
    await open("t=regions&y=1220");
    await js(`map.setView([42, 40], 3, { animate: false }); Promise.all(BORDER_YEARS.filter((y) => y >= 1200 && y <= 1920).map(fetchBorders)).then(() => 0)`);
    await sleep(1500);
    await record("vaqt", MAIN, async () => {
      await sleep(500);
      const k = await rect("#cursor .knob");
      await moveTo(k.x, k.y, 900); await sleep(250);
      await down();
      const target = await js(`(() => { const r = $("ruler").getBoundingClientRect(); return r.left + xOf(1914) * r.width; })()`);
      await moveTo(target, k.y, 6200);
      await up();
      await sleep(1600);
      await clickEl("#next", 700); await sleep(600);
      await clickEl("#next", 200); await sleep(1400);
    });
  },
  // 2. Bo'limlar
  async bolimlar() {
    await open("t=alimov&y=1480");
    await js(`map.setView([38, 30], 3, { animate: false }); 0`);
    await sleep(1500);
    await record("bolimlar", MAIN, async () => {
      await sleep(600);
      for (const k of ["regions", "rulers", "people", "battles", "alimov"]) {
        await clickEl(`.tp-tab.${k}`, 650);
        await sleep(1500);
      }
    });
  },
  // 3. Bosish — o'ng oynada Vikipediya
  async vikipediya() {
    await open("t=regions&y=1400");
    await js(`map.setView([40, 66], 4, { animate: false }); 0`);
    await sleep(2000);
    await record("vikipediya", MAIN, async () => {
      await sleep(500);
      const p = await js(`(() => { const pt = map.latLngToContainerPoint([39.3, 64.5]), r = $("map").getBoundingClientRect(); return { x: r.left + pt.x, y: r.top + pt.y }; })()`);
      await click(p.x, p.y, 1000);
      if (process.env.DEBUG) console.log("  bosildi:", p, await js(`[$("info").hidden, document.elementFromPoint(${p.x}, ${p.y})?.outerHTML.slice(0, 90)]`));
      await sleep(3200);
      const b = await rect("#info");
      await moveTo(b.x, b.y + 40, 800);
      await sleep(400);
      await wheel(120, 4); await sleep(1200);
      await wheel(120, 4); await sleep(1800);
    });
  },
  // 4. Globus
  async globus() {
    await open("t=alimov");
    await js(`map.setView([35, 45], 3, { animate: false }); ensureGlobe().then(() => 0)`);
    await sleep(1200);
    await record("globus", MAIN, async () => {
      await sleep(400);
      await clickEl('.viewSwitch button[data-view="globe"]', 800);
      await sleep(2600);
      await moveTo(MAIN.x + MAIN.w * 0.62, MAIN.y + MAIN.h * 0.42, 600);
      await down(); await moveTo(MAIN.x + MAIN.w * 0.4, MAIN.y + MAIN.h * 0.47, 1600); await up();
      await sleep(900);
      await wheel(-100, 4); await sleep(1500);
      // Ko'rinib turgan, markazga yaqin video nuqtasini bosamiz
      const p = await js(`(() => {
        const cx = ${MAIN.x + MAIN.w / 2}, cy = ${MAIN.y + MAIN.h / 2};
        const all = [...document.querySelectorAll(".gdot")].filter((e) => getComputedStyle(e).visibility !== "hidden")
          .map((e) => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width }; })
          .filter((p) => p.w >= 14 && p.x > ${MAIN.x + 80} && p.x < ${MAIN.x + MAIN.w - 420} && p.y > ${MAIN.y + 150} && p.y < ${MAIN.y + 560});
        all.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
        return all[0];
      })()`);
      if (p) { await click(p.x, p.y, 900); await sleep(3000); }
    });
  },
  // 5. Videolar: qidiruv va sayohat (chap panel ham ko'rinsin — butun oyna 1280x800)
  async videolar() {
    const view = { width: 1280, height: 800 };
    await open("t=alimov", view);
    await record("videolar", { x: 0, y: 0, w: 1280, h: 800 }, async () => {
      await sleep(500);
      await clickEl("#q", 900); await sleep(300);
      await typeText("Temur");
      await sleep(900);
      await clickEl("#list li", 800);
      await sleep(3200);
      await clickEl("#play", 900);
      await sleep(4500);
    });
  },
};

// ---------- Ishga tushirish ----------
fs.mkdirSync(OUT, { recursive: true });
await new Promise((r) => server.listen(PORT, r));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "guide-rec-"));
const chrome = spawn(CHROME, [
  "--headless=new", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`,
  `--window-size=${VIEW.width},${VIEW.height}`, "--hide-scrollbars", "--mute-audio",
  "--use-angle=d3d11", "--enable-gpu", "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--no-first-run", "--no-default-browser-check",
  "about:blank",
], { stdio: "ignore" });
try {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    target = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === "page")).catch(() => null);
  }
  cdp = new CDP(target.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: CURSOR_JS });
  const want = process.argv.slice(2);
  for (const [name, fn] of Object.entries(SCENES)) {
    if (want.length && !want.includes(name)) continue;
    console.log("▶ " + name);
    await fn();
  }
} catch (e) {
  console.error("XATO:", e.message);
  process.exitCode = 1;
} finally {
  chrome.kill();
  server.close();
  await sleep(500);
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch (e) { /* Chrome hali qulflagan bo'lsa — vaqtinchalik papka keyin o'chadi */ }
}
