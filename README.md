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

### Vizual (istinad şəkillərinə uyğun)
- **İzometrik (2:1) zindan renderi** — döşəmə almaz plitələri, həcmli daş divar blokları
  (iki yan üz + üst qapaq, kəskin künc kölgələri), divarların üzərində real daş hörgü fakturası.
- **Pəncərədən kənar qaranlıq** — zindanın ətrafı tam qara boşluqdur və orada **nəhəng qara
  quşlar** qanad çalıb gözləyir; yalnız qırmızı gözləri parıldayır (istinad şəkillərindəki kimi).
- **Fənər işığı**: 3 qatlı yumşaq konus (halo + əsas şüa + isti nüvə), baş lampası halosu,
  titrəyən alov, məsafə ilə sönən işıq, havada üzən toz zərrələri, linza parıltısı.
- **Okklyuziya**: oyunçunun qarşısındakı divar yarışəffaf olur və oyunçu heç vaxt divar
  arxasında itmir.
- Dərinliyə görə sıralanmış (painter's algorithm) divar/obyekt/aktyor renderi.
- Kölgələr, rim-light, brazyer işığı, qapı işığı, sandıq parıltısı, qızıl qığılcımları.

### Oyun mexanikaları
- Sonsuz avtomatik generasiya olunan labirint (recursive backtracker + otaqlar + əlavə qapılar),
  hər mərhələdə daha böyük. Növbəti labirint əvvəlcədən hazırlanır — keçid ani olur.
- **Oyunçu sürəti azaldılıb**: hər addım 205 ms (əvvəl 130 ms) — addımlar ağır və oxunaqlıdır.
- **Üç fərqli düşmən arxetipi, hər birinin özünə xas hərəkəti var** (oyunçunu kopyalamır):
  - **İzləyici (stalker)** — yol tapır (BFS), yalnız maneəsiz xətti görəndə təqib edir;
    oyunçunu 1 hücrə məsafədə saxlayır, qaçmağa imkan verir.
  - **Qoxu alan (prowler)** — divar arxasından da hiss edir, amma yalnız öz yuvası ətrafında
    patrul edir; təqib məsafəsi qısadır.
  - **Hücumçu (charger)** — düz xəttdə oyunçunu görəndə dayanıb "windup" edir, sonra 6 hücrə
    şarj edir, divara çırpılıb `rest` vəziyyətinə düşür.
- **Düşmən davranış vəziyyətləri**: idle → patrol → search (son görülən nöqtə) → hunt →
  dazzle/retreat (fənər işığından qorxur) → windup → dash → rest → strike.
- **Ədalətli döyüş**: düşmən oyunçunun hücrəsinə girmir (lunge edir), yalnız qarşıdan vurur,
  3 saniyə hücum soyutması, 2.1 s toxunulmazlıq, zərbədən sonra geri sıçrayır.
- Təqib sürəti oyunçu sürətindən aşağıdır — düz dəhlizdə qaçmaq həmişə mümkündür.
- **Batareya mexaniki**: fənər enerjisi azalır, işıq radiusu kiçilir, HUD-da batareya ikonu;
  batareya yığılır. Fənər söndükdə qaranlıq qalır.
- **Sandıqlar**: qızıl açar sandığı + bonus sandıqlar (qızıl/batareya/can). `E` ilə açılır.
- **Tələlər**: tikan tələləri — basdıqda 2.6 s işə düşür, tikanlar görünür, sonra geri çəkilir.
- **Toplanan əşyalar**: batareya, qızıl kisəsi, can iksiri (üzən animasiya + parıltı).
- Kompas: açar tapıldıqda çıxışın istiqamətini göstərir.
- Səs: Web Audio ilə prosedural effektlər (açar, sikkə, zərbə, tikan, hürüş, qapı, şarj).
- Klaviatura (WASD + oxlar, kiril hərfləri də) + mobil toxunma D-pad.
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

## Balans qeydləri
- Oyunçu addımı: **205 ms**, təqib edən quş: **268–330 ms** → oyunçu həmişə sürətlidir.
- Batareya sərfi: yerimə zamanı ~0.00275%/ms, duranda ~0.0014%/ms (≈ 2 dəqiqə tam enerji).
- Can: 3 ürək, zərbə = 1 ürək, 2.1 s gigiyena pəncərəsi.

## Fayl strukturu
```
index.html          # bütün ekranlar (menyu / oyun / fasilə / keçid / oyun sonu)
styles.css          # UI, HUD, ekranlar, responsiv, toxunma D-pad
game.js             # izometrik render, işıq/oklüziya, labirint gen, düşmən AI, sandıqlar, səs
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
- **Son yenilənmə**: 2026-12-12 (izometrik yenidənqurma, 3 növ düşmən AI, balans)
