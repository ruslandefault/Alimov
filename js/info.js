"use strict";
// =====================================================================
//  O'ng yon oyna: xaritada yoki globusda bosilgan narsa haqida ma'lumot.
//  Vikipediyadan (o'zbekcha → ruscha → inglizcha) qisqa maqola, rasm va havola olib keladi.
//  So'rovlar foydalanuvchi brauzeridan to'g'ridan-to'g'ri Wikipedia/Wikidata API'ga ketadi (CORS ochiq).
// =====================================================================
const WIKI_LANGS = ["uz", "ru", "en"];
const LANG_NAME = { uz: "O‘zbekcha", ru: "Русский", en: "English" };
const KIND = {
  video: { name: "Alimov videosi" },
  region: { name: "Hudud" },
  rulers: { name: "Hukmdor" },
  people: { name: "Shaxs" },
  battles: { name: "Jang" },
};
let infoToken = 0;          // eski so'rov javobi yangi oynani buzmasin
const wikiCache = new Map(); // kalit -> Promise<{links, pages}>

// ---------- Oynani ochish / yopish ----------
function openInfo(kind, x, opts = {}) {
  const token = ++infoToken;
  $("info").hidden = false;
  $("mapWrap").classList.add("has-info");
  const body = $("infoBody");
  body.innerHTML = infoHead(kind, x, opts) + infoRelated(kind, x) +
    `<section class="wiki" id="wikiBox"><div class="wiki-load">Vikipediyadan yuklanmoqda…</div></section>`;
  body.scrollTop = 0;
  wikiLinks(kind, x).then((links) => {
    if (token !== infoToken) return;
    const langs = WIKI_LANGS.filter((l) => links[l]);
    if (!langs.length) { $("wikiBox").innerHTML = wikiEmpty(kind, x); return; }
    showWiki(token, links, langs, opts.lang);
  }).catch(() => {
    if (token === infoToken) $("wikiBox").innerHTML = `<div class="wiki-load">Vikipediyaga ulanib bo‘lmadi. Birozdan keyin qayta bosib ko‘ring.</div>`;
  });
}
function closeInfo() {
  infoToken++;
  $("info").hidden = true;
  $("mapWrap").classList.remove("has-info");
}
$("info").querySelector(".info-x").onclick = closeInfo;
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("info").hidden) closeInfo(); });

// ---------- Sarlavha qismi ----------
function infoHead(kind, x, opts) {
  if (kind === "video") {
    const c = RUKN[x.r].color, mid = Math.round((x.y[0] + x.y[1]) / 2);
    return `<div class="pop">
      ${opts.flag ? `<div class="flag">${esc(opts.flag)}</div>` : ""}
      <a href="${watch(x.id)}" target="_blank" rel="noopener"><img src="${thumb(x.id)}" alt=""></a>
      <div class="r" style="color:${c}">${RUKN[x.r].name}</div>
      <h2 class="t">${esc(x.t)}</h2>
      <div class="m">${yearsOf(x)} · ${esc(x.p)} · ${viewsText(x.v)}</div>
      <div class="acts">
        <a class="go" href="${watch(x.id)}" target="_blank" rel="noopener">▶ YouTube’da ko‘rish</a>
        ${state.year !== mid ? `<button class="go2" data-goto="${mid}">⌖ Shu davr</button>` : ""}
      </div>
      ${opts.hint ? `<div class="hint2">${opts.hint}</div>` : ""}
    </div>`;
  }
  if (kind === "region") {
    return `<div class="pop">
      <div class="r" style="color:${x.color}">Hudud · ${esc(yearText(borderYear))}-yil xaritasi</div>
      <h2 class="t">${esc(x.name)}</h2>
      <div class="m">${x.sub ? esc(x.sub) + " tarkibida · " : ""}chegara aniqligi: ${PREC[x.prec] || "noma’lum"}</div>
    </div>`;
  }
  const t = TABS[kind];
  let meta = "", note = "";
  if (kind === "battles") meta = yearText(x.y);
  if (kind === "people") { meta = `${rangeText(x.y)}${x.o.length ? " · " + x.o.join(", ") : ""}`; note = "Xaritada: tug‘ilgan joyi"; }
  if (kind === "rulers") { meta = `${x.c} · ${rangeText(x.y)}`; note = "Xaritada: poytaxt"; }
  const yr = kind === "battles" ? x.y : null;
  return `<div class="pop">
    <div class="r" style="color:${t.color}">${KIND[kind].name}</div>
    <h2 class="t">${esc(x.n)}</h2>
    <div class="m">${esc(meta)}${note ? `<br>${note}` : ""}</div>
    ${yr != null && state.year !== yr ? `<div class="acts"><button class="go2" data-goto="${yr}">⌖ ${esc(yearText(yr))}-yilga o‘tish</button></div>` : ""}
  </div>`;
}

