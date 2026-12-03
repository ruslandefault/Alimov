"use strict";
// =====================================================================
//  Qo'llanma: birinchi kirishda ochiladi, keyin tepadagi "?" tugmasi bilan.
//  Videolar saytning o'zidan yozilgan: tools/record_guide.mjs (media/guide/*.webm)
// =====================================================================
const GUIDE_KEY = "tarixXaritasi.guideSeen";
const GUIDE = [
  {
    v: "vaqt", h: "Tarix bo‘ylab suring",
    p: "Pastdagi vaqt chizig‘ini suring — xarita o‘sha yildagi davlat va imperiyalar chegaralarini ko‘rsatadi. ◀ ▶ tugmalari yoki klaviaturadagi ← → bilan bir yilga yuring.",
  },
  {
    v: "bolimlar", h: "Bo‘limlar",
    p: "Tepadagi panelda Alimov videolari, hududlar, hukmdorlar, shaxslar va janglar bor. Har biri tanlangan yilga mos ma’lumotni xaritada ko‘rsatadi.",
  },
  {
    v: "vikipediya", h: "Bosing va bilib oling",
    p: "Davlat, video yoki shaxsni bosing: o‘ng tomonda Vikipediyadan maqola, unga aloqador videolar, hukmdorlar va janglar ochiladi.",
  },
  {
    v: "globus", h: "Globus rejimi",
    p: "«🌐 Globus» tugmasi xaritani 3D globusga aylantiradi: sichqoncha bilan aylantiring, g‘ildirak bilan yaqinlashtiring, nuqtalarni bosing.",
  },
  {
    v: "videolar", h: "Alimov videolari",
    p: "Chap tomonda kanal videolari: qidiring, ro‘yxatdan tanlang yoki «▶ Tarix bo‘ylab sayohat»ni bosing. Bu qo‘llanma doim tepadagi «?» tugmasida.",
  },
];

const guideEl = document.createElement("div");
guideEl.className = "guide";
guideEl.hidden = true;
guideEl.innerHTML = `
  <div class="guide-card" role="dialog" aria-modal="true" aria-labelledby="guideH">
    <button class="guide-x" aria-label="Yopish" title="Yopish (Esc)">✕</button>
    <div class="guide-media">
      <video muted loop playsinline autoplay preload="auto" disablepictureinpicture></video>
    </div>
    <h2 id="guideH"></h2>
    <p class="guide-p"></p>
    <div class="guide-foot">
      <div class="guide-dots" role="tablist"></div>
      <div class="guide-nav">
        <button class="guide-prev" aria-label="Oldingi">‹</button>
        <button class="guide-next" aria-label="Keyingi">›</button>
      </div>
    </div>
  </div>`;
document.body.appendChild(guideEl);

const gq = (s) => guideEl.querySelector(s);
const guideVideo = gq("video");
let guideAt = 0, guideBack = null;

GUIDE.forEach((s, i) => {
  const d = document.createElement("button");
  d.setAttribute("role", "tab");
  d.setAttribute("aria-label", `${i + 1}. ${s.h}`);
  d.onclick = () => guideShow(i);
  gq(".guide-dots").appendChild(d);
});

function guideShow(i) {
  guideAt = clamp(i, 0, GUIDE.length - 1);
  const s = GUIDE[guideAt], last = guideAt === GUIDE.length - 1;
  const card = gq(".guide-card");
  card.classList.remove("swap"); void card.offsetWidth; card.classList.add("swap"); // yumshoq almashish
  gq("#guideH").textContent = s.h;
  gq(".guide-p").textContent = s.p;
  guideVideo.poster = `media/guide/${s.v}.jpg`;
  guideVideo.src = `media/guide/${s.v}.webm`;
  guideVideo.play().catch(() => {}); // avtomatik o'ynatish taqiqlangan bo'lsa — muqova ko'rinib turadi
  gq(".guide-dots").querySelectorAll("button").forEach((d, k) => {
    d.classList.toggle("on", k === guideAt);
    d.setAttribute("aria-selected", k === guideAt);
  });
  gq(".guide-prev").hidden = guideAt === 0;
  const next = gq(".guide-next");
  next.textContent = last ? "Boshlash" : "›";
  next.classList.toggle("wide", last);
  next.setAttribute("aria-label", last ? "Qo‘llanmani yopish va boshlash" : "Keyingi");
  // Keyingi videoni oldindan yuklab qo'yamiz
  if (!last) { const pre = new Image(); pre.src = `media/guide/${GUIDE[guideAt + 1].v}.jpg`; }
}
function openGuide(i = 0, auto = false) {
  track(auto ? "qollanma/avto" : "qollanma/tugma", auto ? "Qo‘llanma: birinchi kirish" : "Qo‘llanma: ? tugmasi");
  guideBack = document.activeElement;
  guideEl.hidden = false;
  document.body.classList.add("guide-open");
  try { localStorage.setItem(GUIDE_KEY, "1"); } catch (e) { /* yopiq bo'lsa — har safar chiqaveradi */ }
  guideShow(i);
  gq(".guide-next").focus();
}
function closeGuide() {
  guideEl.hidden = true;
  document.body.classList.remove("guide-open");
  guideVideo.pause();
  guideVideo.removeAttribute("src"); guideVideo.load(); // yopilganda yuklashni to'xtatamiz
  if (guideBack && guideBack.focus) guideBack.focus();
}

gq(".guide-x").onclick = closeGuide;
gq(".guide-prev").onclick = () => guideShow(guideAt - 1);
gq(".guide-next").onclick = () => {
  if (guideAt < GUIDE.length - 1) return guideShow(guideAt + 1);
  track("qollanma/tugatildi", "Qo‘llanma oxirigacha ko‘rildi");
  closeGuide();
};
guideEl.addEventListener("click", (e) => { if (e.target === guideEl) closeGuide(); });
// Oyna ochiq bo'lganda klaviatura faqat qo'llanmaga tegishli (vaqt chizig'i yilni surmasin)
window.addEventListener("keydown", (e) => {
  if (guideEl.hidden) return;
  if (e.key === "Escape") closeGuide();
  else if (e.key === "ArrowRight") guideShow(guideAt + 1);
  else if (e.key === "ArrowLeft") guideShow(guideAt - 1);
  else if (e.key === "Tab") {
    // Fokus oynadan chiqib ketmasin
    const f = [...guideEl.querySelectorAll("button")].filter((b) => !b.hidden);
    const i = f.indexOf(document.activeElement);
    f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
  } else return;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);
// Telefonda barmoq bilan surish
let guideX0 = null;
gq(".guide-media").addEventListener("pointerdown", (e) => (guideX0 = e.clientX));
gq(".guide-media").addEventListener("pointerup", (e) => {
  if (guideX0 == null) return;
  const dx = e.clientX - guideX0; guideX0 = null;
  if (Math.abs(dx) > 40) guideShow(guideAt + (dx < 0 ? 1 : -1));
});

$("helpBtn").onclick = () => openGuide(0, false);

// Birinchi kirishda
let guideSeen = false;
try { guideSeen = !!localStorage.getItem(GUIDE_KEY); } catch (e) { /* */ }
if (!guideSeen) setTimeout(() => openGuide(0, true), 700);
