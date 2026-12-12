# SON ZONA — 2D izometrik Battle Royale

**SON ZONA**, brauzerdə işləyən izometrik döyüş oyunudur: daralan fırtına halqası,
12 oyunçulu səhra döyüşü, mağaza, ko-op labirint rejimi. Build addımı yoxdur —
saf HTML/CSS/JS + canvas.

## Rejimlər
- **OYNA (Battle Royale)** — 11 bot + sən. Halqa daralır, kənarda qalan can itirir və sonunda ölür.
  Son sağ qalan qazanır. Airdrop, zireh, silah sandıqları, kill feed, yer (placement) və qızıl ödülü.
- **TƏK MƏŞQ** — dalğalarla gələn sürüyə qarşı sağ qalma.
- **LABİRİNT** — açar tap, çıxışa çat (tək və ya ko-op otaq kodu ilə).

## Yeni xüsusiyyətlər
- **Fırtına halqası**: 6 fazalı daralma, fazaya görə artan ziyan (1.4 → 13 HP/s),
  növbəti halqanın önizləməsi, dünya üzərində bənövşəyi divar + minimap halqası, HUD taymeri.
- **Airdrop**: parachute ilə düşən hərbi sandıq, 34–46 saniyədə bir, legendary silah şansı.
- **Botlar**: 11 rəqib — halqaya doğru hərəkət edir, məsafədə atəş açır, fırtınada ölür.
- **POI-lər**: hərbi düşərgə (qüllə, çadır, sandbag, tonqal), kolizey xarabalığı, kənd,
  qala xarabalıqları, göl + taxta körpü, ağac/qaya örtüyü.
- **Mağaza**: qızılla 4 görünüş (Madənçi/Kimyagər/Ovçu/Hərbçi), 7 başlanğıc silahı,
  4 perk (Davamlı +25 HP, Çevik +12% sürət, Quldur +30% qızıl, Sanitar +60% dərman).
  `localStorage` (`sonzona.save.v1`) ilə saxlanılır.
- **Yeni açılış ekranı**: oyun loqosu, canlı personaj önizləməsi (əlində silah, fənər işığı),
  qızıl balansı, böyük **OYNA** düyməsi, rejim düymələri.

## URL-lər
- Layihə: https://github.com/nihadslimov8-jpg/the
- Statik hostinq: Render / GitHub Pages / Cloudflare Pages (build tələb etmir)

## Fayl strukturu
```
index.html        bütün ekranlar (start, mağaza, fasilə, nəticə)
styles.css        görünüş (start səhnəsi, mağaza, halqa HUD)
game.js           oyun məntiqi: arena, halqa, botlar, airdrop, mağaza, render
net.js            MQTT üzərindən multiplayer
assets/           atlaslar (br_*.png yeni 128px dəstlər, logo.png, favicon.png)
```

## İdarəetmə
| Düymə | Əməliyyat |
|---|---|
| WASD / oxlar | hərəkət |
| Space | vur / at |
| E | sandıq aç |
| Q / 1-5 | silah dəyiş |
| M | səs |
| Esc | fasilə |

## Test
`index.html?debug=1&selftest=1` → konsolda `SELFTEST …` nəticəsi.
`?autostart=arena` birbaşa BR-i başladır.

## Texnologiya
Canvas 2D, izometrik proyeksiya (HW=64, HH=32), seeded RNG, BFS keçid yoxlaması,
Web Audio sintez səslər, `localStorage` profil. Backend yoxdur.