// ---------- Aloqador narsalar ----------
// Nuqta hudud ichidami (tashqi halqalar bo'yicha, ray casting)
function inRing(ring, lng, lat) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inRegion(r, [lat, lng]) {
  return r.main.some((l) => {
    const b = l.getBounds();
    if (!b.contains([lat, lng])) return false;
    const g = l.feature.geometry;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    return polys.some((p) => inRing(p[0], lng, lat));
  });
}
function relList(title, items, render) {
  if (!items.length) return "";
  return `<div class="rel"><div class="rel-h">${title}</div>${items.map(render).join("")}</div>`;
}
const relItem = (tab, x, sub) =>
  `<a data-item="${tab}:${esc(x.k)}"><span class="ic" style="--c:${TABS[tab].color}">${ICONS[tab]}</span><span>${esc(x.n)}<small>${esc(sub)}</small></span></a>`;
const relVideo = (v) => `<a data-video="${esc(v.id)}"><span class="ic" style="--c:${RUKN[v.r].color}">▶</span><span>${esc(v.t)}<small>${yearsOf(v)}</small></span></a>`;

function infoRelated(kind, x) {
  if (kind === "region") {
    const Y = state.year, [a, b] = winYears();
    const top = (arr) => arr.sort((p, q) => q.s - p.s).slice(0, 6);
    const rulers = top(DATA.rulers.filter((r) => r.y[0] <= Y && r.y[1] >= Y && inRegion(x, r.ll)));
    const battles = top(DATA.battles.filter((r) => r.y >= a && r.y <= b && inRegion(x, r.ll)));
    const people = top(DATA.people.filter((r) => r.y[0] <= Y && r.y[1] >= Y && inRegion(x, r.ll)));
    const vids = VIDEOS.filter((v) => v.y[0] <= Y + 60 && v.y[1] >= Y - 60 && inRegion(x, v.ll)).slice(0, 5);
    return relList("Shu yerdagi Alimov videolari", vids, relVideo) +
      relList(`Hukmdorlar (${yearText(Y)})`, rulers, (r) => relItem("rulers", r, `${r.c} · ${rangeText(r.y)}`)) +
      relList(`Janglar (${rangeText([a, b])})`, battles, (r) => relItem("battles", r, yearText(r.y))) +
      relList(`Shu yerda tug‘ilgan, ${yearText(Y)}-yilda yashagan`, people, (r) => relItem("people", r, rangeText(r.y)));
  }
  if (kind === "video") return "";
  // Shaxs/jang/hukmdorga oid Alimov videolari: avval to'liq ism, bo'lmasa eng uzun so'z (≥6 harf)
  const STOP = /^(battle|siege|first|second|third|great|emperor|king|queen|sultan|prince|saint)$/i;
  const low = (s) => s.toLowerCase();
  let vids = VIDEOS.filter((v) => low(v.t).includes(low(x.n)));
  if (!vids.length) {
    const key = x.n.split(/[\s,()]+/).filter((w) => w.length >= 6 && !STOP.test(w)).sort((p, q) => q.length - p.length)[0];
    if (key) vids = VIDEOS.filter((v) => low(v.t).includes(low(key)));
  }
  return relList("Alimov videolari", vids.slice(0, 4), relVideo);
}

