"use strict";
// =====================================================================
//  Tarix xaritasi — @Alimoff videolari (muxlislar loyihasi)
//  Bo'limlar: Alimov (videolar), Hududlar, Hukmdorlar, Shaxslar, Janglar.
//  Ma'lumotlar: videos.js (qo'lda), data/*.js (Wikidata, tools/fetch_wikidata.py),
//  chegaralar — historical-basemaps (A. Ourednik, GPL-3.0), jsDelivr orqali yuklanadi.
// =====================================================================

// ---------- Sozlamalar ----------
const RUKN = {
  R: { name: "TARIX RAKURSI", color: "#e0a84a" },
  K: { name: "U kim edi?",    color: "#5bc0be" },
  B: { name: "Boshqa",        color: "#d9826f" },
};
const SORTS = { yangi: "Yangi", mashhur: "Mashhur", xron: "Xronologik" };
const MIN_Y = -500, MAX_Y = 2026;
// Vaqt shkalasi notekis: yaqin tarix kengroq ko'rinadi. [yil, chiziqdagi ulush 0..1]
const BP = [[MIN_Y, 0], [0, 0.1], [1000, 0.25], [1500, 0.39], [1800, 0.56], [1900, 0.71], [MAX_Y, 1]];
// Alimov va Janglar bo'limida tanlangan yil atrofidagi oyna (chiziq ulushi, har tomonga)
const WIN = 0.022;
const DEFAULT_YEAR = 1300;
// historical-basemaps'dagi mavjud yillar (manfiy — miloddan avvalgi)
const BORDER_YEARS = [-500, -400, -323, -300, -200, -100, -1, 100, 200, 300, 400, 500, 600, 700, 800, 900,
  1000, 1100, 1200, 1279, 1300, 1400, 1492, 1500, 1530, 1600, 1650, 1700, 1715, 1783, 1800, 1815, 1880,
  1900, 1914, 1920, 1930, 1938, 1945, 1960, 1994, 2000, 2010];
const BORDER_REV = "2bc211ee968eef5706857a171e68c199ae47c80f"; // ma'lumot o'zgarib ketmasligi uchun aniq versiya
const borderUrl = (y) =>
  `https://cdn.jsdelivr.net/gh/aourednik/historical-basemaps@${BORDER_REV}/geojson/world_${y < 0 ? "bc" + -y : y}.geojson`;
// Hududlar uchun TimeMap'dagidek bosiq ranglar; bir davlat har yili bir xil rangda bo'ladi
const PALETTE = ["#8a6377", "#5f7088", "#6f8458", "#94704c", "#71609a", "#4f7a77", "#975e58", "#80804f",
  "#5c7098", "#8d7650", "#745a7b", "#557a5f", "#9a6a3f", "#62666f"];

const ICONS = {
  alimov: '<svg viewBox="0 0 24 24"><rect x="1.5" y="4" width="21" height="16" rx="4.5" fill="#e8742a"/><path d="M10 8.3v7.4l6.2-3.7z" fill="#fff"/></svg>',
  regions: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 2.8 4.5 5.6v5.6c0 4.6 3.1 8.4 7.5 10 4.4-1.6 7.5-5.4 7.5-10V5.6z" fill="currentColor" fill-opacity=".25"/><path d="M12 2.8v18.4"/></svg>',
  rulers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3.5 8.5 8 12l4-6.5 4 6.5 4.5-3.5-1.8 9.5H5.3z" fill="currentColor" fill-opacity=".25"/><path d="M5.5 21h13"/></svg>',
  people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.4" fill="currentColor" fill-opacity=".25"/><path d="M2.8 20c.6-3.9 3.1-6 6.2-6s5.6 2.1 6.2 6"/><circle cx="17" cy="9" r="2.6"/><path d="M16.3 14.2c2.6 0 4.4 1.8 4.9 4.8"/></svg>',
  battles: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 4l11.5 11.5M20 4 8.5 15.5M13.5 17.5l4-4M6.5 13.5l4 4M17 17l3 3M7 17l-3 3"/></svg>',
};
const TABS = {
  alimov:  { label: "Alimov",     color: "#e8742a", q: "Qidirish: shaxs, davlat, voqea…" },
  regions: { label: "Hududlar",   color: "#d8b98a", q: "Davlat yoki hudud nomi…" },
  rulers:  { label: "Hukmdorlar", color: "#e3b84f", q: "Hukmdor yoki davlat…" },
  people:  { label: "Shaxslar",   color: "#6fc3b8", q: "Ism yoki kasb…" },
  battles: { label: "Janglar",    color: "#e0685a", q: "Jang nomi…" },
};
// Wikidata fayllari hali yaratilmagan bo'lsa ham sayt ishlayveradi
const DATA = {
  rulers: typeof RULERS !== "undefined" ? RULERS : [],
  people: typeof PEOPLE !== "undefined" ? PEOPLE : [],
  battles: typeof BATTLES !== "undefined" ? BATTLES : [],
};
DATA.rulers.forEach((x) => (x.k = `${x.q}_${x.y[0]}`));
DATA.people.forEach((x) => (x.k = x.q));
DATA.battles.forEach((x) => (x.k = x.q));
const LIST_MAX = 250; // ro'yxat va xaritada bir vaqtda ko'rsatiladigan eng ko'p nuqta (Alimovdan tashqari)

const state = { tab: "alimov", year: null, q: "", rukn: null, sort: "yangi", sel: null, borders: true };

