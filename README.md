# Tarix xaritasi

[@Alimoff](https://www.youtube.com/@Alimoff) YouTube kanalidagi videolar xaritada va vaqt chizig'ida —
o'sha davr davlat chegaralari, hukmdorlar, shaxslar va janglar bilan birga.
**Muxlislar loyihasi — rasmiy emas.**

Sayt: https://ruslandefault.github.io/Alimov/

## Bo'limlar
- **Alimov** — kanal videolari (doiracha kattaligi — ko'rishlar soni), rukn va saralash filtrlari, "Kun videosi"
- **Hududlar** — tanlangan yildagi davlat va xalqlar chegaralari (xaritada nomlari bilan)
- **Hukmdorlar** — shu yilda hukmronlik qilganlar (poytaxtda)
- **Shaxslar** — shu yilda yashagan mashhur shaxslar (tug'ilgan joyida)
- **Janglar** — tanlangan yil atrofidagi janglar

Xaritaning chap yuqori burchagida **🗺 Xarita / 🌐 Globus** almashtirgichi bor: globus rejimida
(globe.gl, faqat bosilganda yuklanadi) xuddi shu chegaralar, nomlar va belgilar 3D globusda ko'rinadi —
sichqoncha bilan aylantiring, g'ildirak bilan yaqinlashtiring. Havola `&g=1` bilan globusda ochiladi.

Sahifaga birinchi kirganda **qo'llanma** oynasi chiqadi (qisqa videolar bilan); keyin uni tepadagi
**?** tugmasi bilan istalgan payt ochish mumkin.

Pastdagi vaqt chizig'ida yilni suring, ◀ ▶ (yoki klaviaturada ← →, Shift bilan 10 yil) bilan bir yilga
yuring, yoki yilni pufakchaga yozing (miloddan avvalgi uchun `-300`). "▶ Tarix bo'ylab sayohat" yillarni
o'zi suradi. Manzil satri joriy holatni saqlaydi (`#t=battles&y=1355&v=…`) — havolani ulashish mumkin.

## Fayllar
- `index.html`, `css/style.css`, `js/app.js` — sayt
- `videos.js` — videolar ro'yxati (qo'lda to'ldiriladi)
- `data/rulers.js`, `data/people.js`, `data/battles.js` — Wikidata'dan yaratilgan, qo'lda tahrirlamang
- `tools/fetch_wikidata.py` — shu fayllarni qayta yaratadi
- `js/guide.js`, `media/guide/` — qo'llanma oynasi va uning videolari
- `tools/record_guide.mjs` — qo'llanma videolarini saytning o'zidan qayta yozib oladi

## Qo'llanma videolarini yangilash
Sayt ko'rinishi o'zgarsa, videolarni qayta yozing (Node 22+ va Google Chrome kerak, hech narsa yuklab olinmaydi):
```
node tools/record_guide.mjs            # hammasi
node tools/record_guide.mjs globus     # faqat bittasi: vaqt, bolimlar, vikipediya, globus, videolar
```
Chrome ko'rinmas rejimda saytni ochadi, sichqoncha harakatlarini bajaradi va `media/guide/*.webm`
(+ muqova `*.jpg`) fayllarini yozadi. Matnlar `js/guide.js` ichida.

## Yangi video qo'shish
`videos.js` faylining boshiga bitta qator qo'shing (maydonlar fayl boshida tushuntirilgan)
va unga yuklangan sanani yozing, masalan `d: "2026-12-09"`.
`a: 1` belgisi bor videolarning yili/joyi taxminiy — tekshirib, belgini olib tashlang.

## Hukmdorlar, shaxslar, janglar ro'yxatini yangilash
```
python tools/fetch_wikidata.py
```
Bir necha soniyada QLever (Wikidata nusxasi) orqali yangilaydi. U ishlamasa: `python tools/fetch_wikidata.py --wdqs`.

## Manbalar va litsenziyalar
- Chegaralar: [historical-basemaps](https://github.com/aourednik/historical-basemaps) (A. Ourednik, GPL-3.0) — sahifa ochilganda jsDelivr orqali yuklanadi.
  Har yil uchun emas, mavjud yillar uchun (masalan 1300, 1400, 1492…): eng yaqin oldingi xarita ko'rsatiladi.
- Hukmdorlar, shaxslar, janglar: [Wikidata](https://www.wikidata.org) (CC0)
- Relyef xaritasi: Esri World Physical Map

## Lokal ishga tushirish
```
python -m http.server 8765
```
so'ng brauzerda http://localhost:8765 ni oching.