// ---------- Vikipediya ----------
async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
// Wikidata ID -> { uz: "Sarlavha", ru: ..., en: ... }
async function linksFromQ(q) {
  const u = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${q}&props=sitelinks&sitefilter=uzwiki|ruwiki|enwiki&format=json&origin=*`;
  const j = await getJSON(u);
  const sl = (j.entities && j.entities[q] && j.entities[q].sitelinks) || {};
  const out = {};
  WIKI_LANGS.forEach((l) => { if (sl[l + "wiki"]) out[l] = sl[l + "wiki"].title; });
  return out;
}
// Matn bo'yicha qidirish: 5 ta natijadan so'rovga mosini, bir nechta bo'lsa eng mashhurini
// (Vikipediyaning eng ko'p tilida maqolasi borini) tanlaydi -> { title, q } yoki null.
// Masalan "Rasputin" -> Grigoriy Rasputin (Valentin Rasputin emas).
async function searchBest(lang, text) {
  const u = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(text)}&srlimit=5&srnamespace=0&format=json&origin=*`;
  const j = await getJSON(u);
  const titles = ((j.query && j.query.search) || []).map((h) => h.title)
    // "(raqs)", "(film)" kabi aniqlashtirilgan maqolalar — faqat so'rovda ham qavs bo'lsa
    .filter((t) => shareWord(t, text) && (!t.includes("(") || text.includes("(")));
  if (!titles.length) return null;
  const pp = await getJSON(`https://${lang}.wikipedia.org/w/api.php?action=query&titles=${titles.map(encodeURIComponent).join("%7C")}&redirects=1&prop=pageprops&ppprop=wikibase_item&format=json&origin=*`);
  const pages = Object.values((pp.query && pp.query.pages) || {}).filter((pg) => pg.pageprops && pg.pageprops.wikibase_item);
  if (!pages.length) return { title: titles[0], q: null, pop: 0 };
  const ids = pages.map((pg) => pg.pageprops.wikibase_item);
  const ent = await getJSON(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join("%7C")}&props=sitelinks&format=json&origin=*`);
  const pop = (q) => Object.keys((ent.entities && ent.entities[q] && ent.entities[q].sitelinks) || {}).length;
  pages.sort((a, b) => pop(b.pageprops.wikibase_item) - pop(a.pageprops.wikibase_item));
  const q = pages[0].pageprops.wikibase_item;
  return { title: pages[0].title, q, pop: pop(q) };
}
async function qFromTitle(lang, title) {
  const u = `https://${lang}.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&redirects=1&prop=pageprops&ppprop=wikibase_item&format=json&origin=*`;
  const j = await getJSON(u);
  const pages = Object.values((j.query && j.query.pages) || {});
  return pages[0] && pages[0].pageprops ? pages[0].pageprops.wikibase_item : null;
}
// O'zbekcha apostroflarni Vikipediyadagi ko'rinishga keltiramiz: o‘ -> oʻ
const uzNorm = (s) => s.replace(/([oOgG])[‘’'`ʼ]/g, "$1ʻ").replace(/[‘’'`]/g, "ʼ");
// Topilgan maqola so'rovga mosmi: muhim so'zlarning (≥4 harf, o'zak ~5 harf) kamida yarmi mos kelsin.
// Masalan "Dunyo tarixidagi eng boy odam" -> "Dunyo milliarderlari roʻyxati" (faqat "dunyo") qabul qilinmaydi.
function shareWord(a, b) {
  const words = (s) => new Set(uzNorm(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}ʻʼ]+/u).filter((w) => w.length >= 4).map((w) => w.slice(0, 5)));
  const A = words(a), B = words(b);
  const common = [...B].filter((w) => A.has(w)).length;
  // 1–2 so'zli so'rovda hamma so'z mos kelsin ("Katta oʻyin" -> "Oʻyin" emas)
  if (A.size <= 2) return common >= 1 && common >= Math.min(A.size, B.size) && B.size >= A.size;
  return common >= 1 && common >= Math.ceil(Math.min(A.size, B.size) / 2);
}

function wikiLinks(kind, x) {
  const key = kind + ":" + (x.q || x.id || x.name);
  if (wikiCache.has(key)) return wikiCache.get(key);
  let p;
  if (x.q || x.w) p = linksFromQ(x.q || x.w); // x.w — videos.js'da qo'lda berilgan Wikidata ID
  else if (kind === "region") {
    p = (async () => {
      const q = (await qFromTitle("en", x.name)) || ((await searchBest("en", x.name)) || {}).q;
      return q ? linksFromQ(q) : {};
    })();
  } else {
    // Video: sarlavhaning mavzu qismi (":" yoki "|" gacha/dan keyin) yoki joy nomi bo'yicha qidiramiz
    p = (async () => {
      // "|" dan keyingi qism odatda mavzuning o'zi (masalan "… | Mansa Musa") — avval o'shani sinaymiz
      const pipe = x.t.split("|").map((s) => s.trim());
      const parts = [...pipe.slice(1).reverse(), pipe[0]].flatMap((s) => s.split(/[:?]/)).map((s) => s.trim()).filter((s) => s.length >= 4);
      for (const text of [...parts, x.p]) {
        // O'zbekcha va inglizcha Vikipediyada birga qidiramiz, mashhurrog'ini olamiz
        // ("Rasputin" -> Grigoriy Rasputin; "Mansa Musa" o'zbekchada bo'lmasa ham topiladi)
        let failed = 0;
        const hits = await Promise.all([
          searchBest("uz", uzNorm(text)).then((h) => h && { ...h, lang: "uz" }).catch(() => { failed++; return null; }),
          searchBest("en", text).then((h) => h && { ...h, lang: "en" }).catch(() => { failed++; return null; }),
        ]);
        const hit = hits.filter(Boolean).sort((a, b) => b.pop - a.pop)[0];
        // Tarmoq xatosi (masalan 429) — "topilmadi" deb eslab qolmaymiz, keyinroq qayta urinadi
        if (!hit && failed === 2) throw new Error("network");
        if (!hit) continue;
        const links = hit.q ? await linksFromQ(hit.q) : {};
        links[hit.lang] = links[hit.lang] || hit.title;
        links.auto = true;
        return links;
      }
      return {};
    })();
  }
  p = p.catch((e) => { wikiCache.delete(key); throw e; });
  wikiCache.set(key, p);
  return p;
}
const summaryCache = new Map();
function wikiSummary(lang, title) {
  const key = lang + ":" + title;
  if (!summaryCache.has(key)) {
    summaryCache.set(key, getJSON(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`)
      .catch((e) => { summaryCache.delete(key); throw e; }));
  }
  return summaryCache.get(key);
}