// ---------- Yordamchilar ----------
const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const yearText = (y) => (y < 0 ? `mil. avv. ${-y}` : String(y));
const shortYear = (y) => (y < 0 ? `${-y} m.a.` : String(y));
const rangeText = ([a, b]) => (a === b ? yearText(a) : `${yearText(a)} – ${yearText(b)}`);
const viewsText = (v) => (v >= 1000 ? `${+(v / 1000).toFixed(1)}M` : `${v}K`) + " ko‘rish";
const yearsOf = (v) => (v.a ? "≈ " : "") + rangeText(v.y);
const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
const watch = (id) => `https://www.youtube.com/watch?v=${id}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const hit = (text) => !state.q || text.toLowerCase().includes(state.q.toLowerCase());
function hashColor(s) {
  let h = 0;
  for (const ch of s || "") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

function xOf(y) {
  for (let i = 1; i < BP.length; i++) {
    const [y0, p0] = BP[i - 1], [y1, p1] = BP[i];
    if (y <= y1) return p0 + ((Math.max(y, y0) - y0) / (y1 - y0)) * (p1 - p0);
  }
  return 1;
}
function yOf(p) {
  for (let i = 1; i < BP.length; i++) {
    const [y0, p0] = BP[i - 1], [y1, p1] = BP[i];
    if (p <= p1) {
      const y = Math.round(y0 + ((p - p0) / (p1 - p0)) * (y1 - y0));
      return y === 0 ? 1 : y; // 0-yil yo'q
    }
  }
  return MAX_Y;
}
const isFull = () => state.year == null;
// Alimov/Janglar uchun oyna: [boshi, oxiri]
function winYears() {
  if (isFull()) return [MIN_Y, MAX_Y];
  const x = xOf(state.year);
  return [yOf(Math.max(0, x - WIN)), yOf(Math.min(1, x + WIN))];
}
const usesWindow = () => state.tab === "alimov" || state.tab === "battles";

// ---------- Nuqtalarni surish: bir joydagi belgilar ustma-ust tushmasin ----------
function spread(items, getLL, minDist = 0.55) {
  const placed = [], out = new Map();
  items.forEach((it) => {
    const ll = getLL(it);
    let [la, ln] = ll, k = 0;
    while (placed.some(([a, b]) => Math.hypot(a - la, (b - ln) * Math.cos((la * Math.PI) / 180)) < minDist)) {
      k++;
      const ang = k * 2.39996, r = 0.6 * Math.sqrt(k) * (minDist / 0.55);
      la = ll[0] + r * Math.sin(ang);
      ln = ll[1] + (r * Math.cos(ang)) / Math.cos((ll[0] * Math.PI) / 180);
    }
    placed.push([la, ln]);
    out.set(it, [la, ln]);
  });
  return out;
}
const vpos = spread(VIDEOS, (v) => v.ll);
VIDEOS.forEach((v) => (v.pos = vpos.get(v)));

// ---------- Xarita ----------
// Dunyo gorizontal aylanadi: chapga/o'ngga surganda davom etadi (worldCopyJump markazni -180..180 da ushlaydi),
// chegaralar va belgilar yondagi nusxalarda ham chiziladi (WRAPS).
const map = L.map("map", { zoomControl: false, minZoom: 2, maxZoom: 9, worldCopyJump: true,
  maxBounds: [[-75, -540], [85, 540]], maxBoundsViscosity: 1 }).setView([38, 40], 3);
const WRAPS = [-360, 0, 360];
// Eng uzoqlashganda ham dunyo ekran kengligini to'ldirsin (keng ekranda bo'sh joy yoki takror qolmasin)
function fitMinZoom() {
  const z = Math.max(2, Math.ceil(Math.log2(map.getSize().x / 256)));
  map.setMinZoom(z);
  if (map.getZoom() < z) map.setZoom(z, { animate: false });
}
map.on("resize", fitMinZoom);
// Nuqtani xarita markaziga eng yaqin dunyo nusxasiga suradi
function nearLng(lng) { const c = map.getCenter().lng; return lng + 360 * Math.round((c - lng) / 360); }
const near = (ll) => { const a = L.latLng(ll); return L.latLng(a.lat, nearLng(a.lng)); };
L.control.zoom({ position: "bottomright" }).addTo(map);
map.createPane("borders").style.zIndex = 350;
const labelsPane = map.createPane("labels");
labelsPane.style.zIndex = 450;
labelsPane.style.pointerEvents = "none";
L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}", {
  className: "base-tiles", maxNativeZoom: 8, maxZoom: 9,
  attribution: 'Relyef &copy; Esri · Chegaralar: <a href="https://github.com/aourednik/historical-basemaps" target="_blank" rel="noopener">historical-basemaps</a> (GPL-3.0) · <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a>',
}).addTo(map);

// Yil ko'rsatkichi xarita va globus uchun umumiy (Leaflet'dan tashqarida)
const yearBox = L.DomUtil.create("div", "yearbox", $("mapWrap"));
yearBox.innerHTML = '<div class="y" id="bigYear"></div><div class="s" id="bigSub"></div>';
// Globus rejimi yoqilganmi (globe.js keyinroq yuklanadi)
const isGlobe = () => typeof globeOn !== "undefined" && globeOn;
const globeCall = (fn, ...a) => { if (typeof window[fn] === "function") window[fn](...a); };
const loadingEl = L.DomUtil.create("div", "loading", $("mapWrap"));

// ---------- Bo'limlar paneli ----------
function renderTabs() {
  const el = $("tabs");
  el.innerHTML = "";
  Object.entries(TABS).forEach(([k, t]) => {
    const b = document.createElement("button");
    b.className = `tp-tab ${k}` + (state.tab === k ? " on" : "");
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", state.tab === k);
    b.innerHTML = ICONS[k] + `<span>${t.label}</span>`;
    b.onclick = () => setTab(k);
    el.appendChild(b);
  });
}
function setTab(k) {
  if (state.tab === k) return;
  interrupt();
  map.closePopup();
  globeCall("closeInfo"); // info.js keyinroq yuklanadi — ishga tushishda hali bo'lmasligi mumkin
  state.tab = k;
  track("bolim/" + k, "Bo‘lim: " + TABS[k].label);
  state.sel = null;
  state.q = "";
  $("q").value = "";
  $("q").placeholder = TABS[k].q;
  // Alimovdan boshqa bo'limlarga aniq yil kerak
  if (k !== "alimov" && isFull()) state.year = lastYear;
  $("alimovControls").hidden = k !== "alimov";
  $("reset").hidden = k !== "alimov";
  $("track").hidden = k !== "alimov";
  lastKey = null;
  renderTabs();
  drawCursor();
  updateBorders(true);
  render();
}
$("tpToggle").onclick = () => { $("tabsPanel").hidden = true; $("tpOpen").hidden = false; };
$("tpOpen").onclick = () => { $("tabsPanel").hidden = false; $("tpOpen").hidden = true; };

// ---------- Chegaralar (Hududlar) ----------
const borderCache = new Map();
let currentGJ = null; // joriy chegaralar GeoJSON (globus ham shundan chizadi)
let borderLayer = null, borderYear = null, borderReq = 0, borderTimer = null;
let regions = []; // { name, sub, color, area, center, bbox, layers: [] }
const labelLayer = L.layerGroup().addTo(map);
function snapYear(y) {
  let s = BORDER_YEARS[0];
  for (const b of BORDER_YEARS) if (b <= y) s = b;
  return s;
}
function fetchBorders(y) {
  if (!borderCache.has(y)) {
    const p = fetch(borderUrl(y))
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch((e) => { borderCache.delete(y); throw e; });
    borderCache.set(y, p);
  }
  return borderCache.get(y);
}
// Halqa (ring) maydoni va markazi — taxminiy, gradusda (kenglik bo'yicha tuzatilgan)
function ringInfo(ring) {
  let a = 0, cx = 0, cy = 0, minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[j], [x2, y2] = ring[i];
    const f = x1 * y2 - x2 * y1;
    a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f;
    minX = Math.min(minX, x2); maxX = Math.max(maxX, x2); minY = Math.min(minY, y2); maxY = Math.max(maxY, y2);
  }
  a /= 2;
  const c = a ? [cy / (6 * a), cx / (6 * a)] : [(minY + maxY) / 2, (minX + maxX) / 2];
  const area = Math.abs(a) * Math.cos((c[0] * Math.PI) / 180);
  return { area, center: c, bbox: [[minY, minX], [maxY, maxX]] };
}
function largestRing(geom) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
  let best = null, total = 0;
  polys.forEach((p) => {
    const info = ringInfo(p[0]);
    total += info.area;
    if (!best || info.area > best.area) best = info;
  });
  return best && { ...best, total };
}
function clearBorders() {
  if (borderLayer) map.removeLayer(borderLayer);
  borderLayer = null;
  currentGJ = null;
  regions = [];
  labelLayer.clearLayers();
  globeCall("globeSync");
}
function drawBorders(gj, year) {
  clearBorders();
  const byName = new Map();
  const baseStyle = (f) => ({
    color: "#24190f", weight: 0.9, opacity: 0.9,
    fillColor: hashColor(f.properties.SUBJECTO || f.properties.NAME), fillOpacity: 0.5,
  });
  borderLayer = L.layerGroup();
  // Bir xil chegaralar uch nusxada: chapdagi, asosiy va o'ngdagi dunyo
  WRAPS.forEach((off) => L.geoJSON(gj, {
    pane: "borders",
    filter: (f) => !!(f.properties && f.properties.NAME && f.geometry),
    coordsToLatLng: (c) => L.latLng(c[1], c[0] + off),
    style: baseStyle,
    onEachFeature: (f, layer) => {
      const p = f.properties, info = largestRing(f.geometry);
      if (!info) return;
      let r = byName.get(p.NAME);
      if (!r) {
        r = { name: p.NAME, sub: p.SUBJECTO && p.SUBJECTO !== p.NAME ? p.SUBJECTO : null, prec: p.BORDERPRECISION,
          color: hashColor(p.SUBJECTO || p.NAME), area: 0, best: info, layers: [], main: [] };
        byName.set(p.NAME, r);
      }
      if (off === 0) {
        f.__r = r;
        r.area += info.total;
        if (info.area > r.best.area) r.best = info;
        r.main.push(layer);
      }
      r.layers.push(layer);
      layer.on("mouseover", () => r.layers.forEach((l) => l.setStyle({ weight: 2.2, color: "#f6dcae", fillOpacity: 0.62 })));
      layer.on("mouseout", () => r.layers.forEach((l) => l.setStyle(baseStyle(f))));
      layer.on("click", (e) => {
        openInfo("region", r);
        if (state.tab === "regions") selectListItem(r.name);
      });
    },
  }).addTo(borderLayer));
  borderLayer.addTo(map);
  regions = [...byName.values()].sort((a, b) => b.area - a.area);
  borderYear = year;
  currentGJ = gj;
  drawLabels();
  globeCall("globeSync");
}
// Nomlarni faqat sig'adigan joyga va bir-birini yopmasdan qo'yamiz
function drawLabels() {
  labelLayer.clearLayers();
  if (!regions.length) return;
  const placed = [], size = map.getSize();
  for (const r of regions) for (const off of WRAPS) {
    const sh = ([la, ln]) => [la, ln + off];
    const a = map.latLngToContainerPoint(sh(r.best.bbox[0])), b = map.latLngToContainerPoint(sh(r.best.bbox[1]));
    const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    const big = w > 260;
    const tw = r.name.length * (big ? 8 : 6.6) + 6, th = r.sub ? 28 : 16;
    if (w < tw * 0.85 || h < th) continue;
    const c = map.latLngToContainerPoint(sh(r.best.center));
    if (c.x < -50 || c.y < -50 || c.x > size.x + 50 || c.y > size.y + 50) continue;
    const box = [c.x - tw / 2, c.y - th / 2, c.x + tw / 2, c.y + th / 2];
    if (placed.some((p) => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1])) continue;
    placed.push(box);
    const html = esc(r.name) + (r.sub && w > tw * 1.2 ? `<small>${esc(r.sub)} tarkibida</small>` : "");
    L.marker(sh(r.best.center), {
      pane: "labels", interactive: false, keyboard: false,
      icon: L.divIcon({ className: "rlabel" + (big ? " big" : ""), html, iconSize: [tw, th] }),
    }).addTo(labelLayer);
    if (placed.length > 160) return;
  }
}
map.on("zoomend moveend", () => { if (regions.length) drawLabels(); });
const PREC = { 1: "taxminiy", 2: "o‘rtacha", 3: "aniq" };
// Yil o'zgarsa chegaralarni yangilaymiz (surilayotganda — biroz kutib)
function updateBorders(now = false) {
  clearTimeout(borderTimer);
  if (!now) { borderTimer = setTimeout(() => updateBorders(true), 140); return; }
  const want = isFull() || !state.borders ? null : snapYear(state.year);
  if (want === borderYear && (want == null || borderLayer)) return;
  const req = ++borderReq;
  if (want == null) {
    clearBorders(); borderYear = null; loadingEl.classList.remove("show");
    if (state.tab === "regions") { lastKey = null; render(); }
    return;
  }
  loadingEl.textContent = `${yearText(want)}-yil chegaralari yuklanmoqda…`;
  loadingEl.classList.add("show");
  fetchBorders(want).then((gj) => {
    if (req !== borderReq) return;
    loadingEl.classList.remove("show");
    drawBorders(gj, want);
    if (state.tab === "regions") { lastKey = null; render(); }
    else updateInfo();
  }).catch(() => {
    if (req !== borderReq) return;
    loadingEl.textContent = "Chegaralarni yuklab bo‘lmadi (internetni tekshiring)";
  });
}
$("showBorders").addEventListener("change", (e) => { state.borders = e.target.checked; updateBorders(true); });

// ---------- Sayohat kartasi (popup) ----------
function videoHtml(v, opts = {}) {
  const c = RUKN[v.r].color;
  const mid = Math.round((v.y[0] + v.y[1]) / 2);
  return `
    <div class="pop">
      ${opts.flag ? `<div class="flag">${esc(opts.flag)}</div>` : ""}
      <a href="${watch(v.id)}" target="_blank" rel="noopener"><img src="${thumb(v.id)}" alt=""></a>
      <div class="r" style="color:${c}">${RUKN[v.r].name}</div>
      <div class="t">${esc(v.t)}</div>
      <div class="m">${yearsOf(v)} · ${esc(v.p)} · ${viewsText(v.v)}</div>
      <div class="acts">
        <a class="go" href="${watch(v.id)}" target="_blank" rel="noopener">▶ YouTube’da ko‘rish</a>
        ${state.year !== mid ? `<button class="go2" data-goto="${mid}" title="Vaqt chizig'ini shu davrga o'tkazadi">⌖ Shu davr</button>` : ""}
      </div>
      ${opts.hint ? `<div class="hint2">${opts.hint}</div>` : ""}
    </div>`;
}
// Oyna/karta ichidagi tugmalar: "Shu davr", Alimov videolari va aloqador hukmdor/jang/shaxslar
$("mapWrap").addEventListener("click", (e) => {
  const g = e.target.closest("[data-goto]");
  if (g) { interrupt(); setYear(+g.dataset.goto); g.remove(); return; }
  const it = e.target.closest("[data-item]");
  if (it) {
    const [tab, k] = it.dataset.item.split(":");
    const x = DATA[tab].find((d) => d.k === k);
    if (x) { flyToLL(x.ll); openInfo(tab, x); }
    return;
  }
  const v = e.target.closest("[data-video]");
  if (v) {
    const vid = VIDEOS.find((x) => x.id === v.dataset.video);
    if (!vid) return;
    if (state.tab !== "alimov") setTab("alimov");
    if (!matches(vid)) setYear(Math.round((vid.y[0] + vid.y[1]) / 2));
    select(vid.id, true);
  }
});

// ---------- Video belgilari ----------
const markers = {};
VIDEOS.forEach((v) => {
  const c = RUKN[v.r].color;
  const m = L.circleMarker(near(v.pos), { radius: Math.min(22, 4 + Math.sqrt(v.v) * 0.5), color: c, weight: 1.5, fillColor: c, fillOpacity: 0.5 });
  m.on("click", () => { select(v.id, false); openInfo("video", v); });
  m.bindTooltip(v.t, { direction: "top", offset: [0, -6] });
  m._base = v.pos;
  markers[v.id] = m;
});
// ---------- Boshqa bo'limlar belgilari ----------
const pointsLayer = L.layerGroup().addTo(map);
const pointMarkers = new Map(); // `${tab}:${k}` -> marker
function pointMarker(tab, x, pos) {
  const id = `${tab}:${x.k}`;
  let m = pointMarkers.get(id);
  if (!m) {
    const c = TABS[tab].color;
    m = L.marker(pos, { icon: L.divIcon({ className: "", html: `<div class="mk" style="--c:${c}">${ICONS[tab]}</div>`, iconSize: [24, 24] }), riseOnHover: true });

    m.bindTooltip(`${x.n} — ${typeof x.y === "number" ? yearText(x.y) : rangeText(x.y)}`, { direction: "top", offset: [0, -12] });
    m.on("click", () => { selectListItem(x.k); openInfo(tab, x); });
    pointMarkers.set(id, m);
  }
  m._base = pos;
  m.setLatLng(near(pos));
  return m;
}

// ---------- Vaqt chizig'i ----------
const TL_MAX_H = 26, LANE_MIN = 2;
const bars = {};
function buildBars() {
  const track = $("track");
  track.innerHTML = "";
  const maxLanes = Math.floor(TL_MAX_H / LANE_MIN), ends = [];
  const items = [...VIDEOS].sort((a, b) => a.y[0] - b.y[0]).map((v) => {
    const a = xOf(v.y[0]), b = Math.max(xOf(v.y[1]), a + 0.005);
    let lane = ends.findIndex((end) => end < a - 0.003);
    if (lane === -1) {
      if (ends.length < maxLanes) { lane = ends.length; ends.push(0); }
      else lane = ends.indexOf(Math.min(...ends));
    }
    ends[lane] = Math.max(ends[lane], b);
    return { v, a, b, lane };
  });
  const laneH = Math.min(5, TL_MAX_H / Math.max(ends.length, 1));
  const barH = Math.max(2, Math.round(laneH * 0.7));
  const total = Math.ceil(ends.length * laneH);
  items.forEach(({ v, a, b, lane }) => {
    const el = document.createElement("div");
    el.className = "bar";
    el.style.cssText = `left:${a * 100}%;width:${(b - a) * 100}%;top:${-total - 8 + lane * laneH}px;height:${barH}px;background:${RUKN[v.r].color}`;
    el.addEventListener("click", (e) => { e.stopPropagation(); select(v.id, true); });
    el.addEventListener("pointerdown", (e) => e.stopPropagation());
    el.addEventListener("mousemove", (e) => showTip(e, `${v.t} — ${yearsOf(v)}`));
    el.addEventListener("mouseleave", hideTip);
    track.appendChild(el);
    bars[v.id] = el;
  });
}
// Chizg'ich: kichik va katta chiziqchalar, yillar — piksel zichligiga qarab
function drawRuler() {
  const el = $("ruler"), W = el.clientWidth;
  if (!W) return;
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  let html = "", lastLabel = -1e9;
  for (let i = 1; i < BP.length; i++) {
    const [y0, p0] = BP[i - 1], [y1, p1] = BP[i];
    const ppy = ((p1 - p0) * W) / (y1 - y0);
    const tick = steps.find((s) => s * ppy >= 6) || 1000, lab = steps.find((s) => s * ppy >= 58) || 1000;
    const last = i === BP.length - 1;
    for (let y = Math.ceil(y0 / tick) * tick; last ? y <= y1 : y < y1; y += tick) {
      const x = xOf(y) * W, major = y % lab === 0;
      html += `<i class="${major ? "mj" : ""}" style="left:${x}px"></i>`;
      if (major && x - lastLabel >= 50 && x <= W - 14) {
        html += `<span style="left:${x}px">${shortYear(y)}</span>`;
        lastLabel = x;
      }
    }
  }
  el.innerHTML = html;
}
window.addEventListener("resize", drawRuler);

function drawCursor() {
  const full = isFull();
  $("tl").classList.toggle("full", full);
  const y = full ? lastYear : state.year;
  $("cursor").style.left = xOf(y) * 100 + "%";
  if (document.activeElement !== $("yearIn")) $("yearIn").value = full ? "Butun tarix" : shortYear(y);
  const band = $("band");
  if (!full && usesWindow()) {
    const [a, b] = winYears();
    band.style.display = "block";
    band.style.left = xOf(a) * 100 + "%";
    band.style.width = (xOf(b) - xOf(a)) * 100 + "%";
  } else band.style.display = "none";
}

let lastYear = DEFAULT_YEAR;
function setYear(y) {
  if (y == null && state.tab !== "alimov") y = lastYear; // "Butun tarix" faqat Alimov bo'limida
  if (y == null) { state.year = null; }
  else {
    y = clamp(Math.round(y), MIN_Y, MAX_Y);
    if (y === 0) y = 1;
    state.year = y;
    lastYear = y;
  }
  drawCursor();
  updateBorders();
  render();
}

// Sichqoncha / barmoq bilan surish
let dragging = false;
function yearAt(e) { const r = $("ruler").getBoundingClientRect(); return yOf(clamp((e.clientX - r.left) / r.width, 0, 1)); }
$("tl").addEventListener("pointerdown", (e) => {
  if (e.target.closest("button, input, .bar")) return;
  e.preventDefault();
  interrupt();
  dragging = true;
  $("tl").setPointerCapture(e.pointerId);
  setYear(yearAt(e));
});
$("tl").addEventListener("pointermove", (e) => { if (dragging) setYear(yearAt(e)); });
$("tl").addEventListener("pointerup", () => { dragging = false; updateBorders(true); });
$("tl").addEventListener("pointercancel", () => { dragging = false; });

// ◀ ▶ tugmalari: bosib turilsa takrorlanadi
function stepYear(d) {
  let y = (isFull() ? lastYear : state.year) + d;
  if (y === 0) y = d > 0 ? 1 : -1;
  setYear(y);
}
function holdButton(btn, d) {
  let t1 = null, t2 = null;
  const stop = () => { clearTimeout(t1); clearInterval(t2); };
  btn.addEventListener("pointerdown", (e) => {
    e.stopPropagation(); interrupt(); stepYear(d);
    t1 = setTimeout(() => (t2 = setInterval(() => stepYear(d), 70)), 380);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => btn.addEventListener(ev, stop));
}
holdButton($("prev"), -1);
holdButton($("next"), 1);
document.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea")) return;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault(); interrupt();
    stepYear((e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 10 : 1));
  }
});

// Yilni qo'lda yozish (pufakcha ichida)
let errTimer = null;
function showYearError(msg) {
  const el = $("yerr");
  el.textContent = msg; el.classList.add("show");
  clearTimeout(errTimer);
  errTimer = setTimeout(() => el.classList.remove("show"), 3500);
}
function parseYear(s) {
  s = s.trim().toLowerCase();
  const n = parseInt(s.replace(/[^\d-]/g, ""), 10);
  if (isNaN(n)) return null;
  return /m\.?\s*a|mil/.test(s) && n > 0 ? -n : n;
}
$("yearIn").addEventListener("focus", (e) => e.target.select());
$("yearIn").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") { e.target.value = ""; e.target.blur(); } });
$("yearIn").addEventListener("change", (e) => {
  const y = parseYear(e.target.value);
  if (y == null) { drawCursor(); return; }
  if (y < MIN_Y || y > MAX_Y) showYearError(`Yil ${shortYear(MIN_Y)} dan ${MAX_Y} gacha bo‘lishi mumkin`);
  interrupt();
  setYear(y);
});
$("yearIn").addEventListener("blur", () => drawCursor());
$("reset").addEventListener("click", () => { interrupt(); setYear(null); });

const tip = $("tip");
function showTip(e, text) { tip.textContent = text; tip.style.display = "block"; tip.style.left = e.clientX + 12 + "px"; tip.style.top = e.clientY - 34 + "px"; }
function hideTip() { tip.style.display = "none"; }

// ---------- Sayohat kartalari ----------
const MAX_CARDS = 3;
const cards = new Map();
function openCard(v) {
  if (cards.has(v.id)) return;
  markers[v.id].closePopup();
  cards.forEach((p) => setCardOld(p, true));
  const pp = L.popup({ autoClose: false, closeOnClick: false, autoPan: true, autoPanPaddingTopLeft: [20, 150], autoPanPaddingBottomRight: [20, 20],
    className: "jcard", offset: [0, -6] }).setLatLng(near(v.pos)).setContent(videoHtml(v));
  pp._base = v.pos;
  pp.on("remove", () => cards.delete(v.id));
  cards.set(v.id, pp);
  pp.addTo(map);
  const el = pp.getElement();
  el.addEventListener("mouseenter", () => { if (el.classList.contains("old")) { el.dataset.wasOld = "1"; setCardOld(pp, false); } el.style.zIndex = 1000; });
  el.addEventListener("mouseleave", () => { if (el.dataset.wasOld) { delete el.dataset.wasOld; setCardOld(pp, true); } el.style.zIndex = ""; });
  while (cards.size > MAX_CARDS) closeCard(cards.keys().next().value);
}
function setCardOld(p, old) {
  const el = p.getElement();
  if (!el || el.classList.contains("old") === old) return;
  el.classList.toggle("old", old);
  p.options.autoPan = false;
  p.update();
}
function closeCard(id) { const p = cards.get(id); if (p) { cards.delete(id); map.removeLayer(p); } }
function clearCards() { [...cards.keys()].forEach(closeCard); }
function interrupt() { stopPlay(); clearCards(); }

// ---------- Tarix bo'ylab sayohat ----------
let anim = null;
function stopPlay() {
  if (!anim) return;
  cancelAnimationFrame(anim.raf); anim = null;
  $("play").textContent = "▶ Tarix bo'ylab sayohat";
}
$("play").addEventListener("click", () => {
  if (anim) return stopPlay();
  clearCards();
  map.closePopup();
  prevIds = new Set(); lastKey = null;
  let from = isFull() || state.year >= MAX_Y - 5 ? xOf(-400) : xOf(state.year);
  const SPEED = 0.028; // chiziq ulushi / soniya
  anim = { t0: performance.now(), from };
  $("play").textContent = "⏸ To'xtatish";
  track("sayohat", "Tarix bo‘ylab sayohat");
  const step = (now) => {
    if (!anim) return;
    const p = Math.min(anim.from + ((now - anim.t0) / 1000) * SPEED, 1);
    const y = yOf(p);
    if (y !== state.year) setYear(y);
    if (p >= 1) return stopPlay();
    anim.raf = requestAnimationFrame(step);
  };
  anim.raf = requestAnimationFrame(step);
});

// ---------- Filtrlar ----------
function chip(parent, label, color, isOn, onClick) {
  const b = document.createElement("button");
  b.className = "chip" + (isOn ? " on" : "");
  b.innerHTML = (color ? `<span class="dot" style="background:${color}"></span>` : "") + esc(label);
  b.onclick = onClick;
  parent.appendChild(b);
}
function renderChips() {
  const r = $("rukn"); r.innerHTML = "";
  chip(r, "Hammasi", null, !state.rukn, () => { state.rukn = null; render(); });
  Object.entries(RUKN).forEach(([k, x]) => chip(r, x.name, x.color, state.rukn === k, () => { state.rukn = state.rukn === k ? null : k; render(); }));
  const s = $("sort"); s.innerHTML = '<span class="lbl">Saralash:</span>';
  Object.entries(SORTS).forEach(([k, name]) => chip(s, name, null, state.sort === k, () => { state.sort = k; lastKey = null; render(); }));
}
function matches(v) {
  if (state.rukn && v.r !== state.rukn) return false;
  if (!isFull()) {
    const [a, b] = winYears();
    if (!(v.y[0] <= b && v.y[1] >= a)) return false;
  }
  return hit(v.t + " " + v.p);
}
function sortedVideos(list) {
  if (state.sort === "mashhur") return [...list].sort((a, b) => b.v - a.v);
  if (state.sort === "xron") return [...list].sort((a, b) => a.y[0] - b.y[0]);
  return list;
}

// Joriy bo'lim va yil bo'yicha ko'rinadigan elementlar
function shownItems() {
  const Y = state.year;
  switch (state.tab) {
    case "alimov": return sortedVideos(VIDEOS.filter(matches));
    case "battles": {
      const [a, b] = winYears();
      return DATA.battles.filter((x) => x.y >= a && x.y <= b && hit(x.n)).sort((p, q) => q.s - p.s);
    }
    case "people": return DATA.people.filter((x) => x.y[0] <= Y && x.y[1] >= Y && hit(x.n + " " + x.o.join(" "))).sort((p, q) => q.s - p.s);
    case "rulers": return DATA.rulers.filter((x) => x.y[0] <= Y && x.y[1] >= Y && hit(x.n + " " + x.c)).sort((p, q) => q.s - p.s);
    case "regions": return regions.filter((r) => hit(r.name + " " + (r.sub || "")));
  }
  return [];
}

// ---------- Ro'yxat ----------
function renderList(shown) {
  const ul = $("list"); ul.innerHTML = "";
  const tab = state.tab;
  if (!shown.length) {
    const msg = {
      alimov: "Bu davr yoki so‘rov bo‘yicha video topilmadi. Boshqa yilni tanlang yoki «Butun tarix»ni bosing.",
      regions: state.borders ? "Chegaralar yuklanmoqda yoki topilmadi." : "Chegaralar o‘chirilgan — pastdagi «Chegaralar» belgisini yoqing.",
      rulers: "Bu yilda hukmronlik qilgan hukmdor topilmadi.",
      people: "Bu yilda yashagan mashhur shaxs topilmadi.",
      battles: "Bu davrda jang topilmadi.",
    }[tab];
    const nodata = tab !== "alimov" && tab !== "regions" && !DATA[tab].length;
    ul.innerHTML = `<li class="empty">${nodata ? "Ma’lumot fayli topilmadi: <code>tools/fetch_wikidata.py</code>ni ishga tushiring." : msg}</li>`;
    return;
  }
  const frag = document.createDocumentFragment();
  shown.slice(0, LIST_MAX).forEach((x) => {
    const li = document.createElement("li");
    if (tab === "alimov") {
      li.dataset.id = x.id;
      li.style.setProperty("--c", RUKN[x.r].color);
      li.innerHTML = `<img loading="lazy" src="${thumb(x.id)}" alt="">
        <div><div class="t">${esc(x.t)}</div>
        <div class="m"><span style="color:${RUKN[x.r].color}">●</span> ${yearsOf(x)} · ${esc(x.p)}<br>${viewsText(x.v)}</div></div>`;
      li.onclick = () => select(x.id, true);
    } else if (tab === "regions") {
      li.className = "compact";
      li.dataset.id = x.name;
      li.style.setProperty("--c", x.color);
      li.innerHTML = `<span class="sw" style="background:${x.color}"></span><div><div class="t">${esc(x.name)}</div>${x.sub ? `<div class="m">${esc(x.sub)} tarkibida</div>` : ""}</div>`;
      li.onclick = () => selectRegion(x);
    } else {
      li.className = "compact";
      li.dataset.id = x.k;
      li.style.setProperty("--c", TABS[tab].color);
      const meta = tab === "battles" ? yearText(x.y) : tab === "rulers" ? `${esc(x.c)} · ${rangeText(x.y)}` : `${rangeText(x.y)}${x.o.length ? " · " + esc(x.o[0]) : ""}`;
      li.innerHTML = `<span class="ic">${ICONS[tab]}</span><div><div class="t">${esc(x.n)}</div><div class="m">${meta}</div></div>`;
      li.onclick = () => selectPoint(x);
    }
    frag.appendChild(li);
  });
  if (shown.length > LIST_MAX) {
    const li = document.createElement("li");
    li.className = "more";
    li.textContent = `… yana ${shown.length - LIST_MAX} ta. Qidiruv bilan aniqlashtiring.`;
    frag.appendChild(li);
  }
  ul.appendChild(frag);
  highlightList();
}
function highlightList() {
  document.querySelectorAll("#list li").forEach((li) => li.classList.toggle("sel", li.dataset.id === String(state.sel)));
}
function selectListItem(id) {
  state.sel = id;
  highlightList();
  const li = document.querySelector(`#list li[data-id="${CSS.escape(String(id))}"]`);
  const ul = $("list");
  if (li && ul.scrollHeight > ul.clientHeight + 1) li.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

