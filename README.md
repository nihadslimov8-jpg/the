# Ember Labyrinth — Zindan Labirinti (ko-op)

Qaranlıq zindanda keçən **statik** (backend-siz) izometrik piksel-labirint oyunu.
Supabase Realtime ilə **real vaxtda ko-op multiplayer** dəstəkləyir — öz serverimiz yoxdur,
bütün sinxronizasiya Supabase kanalı üzərindən gedir.

## Layihə
- **Ad**: Ember Labyrinth
- **Məqsəd**: Fənər batareyası bitməzdən əvvəl sandıqdan qızıl açarı tap, qara quşlardan qorun
  və çıxış qapısına çat — tək və ya dostlarınla.
- **Texnologiya**: HTML + CSS + JavaScript (Canvas 2D) + Supabase Realtime (WebSocket).
  Framework, build addımı, Node.js server, öz API-miz və öz WebSocket serverimiz yoxdur.

## Oynamaq
Statik hostinqin istənilən yerinə qoyun (Render / GitHub Pages / Netlify / Cloudflare Pages).
`index.html`-i açmaq kifayətdir.

## İşləyən funksiyalar

### Multiplayer (Supabase Realtime)
- **Otaq yaratma** → 6 simvolluq unikal kod (I/O/0/1 oxşar hərflər çıxarılıb ki, ucadan deyilə bilsin).
- **Kodla qoşulma** → eyni kodla girən hər kəs **eyni labirintdə** oynayır: xəritə birbaşa otaq kodundan yaradılır (otaq kodu = seed), ona görə host və qoşulanlar eyni xəritəni görür.
- **Presence** → otaqdakı oyunçular canlı izlənilir: ad, rəng, can, mərhələ, silah.
- **Mövqə sinxronu** → `broadcast` ilə ~95 ms throttle, hərəkət addım-addım interpolasiya olunur.
- **Oyun hadisələri** sinxron: sandıq açma, açar tapma, əşya yığma, tələ, düşmən ölümü, zərbə, mərhələ keçidi.
- **Host authority**: otaqda ən kiçik id-li klient düşmənləri simulyasiya edir və 110 ms-də bir
  snapshot yayımlayır. Qalan klientlər yalnız render edir — düşmənlər iki dəfə hərəkət etmir.
  Host çıxsa, hostluq avtomatik keçir.
- **Can / zədə** hər oyunçuda ayrıdır (öz tərəfinizdə hesablanır), sandıq və açar ortaqdır.
- **Yenidən qoşulma**: bağlantı düşsə, 6 cəhdə qədər eksponensial geri çəkilmə ilə bərpa olunur.
- **Təhlükəsizlik**: brauzerdə yalnız **anon (public) açar** var. `service_role` / secret açar
  koda heç vaxt düşmür. Spam qorunması: 12 hadisə/saniyə limiti, mövqeyə throttle.

### Silah sistemi (yeni)
Sandıqlardan çıxan silahlar döyüşü tamamilə dəyişir:

| Silah | Növ | Zərər | Mərmi |
|---|---|---|---|
| Paslı qazma | yaxın | 2 | ∞ |
| Ağır loma | yaxın | 2 | ∞ |
| Tikanlı gürz | yaxın | 3 | ∞ |
| Kəşfiyyatçı palası | yaxın | 3 | ∞ |
| Köhnə arbalet | məsafə | 4 | Ox |
| Vintaj revolver | məsafə | 5 | Güllə |
| İki lüləli tüfəng | məsafə (5 güllə) | 2×5 | Patron |
| Fişəng atan | məsafə + partlayış | 3 | Fişəng |
| Əl tüfəngi | məsafə | 7 | Güllə |

- `Space` — vur / at (basılı saxlayanda avtomatik), `Q` və ya `1-5` — silah dəyiş.
- Mərmi dəstləri və silah sandıqları xəritədə tapılır; eyni silah təkrar tapılsa mərmiyə çevrilir.
- Yaxın döyüş qutusu/qabları da sındırır (qızıl düşür).

