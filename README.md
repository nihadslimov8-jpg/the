# SON ZONA — Zombi Dalğaları & Battle Royale

**SON ZONA**, brauzerdə işləyən izometrik sağ qalma oyunudur: sonu gəlməyən zombi
dalğaları, battle royale xəritəsi, fırtına halqası, mağaza və ko-op labirint rejimi.
Build addımı yoxdur — saf HTML/CSS/JS + canvas.

## Rejimlər
- **ZOMBİ DALĞALARI** (əsas rejim) — battle royale xəritəsində sonsuz dalğalar.
  Hər dalğa daha çox, daha güclü və daha sürətli zombi gətirir (4 arxetip:
  Mədənçi, Çürük, Zirehli, Toksik). Hər 5-ci dalğada **NƏHƏNG** zomib, hər
  10-cu dalğada hord başçısı gəlir. Dalğa bitəndə qismən can bərpası, güllə və
  qızıl verilir. Ölüm → dalğa sayı, öldürmə sayı və qızıl ödülü.
- **BATTLE ROYALE** — 11 bot + sən. Halqa daralır, son sağ qalan qazanır.
- **LABİRİNT** — açar tap, çıxışa çat (tək və ya ko-op otaq kodu ilə).

## Yeni xüsusiyyətlər
- **Tam ekran lobby** — PUBG/Free Fire üslubunda 3 sütunlu lobbi: onlayn otaqlar,
  personaj səhnəsi, qaydalar/idarəetmə. Səhifə heç vaxt scroll olunur (lobby
  `grid-template-rows: auto 1fr auto` + `overflow: hidden`).
- **Yeni loqo** — kəskin SVG, "SON ZONA" metal qradient + biohazard nişanı.
- **Musiqi** — prosessual Web Audio skoru (menyu və döyüş üçün iki mood): bas,
  arpej, pad və perkussiya; fayl yükləmə yoxdur. ♫ / M düyməsi ilə idarə olunur.
- **Fırtına halqası**: 6 fazalı daralma, fazaya görə artan ziyan, HUD taymeri.
- **Airdrop, botlar, POI-lər, mağaza** (4 görünüş, 7 silah, 4 perk), `localStorage`.
- **Yeni zombi/silah/prop atlasları** `tools/build_assets.py` ilə xam
  vərəqlərdən avtomatik kəsilir (fon silinir, hücrəyə mərkəzləşdirilir).

## URL-lər
- Layihə: https://github.com/nihadslimov8-jpg/the
- Statik hostinq: Render / GitHub Pages / Cloudflare Pages (build tələb etmir)

## Fayl strukturu
```
index.html            bütün ekranlar (tam ekran lobby, mağaza, fasilə, nəticə)
styles.css            görünüş (lobbi grid, HUD, mağaza)
game.js               oyun məntiqi: arena, zombi dalğaları, halqa, musiqi, render
net.js                MQTT üzərindən multiplayer
tools/build_assets.py sprite vərəqlərini atlasa çevirir
assets/               atlaslar (zombies.png, z_items.png, z_props.png, br_*.png)
assets/raw/           xam AI vərəqləri (build_assets.py üçün giriş)
```

## İdarəetmə
| Düymə | Əməliyyat |
|---|---|
| WASD / oxlar | hərəkət |
| Space | vur / at |
| E | sandıq aç |
| Q / 1-5 | silah dəyiş |
| M / ♫ | musiqi |
| Esc | fasilə |

## Test
`index.html?selftest=1` → konsolda `SELFTEST …` nəticəsi.
`?autostart=zombie` birbaşa zombi rejimini, `?autostart=arena` BR-i başladır.
`?debug=1` → `window.__ember` (state, zombies, spawnZombie, teleport…).

## Texnologiya
Canvas 2D, izometrik proyeksiya (HW=64, HH=32), seeded RNG, BFS keçid yoxlaması,
prosessual Web Audio (səs + musiqi), `localStorage` profil. Backend yoxdur.