// ---------- Asosiy chizish ----------
let lastKey = null, shownNow = [], prevIds = new Set(VIDEOS.map((v) => v.id));
function updateInfo() {
  const n = shownNow.length, tab = state.tab;
  const [a, b] = winYears();
  const unit = { alimov: "video", regions: "hudud", rulers: "hukmdor", people: "shaxs", battles: "jang" }[tab];
  $("bigYear").textContent = isFull() ? "Butun tarix" : yearText(state.year);
  const parts = [`${n} ta ${unit}`];
  if (borderYear != null) parts.push(`chegaralar: ${yearText(borderYear)}`);
  $("bigSub").textContent = parts.join(" · ");
  const total = tab === "alimov" ? ` (jami ${VIDEOS.length})` : "";
  $("count").textContent = `${n} ta ${unit}${total}`;
  let info = "";
  if (isFull()) info = "Yil tanlash uchun chiziqni bosing yoki suring";
  else if (usesWindow()) info = `${rangeText([a, b])} oralig‘i`;
  else if (tab === "regions") info = borderYear != null ? `Chegaralar ${yearText(borderYear)}-yil holatida (eng yaqin mavjud xarita)` : "";
  else info = `${yearText(state.year)}-yilda ${tab === "rulers" ? "hukmronlik qilganlar" : "yashaganlar"}`;
  $("tlInfo").textContent = info;
}
function render() {
  const shown = shownItems();
  shownNow = shown;
  if (state.tab === "alimov") renderChips();
  const key = state.tab + "|" + (state.tab === "regions" ? borderYear + "|" + shown.length + state.q : shown.map((x) => x.id || x.k).join(","));
  updateInfo();
  writeHash();
  if (key === lastKey) return;
  lastKey = key;

  if (state.tab === "alimov") {
    pointsLayer.clearLayers();
    const ids = new Set(shown.map((v) => v.id));
    const entered = shown.filter((v) => !prevIds.has(v.id));
    VIDEOS.forEach((v) => {
      const on = ids.has(v.id);
      if (on && !map.hasLayer(markers[v.id])) markers[v.id].addTo(map);
      if (!on && map.hasLayer(markers[v.id])) markers[v.id].remove();
      if (!on) closeCard(v.id);
      bars[v.id]?.classList.toggle("dim", !on);
    });
    prevIds = ids;
    if (anim && entered.length) entered.sort((a, b) => a.y[0] - b.y[0]).forEach(openCard);
  } else {
    VIDEOS.forEach((v) => markers[v.id].remove());
    prevIds = new Set();
    pointsLayer.clearLayers();
    if (state.tab !== "regions") {
      const top = shown.slice(0, LIST_MAX);
      const pos = spread(top, (x) => x.ll, 0.35);
      top.forEach((x) => pointMarker(state.tab, x, pos.get(x)).addTo(pointsLayer));
    }
  }
  renderList(shown);
  wrapMarkers();
  globeCall("globeSync");
}
// Belgilar va sayohat kartalarini ko'rinib turgan dunyo nusxasiga o'tkazamiz
function wrapMarkers() {
  const move = (l) => {
    if (!l._base) return;
    const want = near(l._base), cur = l.getLatLng();
    if (Math.abs(cur.lng - want.lng) > 1e-6) l.setLatLng(want);
  };
  VIDEOS.forEach((v) => { if (map.hasLayer(markers[v.id])) move(markers[v.id]); });
  pointsLayer.eachLayer(move);
  cards.forEach(move);
}
map.on("moveend", wrapMarkers);

