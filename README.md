# Ember Labyrinth

Qaranlıq zindanda keçən, tam **statik** (backend-siz) labirint oyunu. Render.com **Static Site**
üzərində əlavə konfiqurasiya olmadan işləyir.

## Layihə
- **Ad**: Ember Labyrinth
- **Məqsəd**: Başlanğıcdan başlayıb qızıl açarı tapmaq və labirintin çıxış qapısına çatmaq.
- **Texnologiya**: HTML + CSS + JavaScript (Canvas 2D). Heç bir framework, build addımı,
  Node.js server, API, WebSocket və ya backend yoxdur.

## İşləyən funksiyalar
- Sonsuz sayda avtomatik generasiya olunan labirint (recursive backtracker + əlavə keçidlər).
- Hər mərhələdə **növbəti labirint əvvəlcədən hazırlanır** — mərhələ keçidi ani olur.
- Məşəl işığı: istiqamətə baxan konus + ətraf işıq, titrəyən alov, qaranlıq örtüyü.
- Düşmənlər (canavar / hörümçək / xəyal) sərbəst gəzir, yaxınlaşdıqda təqib edir; qaranlıqda
  gözləri görünür.
- Can sistemi (3 ürək), toxunulmazlıq müddəti, ekran silkələnməsi.
- Qızıl açar toplanır → çıxış qapısı açılır → kompas çıxışı göstərir.
- Mərhələ keçəndə labirint böyüyür və düşmən sayı artır.
- Səs: Web Audio ilə prosedural effektlər (fayl tələb etmir), M düyməsi ilə aç/bağla.
- Klaviatura + mobil toxunma idarəsi.
- **URL heç vaxt dəyişmir** — bütün ekranlar (menyu, fasilə, keçid, oyun sonu) eyni səhifədə
  overlay kimi göstərilir; heç bir naviqasiya/router yoxdur.

## İdarəetmə
| Hərəkət | Düymələr |
|---|---|
| İrəli | `W` / `↑` |
| Geri | `S` / `↓` |
| Sola | `A` / `←` |
| Sağa | `D` / `→` |
| Fasilə | `Esc` |
| Səs | `M` |
| Mərhələni yenidən | `R` |

## Fayl strukturu
```
index.html          # bütün ekranlar (menyu / oyun / fasilə / keçid / oyun sonu)
styles.css          # UI, HUD, ekranlar, responsiv
game.js             # labirint generasiyası, render, işıq, düşmən AI, səs
assets/tiles.png    # 9x5 tile atlası (96px hücrə)
assets/player.png   # 4 istiqamət x 6 kadr (96px hücrə)
assets/monsters.png # 3 düşmən tipi x 3 kadr (96px hücrə)
assets/items.png    # açar, qapı, portal, dekor (96px hücrə)
assets/items.json   # item atlas koordinatları
```

## Render.com-da deploy
1. Repo-nu Render-ə qoşun → **New → Static Site**.
2. **Publish Directory**: `.` (repo kökü) — build command boş qalır.
3. Deploy. Custom Domain + HTTPS avtomatik işləyir (statik hosting).

`render.yaml` faylı da əlavə olunub (infrastructure-as-code ilə avtomatik tanınır).

## Deploy statusu
- **Platform**: Render Static Site (backend yoxdur)
- **Status**: ✅ Hazır
- **Son yenilənmə**: 2026-12-12
