"use strict";
// =====================================================================
//  Analitika: GoatCounter (cookie'siz). Statistika: https://ruslanpm.goatcounter.com
//  Sahifa ko'rishlarini count.js o'zi sanaydi; bu yerda saytdagi muhim harakatlar
//  "hodisa" sifatida yuboriladi. localhost'da GoatCounter hech narsa sanamaydi.
// =====================================================================
function track(name, title) {
  try {
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: name, title: title || name, event: true });
  } catch (e) { /* analitika ishlamasa ham sayt ishlayveradi */ }
}

// Tashqi havolalar: YouTube va Vikipediya
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("a[href]");
  if (!a) return;
  const href = a.href;
  const yt = href.match(/youtube\.com\/watch\?v=([\w-]+)/);
  if (yt) {
    const v = typeof VIDEOS !== "undefined" && VIDEOS.find((x) => x.id === yt[1]);
    track("youtube/" + yt[1], v ? v.t : "YouTube");
  } else if (/wikipedia\.org\/w\/index\.php\?search=/.test(href)) track("vikipediya/qidirish", "Vikipediyada qidirish");
  else if (/wikipedia\.org\//.test(href)) track("vikipediya/toliq", "Vikipediya: to‘liq o‘qish");
}, true);