// ---------- Tanlash ----------
function select(id, fly) {
  state.sel = id;
  const v = VIDEOS.find((x) => x.id === id);
  if (!v) return;
  Object.entries(bars).forEach(([k, el]) => el.classList.toggle("sel", k === id));
  selectListItem(id);
  writeHash();
  if (isGlobe()) globeSync(); // tanlangan nuqta ajralib tursin
  if (fly) { flyToLL(v.pos); openInfo("video", v); }
}
// Xaritada yoki globusda shu joyga uchib borish
function flyToLL(ll, zoom = 4) {
  if (isGlobe()) globeFly(ll[0], ll[1]);
  else map.flyTo(near(ll), Math.max(map.getZoom(), zoom), { duration: 0.8 });
}
function selectPoint(x) {
  selectListItem(x.k);
  openInfo(state.tab, x);
  const m = pointMarkers.get(`${state.tab}:${x.k}`);
  if (isGlobe() || !m) flyToLL(x.ll, 5);
  else map.flyTo(m.getLatLng(), Math.max(map.getZoom(), 5), { duration: 0.8 });
}
function selectRegion(r) {
  selectListItem(r.name);
  openInfo("region", r);
  if (isGlobe()) { globeFly(r.best.center[0], r.best.center[1], 1.1); return; }
  let b = L.latLngBounds([]);
  r.main.forEach((l) => b.extend(l.getBounds()));
  const k = nearLng(b.getCenter().lng) - b.getCenter().lng;
  b = L.latLngBounds([b.getSouth(), b.getWest() + k], [b.getNorth(), b.getEast() + k]);
  map.flyToBounds(b, { padding: [40, 40], maxZoom: 6, duration: 0.8 });
}
$("dice").addEventListener("click", () => {
  if (!shownNow.length) return;
  const x = shownNow[Math.floor(Math.random() * Math.min(shownNow.length, LIST_MAX))];
  if (state.tab === "alimov") select(x.id, true);
  else if (state.tab === "regions") selectRegion(x);
  else selectPoint(x);
});
$("q").addEventListener("input", (e) => { state.q = e.target.value.trim(); render(); });