// Tilni tanlaymiz: o'zbekcha maqola juda qisqa bo'lsa, keyingi tilga o'tamiz
async function showWiki(token, links, langs, want) {
  let lang = want && links[want] ? want : null, sum = null;
  if (!lang) {
    for (const l of langs) {
      try {
        const s = await wikiSummary(l, links[l]);
        if (!sum) { sum = s; lang = l; }
        if (s.extract && s.extract.length >= 120) { sum = s; lang = l; break; }
      } catch (e) { /* keyingi til */ }
    }
  } else {
    try { sum = await wikiSummary(lang, links[lang]); } catch (e) { sum = null; }
  }
  if (token !== infoToken) return;
  const box = $("wikiBox");
  if (!sum) { box.innerHTML = `<div class="wiki-load">Maqolani yuklab bo‘lmadi.</div>`; return; }
  const url = (sum.content_urls && sum.content_urls.desktop && sum.content_urls.desktop.page) || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(links[lang])}`;
  const img = sum.thumbnail && sum.thumbnail.source;
  box.innerHTML = `
    <div class="wiki-h">
      <span class="wiki-logo">W</span> Vikipediya
      <span class="wiki-langs">${langs.map((l) => `<button data-wlang="${l}" class="${l === lang ? "on" : ""}" title="${LANG_NAME[l]}">${l.toUpperCase()}</button>`).join("")}</span>
    </div>
    ${links.auto ? `<div class="wiki-note">Mavzuga mos maqola avtomatik topildi</div>` : ""}
    ${img ? `<img class="wiki-img" src="${esc(img)}" alt="">` : ""}
    <div class="wiki-title">${esc(sum.title || links[lang])}</div>
    ${sum.description ? `<div class="wiki-desc">${esc(sum.description)}</div>` : ""}
    <p class="wiki-text">${esc(sum.extract || "Qisqa mazmun yo‘q.")}</p>
    <a class="go wiki" href="${esc(url)}" target="_blank" rel="noopener">To‘liq o‘qish ↗</a>
    <div class="wiki-lic">Matn: Vikipediya, CC BY-SA 4.0</div>`;
  box.querySelectorAll("[data-wlang]").forEach((b) => (b.onclick = () => {
    box.querySelector(".wiki-text").style.opacity = 0.4;
    showWiki(token, links, langs, b.dataset.wlang);
  }));
}
function wikiEmpty(kind, x) {
  const name = kind === "video" ? x.t.split(/[:|?]/)[0] : kind === "region" ? x.name : x.n;
  return `<div class="wiki-load">Vikipediyada mos maqola topilmadi.
    <a href="https://uz.wikipedia.org/w/index.php?search=${encodeURIComponent(name)}" target="_blank" rel="noopener">Qidirib ko‘rish ↗</a></div>`;
}