### Vizual keyfiyyət (yenidən quruldu)
- **Aydın material iyerarxiyası**: isti, fənərlə işıqlanmış döşəmə ↔ soyuq, tünd daş divar üstü.
  Divarlar artıq döşəmə ilə qarışmır.
- **Bərk (opak) hörgü divarları**: kərpic kursları və şaquli birləşmələr çəkilir, atlasın yumşaq
  alfası divarı şəffaf etmir. 4 fərqli divar üstü tonu → qonşu bloklar bir-birinə yapışmır.
- Divar üstlərinin lampaya baxan kənarları işıqlanır — "divarın təpəsi" oxunur.
- **Okklyuziya yumşaldıldı**: yalnız oyunçunu həqiqətən örtən blok şəffaflaşır (əvvəl bütün otaq şüşə kimi idi).
- Tündlük heç vaxt tam qara deyil — zindan həmişə oxunur.

### Atmosfer
- **Statik arxa fon**: yavaş üzən duman qatları + məsafədə soyuq/isti işıq ləkələri (soft, atmosferik).
- Brazyer və məşəllər real işıq hovuzları yaradır, alov titrəyir.
- Fənər konusu 3 qat (halo + əsas şüa + isti nüvə), linza parıltısı, havada toz zərrələri.
- Güllə izləri, atəş alovları, partlayışlar və qığılcımlar yeni silah atlasından.

### Naviqasiya və UX
- **Mini xəritə** (sağ aşağı) — kəşf etdiyiniz dəhlizlər, çıxış, komanda yoldaşları.
- **Silah paneli** (aşağı mərkəz) — ikonlar, mərmi sayğacı, aktiv slot vurğusu.
- **Komanda siyahısı** (solda) — ad, rəng, can.
- **Hadisə lenti** (sağda) — kim qoşuldu, açar tapıldı, kim yaralandı.
- **Şəbəkə nişanı** — Onlayn / Qoşulur / Bərpa / Xəta.
- Kompas: açar tapıldıqda çıxışın istiqaməti və məsafəsi.

### Oyun mexanikaları (köhnə mexanika qorunub)
- Sonsuz avtomatik labirint generasiyası (recursive backtracker + otaqlar + əlavə qapılar).
- **Üç düşmən arxetipi**: izləyici (BFS təqib, yalnız xətti görəndə), qoxu alan (divar arxasından
  hiss edir, qısa radius), hücumçu (düz xəttdə windup → 6 hücrə şarj → divara çırpılıb rest).
- Fənər şüası düşmənləri qorxudur (charger istisna), batareya azaldıqca işıq radiusu kiçilir.
- Ədalətli döyüş: düşmən oyunçunun hücrəsinə girmir, yalnız qarşıdan vurur, 3 s soyutma, 2 s toxunulmazlıq.
- Tikan tələləri, bonus sandıqlar (qızıl/batareya/can/mərmi).
- Web Audio ilə prosedural səslər (atəş, tüfəng, partlayış, açar, sikkə, zərbə, tələ).

## İdarəetmə
| Hərəkət | Düymələr |
|---|---|
| Hərəkət | `W A S D` / oxlar (kiril дəstəklənir) |
| Vur / at | `Space` (basılı saxla = avtomatik) |
| Sandıq aç | `E` / `Enter` |
| Silah dəyiş | `Q` və ya `1`–`5` |
| Səs | `M` |
| Fasilə | `Esc` |
| Mərhələni yenidən | `R` |

Mobil: ekran D-pad + atəş/silah düymələri (yalnız toxunma cihazlarında görünür).

