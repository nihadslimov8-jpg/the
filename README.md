# XARABALAR — Labirint və Səhra Döyüşü

Statik (backend-siz) izometrik oyun. İki rejim var: **labirint ko-op** (qaranlıq zindanda
açar tapıb çıxışa çatmaq) və **açıq səhra döyüşü / Battle Royale** (böyük səhrada silah yığ,
oyunçularla və gələn sürü ilə vuruş, son sağ qalan qazanır).

## Layihə
- **Ad**: XARABALAR
- **Məqsəd**: Yığcam, sürətli, brauzerdə açılan izometrik döyüş oyunu — tək, ko-op və onlayn.
- **Texnologiya**: HTML + CSS + JavaScript (Canvas 2D). Framework, build addımı, öz API-miz və
  öz serverimiz yoxdur. Onlayn hissə brauzerdən birbaşa **MQTT-over-WebSocket** ilə publik brokerə gedir.

## İşləyən funksiyalar

### Rejimlər
| Rejim | Necə başlayır | Məqsəd |
|---|---|---|
| **Labirint (tək)** | `TƏK OYNA` | Açarı tap, çıxışa çat, mərhələ-mərhələ dərinə en |
| **Labirint (ko-op)** | Otaq yarat / kodla qoşul | Komanda ilə eyni xəritədə açar tap və çıx |
| **Səhra döyüşü (məşq)** | `SƏHRA DÖYÜŞÜ (tək məşq)` | 6 dalğa sürünü dəf et |
| **Battle Royale (onlayn)** | BR otağı yarat (2–10 nəfər) | Son sağ qalan qazanır |

### Onlayn (otaq sistemi)
- **Otaq yaratma** → 6 simvolluq kod (I/O/0/1 kimi oxşar simvollar çıxarılıb).
  Kod **otaq açıq olduğu müddətdə həmişə görünür** (həm "otaq yarat" panelində, həm canlı otaq panelində)
  və `Kopyala` düyməsi ilə kopyalanır.
- **Kodla qoşulma** → 6 simvol yaz, `QOŞUL`. Kod səhv/doludursa aydın xəta mesajı çıxır.
- **Açıq otaqlar siyahısı** → lobbidə bütün açıq otaqlar canlı görünür: rejim (`Labirint`/`Səhra`),
  kod, host adı, `nəfər/cap`. Bir kliklə qoşulmaq olur. Boş siyahıda `Yenilə` düyməsi var.
- **Oyunçu sayı seçimi** → otaq yaradanda 2–10 arası seçilir (BR rejimində oyunçu sayı,
  labirintdə komanda sayı). Seçim otaq elanında da görünür, dolmuş otağa qoşulmaq mümkün deyil.
- **Birlikdə başlama** → host `BAŞLA` basanda `start` hadisəsi otağa yayımlanır (təkrar göndərilir),
  bütün oyunçular eyni xəritəni qurub eyni vaxtda oyuna düşür.
- **Presence** → ad, rəng, can, mərhələ, silah, `dead` bayrağı; 4 saniyəlik heartbeat, 16 saniyə TTL.
- **Mövqə** → `pos` kanalı, ~85 ms throttle, addım-addım interpolasiya.
- **Host authority** → ən kiçik id-li klient canavarları simulyasiya edir, 110 ms-də bir snapshot
  yayımlayır; qalanlar yalnız render edir. Host çıxsa hostluq avtomatik keçir.
- **Yenidən qoşulma** → 8 cəhd, brokerlər arasında rotasiya (bir node ölü olsa da oyun davam edir).

### Can sistemi (ürək əvəzinə bar)
- Ürək yoxdur — **bir ədəd can barı**: `0–100`, üzərində `67 / 100` yazısı.
- Rəng faizə görə dəyişir: yaşıl → sarı → qırmızı; bar 4 hissəyə bölünüb.
- Zərər balansı: adi canlı **13**, nəhəng **22**, tikan tələsi **11** xal.
  Zərərdən sonra **1.15 s toxunulmazlıq** var — oyunçu "bir anda" ölmür.
- Müalicə: iksir **+30**, ziyarətgah **+45**, sandıq **+30**.

### Tələlər (ədalətli yerləşdirmə)
- Tələ yalnız **keçilməli olmayan** xanalara qoyulur.
- `cellIsChokepoint()` yoxlayır: həmin xananı divar kimi bağlasaq, qonşu xanalar bir-birindən
  ayrılırsa — orada tələ olmur. Ölü küclər (`open === 1`) də istisnadır.
- Girişdən ilk 2 addımda tələ qoyulmur.
- Özünütest sübut edir: **bütün tələlər çıxarılsa da xəritənin bütün gedişli xanaları əlçatan qalır**.

### Divarlar
- Divarlar **heç vaxt şəffaf deyil** — nə öndə, nə arxada. `wallOccludes()` həmişə `false`.
- Oyunçunu örtən blok da tam opak qalır; oyunçunun yerini divarın üstündə **kiçik ox işarəsi**
  göstərir (divardan keçib görünmür).
- Divar üstlərinin işıqlanan kənarı və bərk kərpic hörgü saxlanılıb.

### Səhra (Battle Royale) rejimi
- **45×45 xana** açıq səhra — qayalıq kənar, dağılmış divar qalıqları, dağılmış su kəməri,
  palma/qaya dekorasiyası, gün işığı (fənər konusu və qaranlıq yoxdur, yumşaq bulud kölgələri var).
