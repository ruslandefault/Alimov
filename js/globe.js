"use strict";
// =====================================================================
//  Globus rejimi (globe.gl, three.js asosida). Kutubxona faqat "🌐 Globus" bosilganda yuklanadi.
//  Ma'lumotlar va holat app.js'dagi bilan bir xil: shu yerda faqat chiziladi.
// =====================================================================
const GLOBE_LIB = "https://cdn.jsdelivr.net/npm/globe.gl@2.46.2/dist/globe.gl.min.js";
const GLOBE_TILES = (x, y, l) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/${l}/${y}/${x}`;
// Relyef plitkalarini xaritadagidek iliq jigarrang tusga keltirish (rang ko'paytiriladi)
const GLOBE_TINT = 0x9c7a55;

let globe = null, globeOn = false, globeLoading = null, globeHover = null, globeLabelTimer = null;

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = () => rej(new Error("yuklanmadi: " + src));
    document.head.appendChild(s);
  });
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

function ensureGlobe() {
  if (globe) return Promise.resolve(globe);
  if (!globeLoading) globeLoading = loadScript(GLOBE_LIB).then(createGlobe).catch((e) => { globeLoading = null; throw e; });
  return globeLoading;
}

function createGlobe() {
  const el = $("globe");
  globe = new Globe(el, { animateIn: false })
    .backgroundColor("#140f0a")
    .showAtmosphere(true).atmosphereColor("#e8a46a").atmosphereAltitude(0.13)
    .globeTileEngineUrl(GLOBE_TILES)
    // Hududlar
    .polygonAltitude((f) => (f === globeHover ? 0.012 : 0.006))
    .polygonCapColor((f) => hexA(f.__r.color, f === globeHover ? 0.72 : 0.52))
    .polygonSideColor(() => "rgba(20,14,9,.35)")
    .polygonStrokeColor((f) => (f === globeHover ? "#f6dcae" : "#24190f"))
    .polygonLabel((f) => `<b>${esc(f.properties.NAME)}</b>${f.__r.sub ? `<br><small>${esc(f.__r.sub)} tarkibida</small>` : ""}`)
    .polygonsTransitionDuration(0)
    .onPolygonHover((f) => {
      globeHover = f || null;
      el.style.cursor = f ? "pointer" : "";
      globe.polygonAltitude(globe.polygonAltitude()); // qayta chizish
    })
    .onPolygonClick((f) => {
      if (!f) return;
      openInfo("region", f.__r);
      if (state.tab === "regions") selectListItem(f.__r.name);
    })
    // Belgilar va nomlar (HTML)
    .htmlLat((d) => d.lat).htmlLng((d) => d.lng).htmlAltitude((d) => d.alt)
    .htmlElement((d) => d.el)
    .htmlTransitionDuration(0)
    .onZoom(() => {
      globeOcclude();
      clearTimeout(globeLabelTimer);
      globeLabelTimer = setTimeout(globeSyncHtml, 200);
    });

  globe.controls().autoRotate = false;
  globe.controls().zoomSpeed = 1.4;
  tintTiles();
  new ResizeObserver(() => sizeGlobe()).observe($("mapWrap"));
  sizeGlobe();
  return globe;
}
function sizeGlobe() {
  if (!globe) return;
  const r = $("mapWrap").getBoundingClientRect();
  globe.width(r.width).height(r.height);
}
// Plitkalar yuklangan sari ularning materialini bo'yaymiz (TimeMap uslubidagi tus)
function tintTiles() {
  if (!globe) return;
  if (globeOn) try {
    globe.scene().traverse((o) => {
      const m = o.material;
      // Plitka materiallarida "color" bo'lmasligi mumkin — three.js'ning Color klassini globus materialidan olamiz
      if (o.isMesh && m && m.map && m.type === "MeshLambertMaterial" && !m.__tinted) {
        m.color = new (globe.globeMaterial().color.constructor)(GLOBE_TINT);
        m.__tinted = true; m.needsUpdate = true;
      }
    });
  } catch (e) { /* bo'yash muhim emas — xato bo'lsa ham globus ishlayveradi */ }
  setTimeout(tintTiles, 400);
}

// ---------- Ko'rinish almashtirish: Xarita <-> Globus ----------
function altFromZoom(z) { return clamp(1.9 * Math.pow(2, 3 - z), 0.12, 3.2); }
function zoomFromAlt(a) { return clamp(Math.round(3 - Math.log2(a / 1.9)), map.getMinZoom(), 9); }

function setViewMode(mode) {
  const toGlobe = mode === "globe";
  document.querySelectorAll(".viewSwitch button").forEach((b) => b.classList.toggle("on", b.dataset.view === mode));
  if (toGlobe === globeOn) return;
  interrupt();
  map.closePopup();

  if (toGlobe) {
    globeOn = true;
    track("globus", "Globus rejimi");
    loadingEl.textContent = "Globus yuklanmoqda…";
    loadingEl.classList.add("show");
    ensureGlobe().then(() => {
      if (!globeOn) return;
      loadingEl.classList.remove("show");
      const c = map.getCenter();
      $("map").classList.add("off");
      $("globe").hidden = false;
      sizeGlobe();
      globe.resumeAnimation();
      globe.pointOfView({ lat: c.lat, lng: ((c.lng + 540) % 360) - 180, altitude: altFromZoom(map.getZoom()) }, 0);
      globeSync();
      writeHash();
    }).catch(() => {
      globeOn = false;
      loadingEl.textContent = "Globusni yuklab bo‘lmadi (internetni tekshiring)";
      document.querySelectorAll(".viewSwitch button").forEach((b) => b.classList.toggle("on", b.dataset.view === "map"));
      setTimeout(() => loadingEl.classList.remove("show"), 3500);
    });
  } else {
    globeOn = false;
    if (globe) {
      const p = globe.pointOfView();
      globe.pauseAnimation();
      $("globe").hidden = true;
      $("map").classList.remove("off");
      map.invalidateSize();
      map.setView([clamp(p.lat, -70, 80), p.lng], zoomFromAlt(p.altitude), { animate: false });
    } else $("map").classList.remove("off");
    writeHash();
  }
}
document.querySelectorAll(".viewSwitch button").forEach((b) => (b.onclick = () => setViewMode(b.dataset.view)));

// ---------- Ma'lumotlarni globusga chizish ----------
let globePoints = [], globeLabels = [];
function globeSync() {
  if (!globeOn || !globe) return;
  // Hududlar (joriy yil chegaralari)
  const feats = currentGJ ? currentGJ.features.filter((f) => f.__r) : [];
  globeHover = null;
  globe.polygonsData(feats);
  // Belgilar
  const tab = state.tab;
  globePoints = [];
  if (tab === "alimov") {
    shownNow.forEach((v) => {
      const el = document.createElement("div");
      const r = Math.min(22, 4 + Math.sqrt(v.v) * 0.5) * 2;
      el.className = "gdot" + (state.sel === v.id ? " sel" : "");
      el.style.cssText = `--c:${RUKN[v.r].color};width:${r}px;height:${r}px`;
      el.title = v.t;
      onPointClick(el, () => { select(v.id, false); openInfo("video", v); });
      globePoints.push({ lat: v.pos[0], lng: v.pos[1], alt: 0.012, el });
    });
  } else if (tab !== "regions") {
    const top = shownNow.slice(0, LIST_MAX);
    const pos = spread(top, (x) => x.ll, 0.35);
    top.forEach((x) => {
      const el = document.createElement("div");
      el.innerHTML = `<div class="mk" style="--c:${TABS[tab].color}">${ICONS[tab]}</div>`;
      el.className = "gmk";
      el.title = `${x.n} — ${typeof x.y === "number" ? yearText(x.y) : rangeText(x.y)}`;
      onPointClick(el, () => { selectListItem(x.k); openInfo(tab, x); });
      const [lat, lng] = pos.get(x);
      globePoints.push({ lat, lng, alt: 0.012, el });
    });
  }
  globeSyncHtml();
}
// Hudud nomlari: masofaga qarab ko'proq yoki kamroq
function globeSyncHtml() {
  if (!globeOn || !globe) return;
  const alt = globe.pointOfView().altitude;
  const n = alt > 2 ? 22 : alt > 1.2 ? 45 : alt > 0.6 ? 90 : 160;
  const minArea = alt > 2 ? 60 : alt > 1.2 ? 20 : alt > 0.6 ? 6 : 1.5;
  globeLabels = regions.filter((r) => r.best.area >= minArea).slice(0, n).map((r) => {
    const el = document.createElement("div");
    el.className = "rlabel glabel" + (r.best.area > 300 ? " big" : "");
    el.textContent = r.name;
    return { lat: r.best.center[0], lng: r.best.center[1], alt: 0.008, el, label: true };
  });
  globe.htmlElementsData([...globeLabels, ...globePoints]);
  requestAnimationFrame(globeOcclude);
}
// Globusning orqa tomonidagi nom va belgilarni yashiramiz (ufqdan narida)
function globeOcclude() {
  if (!globe) return;
  const p = globe.pointOfView(), rad = Math.PI / 180;
  const horizon = Math.acos(1 / (1 + p.altitude)) - 3 * rad;
  const la0 = p.lat * rad, ln0 = p.lng * rad;
  const placed = [];
  for (const d of globe.htmlElementsData()) {
    const la = d.lat * rad, ln = d.lng * rad;
    const cos = Math.sin(la0) * Math.sin(la) + Math.cos(la0) * Math.cos(la) * Math.cos(ln - ln0);
    let vis = Math.acos(clamp(cos, -1, 1)) < horizon;
    // Nomlar bir-birini yopmasin (katta hududlar ro'yxatda oldinroq — ular ustun)
    if (vis && d.label) {
      const s = globe.getScreenCoords(d.lat, d.lng, d.alt);
      const w = d.el.offsetWidth || d.el.textContent.length * 7, h = d.el.offsetHeight || 14;
      const box = [s.x - w / 2, s.y - h / 2, s.x + w / 2, s.y + h / 2];
      if (placed.some((p) => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1])) vis = false;
      else placed.push(box);
    }
    d.el.style.visibility = vis ? "" : "hidden";
  }
}

// Globus aylantirish boshqaruvi bosishni "tutib olib", ostidagi davlatga yuboradi.
// Shuning uchun pointerdown'ni nuqtaning o'zida to'xtatamiz — bosish nuqtaga tegishli bo'lib qoladi.
function onPointClick(el, fn) {
  el.addEventListener("pointerdown", (e) => e.stopPropagation());
  el.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
}
function globeFly(lat, lng, altitude) {
  if (!globe) return;
  const cur = globe.pointOfView();
  globe.pointOfView({ lat, lng, altitude: altitude ?? Math.min(cur.altitude, 1.4) }, 900);
}
