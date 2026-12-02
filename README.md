# Tarix xaritasi

[@Alimoff](https://www.youtube.com/@Alimoff) YouTube kanalidagi videolar xaritada va vaqt chizig'ida.
**Muxlislar loyihasi — rasmiy emas.**

Sayt: https://ruslandefault.github.io/Alimov/

## Imkoniyatlar
- Har bir video xaritada o'z joyida; doiracha kattaligi — ko'rishlar soni
- Vaqt chizig'ida davrni sichqoncha bilan tanlash yoki yillarni qo'lda kiritish
- "▶ Tarix bo'ylab sayohat" — davr o'zi suriladi, videolar kartalari ochiladi
- Rukn, davr, qidiruv va saralash bo'yicha filtrlar
- Sahifa ochilganda "Yangi video" yoki "Kun videosi" kartasi

## Yangi video qo'shish
`videos.js` faylining boshiga bitta qator qo'shing (maydonlar fayl boshida tushuntirilgan)
va unga yuklangan sanani yozing, masalan `d: "2026-12-09"`.
`a: 1` belgisi bor videolarning yili/joyi taxminiy — tekshirib, belgini olib tashlang.

## Lokal ishga tushirish
```
python -m http.server 8765
```
so'ng brauzerda http://localhost:8765 ni oching.