// ---------- Manzil (havola orqali ulashish): #t=battles&y=1355&v=ID ----------
let hashTimer = null;
function writeHash() {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => {
    const p = new URLSearchParams();
    if (state.tab !== "alimov") p.set("t", state.tab);
    if (!isFull()) p.set("y", state.year);
    if (state.tab === "alimov" && state.sel) p.set("v", state.sel);
    if (isGlobe()) p.set("g", "1");
    const s = p.toString();
    history.replaceState(null, "", s ? "#" + s : location.pathname + location.search);
  }, 250);
}
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  const t = p.get("t"), y = parseInt(p.get("y"), 10), v = p.get("v");
  return { t: TABS[t] ? t : null, y: isNaN(y) ? null : y, v: VIDEOS.some((x) => x.id === v) ? v : null, g: p.get("g") === "1" };
}

// ---------- Sahifa ochilganda: "Yangi video" yoki "Kun videosi" ----------
function localDateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function pickFeatured(now = new Date()) {
  const newest = VIDEOS[0];
  if (newest && newest.d) {
    const days = Math.floor((new Date(localDateKey(now) + "T00:00:00") - new Date(newest.d + "T00:00:00")) / 864e5);
    if (days >= 0 && days <= 7) {
      const when = days === 0 ? "bugun" : days === 1 ? "kecha" : `${days} kun oldin`;
      return { v: newest, flag: `🆕 Yangi video · ${when}` };
    }
  }
  let h = 0;
  for (const ch of localDateKey(now)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { v: VIDEOS[h % VIDEOS.length], flag: "⭐ Kun videosi" };
}
function showFeatured() {
  const { v, flag } = pickFeatured();
  setYear(Math.round((v.y[0] + v.y[1]) / 2));
  select(v.id, false);
  openInfo("video", v, { flag });
  if (isGlobe()) { globeFly(v.pos[0], v.pos[1], 1.6); return; }
  const ring = markers[v.id].getElement();
  if (ring) { ring.classList.add("pulse"); setTimeout(() => ring.classList.remove("pulse"), 9000); }
  map.flyTo(near(v.pos), Math.max(map.getZoom(), 4), { duration: 1.2 });
}

// ---------- Ishga tushirish ----------
renderTabs();
buildBars();
drawRuler();
$("q").placeholder = TABS.alimov.q;
const start = readHash();
if (start.t) setTab(start.t);
setYear(start.y);
setTimeout(() => {
  map.invalidateSize();
  fitMinZoom();
  drawRuler();
  if (start.g) setViewMode("globe");
  if (start.y == null && !start.t && !start.v) {
    map.fitBounds(L.latLngBounds(VIDEOS.filter((v) => v.ll[0] > -60).map((v) => v.pos)), { padding: [30, 30], animate: false });
    setTimeout(showFeatured, 400);
  } else if (start.v) {
    const v = VIDEOS.find((x) => x.id === start.v);
    if (!matches(v)) setYear(Math.round((v.y[0] + v.y[1]) / 2));
    select(start.v, true);
  } else {
    map.fitBounds(L.latLngBounds(VIDEOS.filter((v) => v.ll[0] > -60).map((v) => v.pos)), { padding: [30, 30], animate: false });
  }
}, 100);
