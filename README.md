# Ember Labyrinth — Zindan Labirinti

Qaranlıq zindanda keçən, tam **statik** (backend-siz) piksel-labirint oyunu. Bütün qrafika
istifadəçinin təqdim etdiyi sprite sheet-lərdən kəsilmiş real piksel-art atlaslarıdır.

## Layihə
- **Ad**: Ember Labyrinth
- **Məqsəd**: Fənər batareyası bitməzdən əvvəl sandıqdan qızıl açarı tap, qara quşlardan qaç
  və çıxış qapısına çat.
- **Texnologiya**: HTML + CSS + JavaScript (Canvas 2D). Framework, build addımı, Node.js server,
  API, WebSocket və backend yoxdur.

## İşləyən funksiyalar
- Sonsuz avtomatik generasiya olunan labirint (recursive backtracker + əlavə keçidlər), hər
  mərhələdə daha böyük.
- Növbəti labirint əvvəlcədən hazırlanır — keçid ani olur.
- **Real piksel-art atlazları** (tiles, player, monsters, props, items, traps, ui) — hamısı
  verilmiş sprite sheet-lərdən avtomatik kəsilmiş, fon və yanlış işıq haloları təmizlənmiş.
- **Fənər işığı sistemi**: istiqamətə baxan konus + baş lampası halosu, titrəyən alov effekti,
  multiply qaranlıq maskası, ikinci pəncərədə (light canvas) hesablanır.
- **Batareya mexaniki**: fənər enerjisi tədricən azalır, işıq radiusu kiçilir, HUD-da batareya
  ikonu (full/mid/low/dead) göstərilir; batareya yığılır.
- **Qara quş (raven) düşmənləri**: 4 animasiya halı (idle / chase / attack / death), təqib AI,
  qaranlıqda gözləri parlayır.
- **Sandıqlar**: qızıl açar sandığı + bonus sandıqlar (qızıl/batareya/can). `E` ilə açılır,
  yaxınlıqda avtomatik işarə çıxır.
- **Tələlər**: tikan tələləri (təkrar işləyir), can sistemi, toxunulmazlıq, ekran silkələnməsi,
  qırmızı işıq flaşı.
- **Toplanan əşyalar**: batareya, qızıl sikkə, can iksiri.
- **Dekorativ props**: barrel, sandıq, sütun, heykəl, brazyer (real işıq verir), kəllə, sümük,
  hörümçək toru, mamır, su gölməçəsi.
- Kompas: açar tapıldıqda çıxışın istiqamətini göstərir.
- Səs: Web Audio ilə prosedural effektlər. `M` ilə aç/bağla.
- Klaviatura + mobil toxunma D-pad (E düyməsi ilə birlikdə).
- **URL heç vaxt dəyişmir** — bütün ekranlar overlay-dir, router yoxdur.

## İdarəetmə
| Hərəkət | Düymələr |
|---|---|
| İrəli | `W` / `↑` |
| Geri | `S` / `↓` |
| Sola | `A` / `←` |
| Sağa | `D` / `→` |
| Sandıq aç | `E` / `Enter` |
| Fasilə | `Esc` |
| Səs | `M` |
| Mərhələni yenidən | `R` |

## Fayl strukturu
```
index.html          # bütün ekranlar (menyu / oyun / fasilə / keçid / oyun sonu)
styles.css          # UI, HUD, ekranlar, responsiv, toxunma D-pad
game.js             # labirint generasiyası, render, işıq/batareya, düşmən AI, sandıqlar, səs
assets/tiles.png    # döşəmə + divar + qapılar (128px hücrə, 8x3)
assets/traps.png    # tikan / quyu / qaz tələləri (8x1)
assets/props.png    # dekor props (8x4)
assets/items.png    # açar, sandıq, batareya, iksir, kompas, sikkə (8x3)
assets/player.png   # 4 istiqamət x 6 kadr (128px hücrə, 6x4)
assets/monsters.png # qara quş: idle/chase/attack/death x 4 kadr (4x4)
assets/ui.png       # HUD ikonları: ürək, batareya, açar, slot, kompas (64px hücrə, 8x3)
assets/atlas.json   # atlas ölçüləri
tools/              # sprite sheet-lərdən atlasları yenidən quran Python skriptləri
```

### Qrafikanı yenidən qurmaq
Sprite sheet-lər `tools/sheets/` içindədir; atlasları yenidən yığmaq üçün:
```bash
python3 tools/slice_sheets.py walls miner raven items1 traps props items2 ui
python3 tools/pack.py
```

## Render.com-da deploy
1. Repo-nu Render-ə qoşun → **New → Static Site**.
2. **Publish Directory**: `.` (repo kökü) — build command boş qalır.
3. Deploy. HTTPS avtomatik işləyir.

`render.yaml` faylı da əlavə olunub (infrastructure-as-code).

## Deploy statusu
- **Platform**: Render Static Site (backend yoxdur) / istənilən statik host
- **Status**: ✅ Hazır
- **Son yenilənmə**: 2026-12-12