## Fayl strukturu
```
index.html          # bütün ekranlar: lobbi / oyun / fasilə / keçid / oyun sonu
styles.css          # UI, HUD, silah paneli, komanda, lent, lobbi, responsiv
net.js              # Supabase Realtime qatı (otaq, presence, broadcast, snapshot)
game.js             # izometrik render, işıq, labirint, silahlar, düşmən AI, audio
assets/tiles.png    # döşəmə + divar + qapılar (128px hücrə)
assets/nature.png   # YENİ: ağac, qaya, kristal, totem, məbəd qalıqları (97 sprite, 8x13, 128px)
assets/nature.json  # nature atlasının hücrə koordinatları
assets/ground.png   # YENİ: meşə torpağı, mamır, çiçək, su — tam izometrik romblar (17, 6x3, 128px)
assets/ground.json  # ground atlasının koordinatları
assets/weapons.png  # silah, mərmi, atəş alovu, partlayış sprite-ları (9x4, 128px)
assets/weapons.json # silah atlasının hücrə koordinatları
assets/items.png    # açar, sandıq, batareya, iksir, kompas, sikkə
assets/props.png    # dekor (barrel, brazyer, məşəl, sütun, ...)
assets/traps.png    # tikan / quyu / qaz tələləri
assets/player.png   # 4 istiqamət x 6 kadr
assets/monsters.png # qara quş: idle/chase/attack/death x 4 kadr
assets/ui.png       # HUD ikonları
```

## Supabase qurulumu
Oyun `net.js` içində Supabase layihə URL-i və **public anon** açarını istifadə edir.
Realtime kanal adı: `ember:<OTAQQODU>`. Əlavə cədvəl, RLS siyasəti və ya edge function tələb olunmur —
hər şey Realtime `broadcast` + `presence` üzərində qurulub, yəni **statik hostinqə tam uyğundur**.

> **Qeyd**: Supabase-in `sb_publishable_...` açarı bu layihədə 401 qaytarır; onun əvəzinə
> anon JWT açarı istifadə olunur. `service_role` açarı koda daxil edilmir.


## Son düzəlişlər (2026-12-12, ikinci tur)
- **Multiplayer xəritə fərqi düzəldildi.** Əvvəl otaq toxumu yalnız otaq yaradan tərəfdə
  qurulurdu, ona görə qoşulan oyunçu başqa labirint görürdü. İndi xəritə otaq kodundan
  deterministik yaradılır, yəni hər kəs eyni xəritədədir.
- **Solo / ko-op axını ayrıldı.** Kodla qoşulanda və ya otaq yaradanda lobbidə böyük
  **OYNA** düyməsi çıxır. **TƏK OYNA** basılanda oyun otaqdan tam çıxır və həmişə təzə
  təsadüfi xəritə ilə başlayır (əvvəl səhvən multiplayer xəritəsini götürürdü).
- **Host mərhələsi qoşulanlara ötürülür.** Qoşulan oyunçu host-un hazırkı mərhələsinə düşür.
- **Sürət artırıldı.** Bir addım 195 ms-dən 132 ms-ə düşdü, hərəkət daha canlı və
  realistik görünür (yumşaq təkan + ayaq addımı taqqıltısı), düymə basılı saxlananda
  dayanma hissi yoxdur.
- **Döyüş rahatlaşdırıldı.** Bütün silahların zərəri və atəş tezliyi yenidən tarazlandı,
  canavarları öldürmək indi daha rahatdır.
- **Performans.** Hər kadrda yaradılan onlarla radial gradient keşlənmiş glow sprite-lərlə
  əvəz olundu (torch, sandıq, tələ, düşmən gözləri, işıq keçidləri), bu da FPS-i sabitləşdirir.

## Son düzəlişlər (2026-12-12, üçüncü tur)

### Oyunçunun şikayətləri üzrə düzəlişlər
- **Sürət azaldıldı.** Bir addım 132 ms → **186 ms**. Hərəkət artıq qaçış deyil, ölçülü
  addımdır; düşmənləri nişan almaq və fənəri çevirmək mümkün olur.