- **10 başlanğıc nöqtəsi**: hər oyunçu ortaq mərkəzdən fərqli radiusda doğulur (hamı bir yerdə yox).
- **Loot**: 16 sandıq (11-i silah), 18 mərmi dəstəsi, 12 iksir, 6 batareya.
- **Sürü dalğaları**: ilk dalğa 40 saniyədən sonra, sonra hər ~34 saniyədə bir; hər dalğa daha çox
  və daha güclü canlı gətirir (2-dən 9-a qədər, HP və sürət artır).
- **PvP**: yaxın döyüş və güllə digər oyunçuları vurur; zərər qurbanın öz tərəfində tətbiq olunur
  (hər kəs öz canına sahibdir).
- **Qazanma**: onlayn — son sağ qalan; məşq — 6 dalğanı təmizləmək.
- **HUD**: `Sağ qalan: N / M` nişanı, dalğa elanları banneri.

### Digər
- Sonsuz labirint generasiyası (recursive backtracker + otaqlar + əlavə qapılar).
- 3 düşmən arxetipi (izləyici, qoxu alan, hücumçu) + elite nəhəng.
- 9 silah, mərmi növləri, partlayış, kombo seriyası, ziyarətgahlar.
- Mini xəritə, silah paneli, hadisə lenti, kompas (labirintdə).
- Web Audio ilə prosedural səslər.
- Mobil üçün D-pad + atəş/silah düymələri.

## İdarəetmə
| Hərəkət | Düymələr |
|---|---|
| Hərəkət | `W A S D` / oxlar |
| Vur / at | `Space` (basılı saxla = avtomatik) |
| Sandıq aç / ziyarətgah | `E` / `Enter` |
| Silah dəyiş | `Q` və ya `1`–`5` |
| Səs | `M` |
| Fasilə | `Esc` |
| Bölməni yenidən | `R` |

## Fayl strukturu
```
index.html          # bütün ekranlar: lobbi / oyun / fasilə / nəticə
styles.css          # UI, HUD, can barı, silah paneli, lobbi, açıq otaqlar
net.js              # MQTT-over-WebSocket qatı (otaq, presence, elan, snapshot)
game.js             # izometrik render, işıq, labirint, arena, silahlar, AI, audio
assets/tiles.png    # döşəmə + divar + qapılar (128px hücrə)
assets/nature.png   # ağac, qaya, kristal, totem, məbəd qalıqları
assets/ground.png   # torpaq, mamır, qum, su — tam izometrik romblar
assets/weapons.png  # silah, mərmi, atəş, partlayış
assets/items.png    # açar, sandıq, batareya, iksir, sikkə
assets/props.png    # dekor (barrel, brazyer, məşəl, sütun)
assets/traps.png    # tikan / quyu / qaz tələləri
assets/player.png   # 4 istiqamət × 6 kadr
assets/monsters.png # canlılar: idle/chase/attack/death × 4 kadr
assets/ui.png       # HUD ikonları
```

## URL-lər
- **Repo**: https://github.com/nihadslimov8-jpg/the
- **Hostinq**: istənilən statik host (Render / GitHub Pages / Netlify / Cloudflare Pages)

## Sınaq
Brauzerdə daxili özünütest:
```
?debug=1&selftest=1     # xəritə bütövlüyü, tələ ədaləti, arena quruluşu, dalğa spawn
?autostart=solo         # birbaşa labirintə
?autostart=arena        # birbaşa səhraya
?wavems=6000            # dalğa vaxtını qısalt (sınaq üçün)
```

## Deploy
- **Platform**: statik host (Render Static Site / GitHub Pages / Netlify)
- `render.yaml` infrastructure-as-code faylı var.
- Render: **New → Static Site**, Publish Directory `.`, build command boş.
- **Status**: ✅ Hazır

## Son düzəlişlər (2026-12-12)
- **Multiplayer tamamilə yenidən quruldu.** Əvvəlki Supabase açarı ölü idi (`401 Invalid API key`),
  ona görə otaq kodu yaranmır, qoşulmaq alınmırdı. İndi rabitə **MQTT 3.1.1 over WebSocket**
  ilə publik brokerlər üzərində işləyir (EMQX → HiveMQ → Mosquitto rotasiyası).
  Real brokerlə test edildi: otaq yaratma, qoşulma, presence, hadisə və açıq otaq elanı işləyir.
- **Otaq kodu görünmürdü** — kod yalnız "yarat" panelində idi, otaq açılanda panel gizlədilirdi.
  İndi canlı otaq panelində böyük kod + kopyalama düyməsi var.
- **Açıq otaqlar siyahısı** və **2–10 oyunçu seçimi** əlavə olundu.
- **Host BAŞLA basanda hamı birlikdə başlayır** (`start` hadisəsi, təkrar göndərilir).
- **Ürəklər → can barı**, HP 3 → 100, zərər yenidən tarazlandı, toxunulmazlıq pəncərəsi.
- **Tələlər məcburi keçidlərdə qurulmur** (chokepoint analizi + özünütest).
- **Divarlar tam opak** (ön/arxa), oyunçu üçün divar üstündə ox işarəsi.
- **Yeni səhra / Battle Royale rejimi**: 45×45 xəritə, 10 spawn, loot, sürü dalğaları, PvP,
  son sağ qalan qazanır; məşq rejimi 6 dalğa.
- **Mətnlər yenidən yazıldı** — giriş ekranı, düymələr və qaydalar sırf oyun dilindədir.

## Hələ edilməyib / növbəti addımlar
- Səsli chat.
- Qalıcı statistika / lider cədvəli.
- Səhrada daralan dairə (BR klassikası) — hazırda sürü dalğaları temp yaradır.
- Replay.