- **Canavarları vurmaq problemi həll edildi (əsas xəta).** Əvvəl yaxın döyüş yalnız
  *dəqiq grid hücrəsinə* baxırdı — canavar oyunçunun üstünə girdikdə (`d === 0`) ona
  heç vaxt zərbə düşmürdü, oyunçu isə ölürdü. İndi:
  - Zərbə **real məsafə ilə** (arm's length radius = silahın `reach` dəyəri) hesablanır,
    üst-üstə düşən xücrə də daxil olmaqla.
  - `MELEE_ARC` sayəsində yalnız **qarşındakı** canlılar vurulur (arxadan pulsuz zərbə yox).
  - Zərbə dəyəndə canavar **`stagger`** vəziyyətinə düşür (~210 ms) — səni dişləməzdən
    əvvəl bir zərbəlik pəncərə yaranır, iki sprite üst-üstə yığılmır.
- **Düşmən balansı.** Canavar addımları yavaşladı (stalker 265→300 ms, prowler 300→340,
  charger 320→355), hücum **cooldown-u 3000→3400–4300 ms**, hücumdan sonra istirahət
  1400→1500–2100 ms. Üstünə gələn canavar birbaşa öldürmür, `strike` wind-up (420 ms) edir.
- **Xəritənin kənarları artıq qara deyil.** Gecə ambienti `#2f3a4d` → `#4b5a70`, kənar
  falloff `0.62` → `0.34` və radius 2× böyüdüldü, vinyet `0.78` → `0.42`. Fon qradiyenti də
  işıqlandı. Bütün xəritə oxunur qalır.

### Yeni assetlər (istifadəçinin verdiyi 4 vərəq)
- `assets/nature.png` + `nature.json` — **97 sprite**: ağaclar (yaşıl/payız/quru), kötüklər,
  mamırlı qayalar, cığır daşları, zanbaqlar, işıqlı göbələklər, kristallar, fənər dirəkləri,
  totemlər, rune daşları, obelisklər, məbəd qalıqları, tağlar, sütunlar.
- `assets/ground.png` + `ground.json` — **17 tam izometrik romb**: ot, mamır, yarpaq, torpaq,
  çiçək xalçaları, daş döşəmə, zümrüd su, işıqlı mamır.
- `game.js`-də `N` / `G` cədvəlləri və `buildTextures()` içində `TEX.ground` /
  `TEX.groundDecor` bişirilməsi (multiply + lift ilə zindan palitrasına uyğunlaşdırılıb).

### Daha maraqlı oyun (yeni mexanikalar)
- **Meşə kənarı**: xəritənin ətrafında 4 hücrə enində canlı meşə zolağı — ot, mamır,
  çiçəklər, ağaclar, qayalar, işıqlı göbələklər. Kənar hücrələr dumana qarışır, sərt kəsim yoxdur.
- **Ziyarətgahlar (`E`)**: qızılla üç növ — *Sağlamlıq* (+2 can, 30 qızıl), *Enerji*
  (+60% batareya, 25), *Qüdrət* (+1 zərər, mərhələ sonuna qədər, 45). Ko-opda ortaqdır.
- **Nəhəng canlılar**: 2-ci mərhələdən bir *elite* — 2× can, geniş görmə, öz glow-u və
  "NƏHƏNG" etiketi; öləndə 34 qızıl + qızıl tulu düşür.
- **Seriya (combo)**: 5.2 saniyə içində ardıcıl öldürmələr; 3-də bildiriş, 6-da +1 zərər.
- Qızıl tulu düşməsi (30%), elite-də həmişə.

## İdeyalar
Oyunda nə etmək olar, oyunçunu necə saxlamaq olar: bax **IDEAS.md**.

## Deploy
- **Platform**: istənilən statik host (Render Static Site / GitHub Pages / Netlify)
- `render.yaml` infrastructure-as-code faylı əlavə olunub.
- Render: **New → Static Site**, Publish Directory `.`, build command boş.
- **Status**: ✅ Hazır
- **Son yenilənmə**: 2026-12-12 — ko-op multiplayer, silah sistemi, vizual/atmosfer yenilənməsi

## Hələ edilməyib / növbəti addımlar
- Səsli chat (Supabase-dən kənar xidmət lazımdır).
- Otaq siyahısı / qlobal lobbi (cədvəl + RLS tələb edər).
- Replay / statistika saxlanması (D1 və ya Supabase table).
- Düşmənlərin kliyentdə tam proqnozu (hazırda host snapshot-u ilə hamarlanır).
