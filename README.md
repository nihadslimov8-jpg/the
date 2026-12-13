# SON ZONA — Zombi Dalğaları · Battle Royale · Çox Oyunçulu

Braküzerdə işləyən izometrik sağ qalma oyunu. Build addımı yoxdur — saf HTML/CSS/JS + canvas,
statik hostinqdə (GitHub Pages / Render / Cloudflare Pages) birbaşa açılır.

## Rejimlər
- **ZOMBİ DALĞALARI** — sonsuz dalğalar, 4 zombi arxetipi, hər 5-ci dalğada nəhəng,
  hər 10-cuda hord başçısı. **Artıq zombi modu çox oyunculu oynanılır.**
- **BATTLE ROYALE** — 11 bot / onlayn oyunçular, fırtına halqası.
- **LABİRİNT** — açarı tap, çıxışa çat (tək / ko-op).

## Lobi 2.0
Tam ekran lobi:
- **Kimlik kartı** (solda yuxarı): avatar, oyunçu adı, `#ID`, səviyyə zolağı, qızıl, rekor,
  **Kopyala** düyməsi (ID) və `⋯` (hesab).
- **Sağ yuxarı**: qızıl + `+`, rekor, dostlar (bildiriş nişanı ilə), musiqi, **?** (qaydalar),
  **⚙ ayarlar**.
- **Sol sütun**: ARKADAŞLAR (onlayn/oynayan statusu, DAVET / sil), gələn dostluq sorğuları
  (KABUL/✕), AÇIQ ODALAR.
- **Orta**: personaj səhnəsi + **mod seçimi** (Zombi / Battle Royale / Labirent),
  **TEK OYNA**, **ODA**, **MAĞAZA** və böyük **OYNA** düyməsi.
- **Sağ sütun**: ODA (mod + kapasite + **ODA OLUŞTUR** + kodla **KATIL**), canlı oda paneli,
  DAVETLER.
- **Alt bar**: ARKADAŞ DAVET ET, HIZLI ODA, YARDIM, TAM EKRAN.

## Qaydalar və Ayarlar ayrı pəncərələrdə
- **QURALLAR** (`?`): Zombi / BR / Labirent / Kontroller / Çox oyunculu kartları.
- **AYARLAR** (`⚙`): tab-lar — **Genel** (ad, tam ekran, ekran sarsıntısı, düşük grafik),
  **Ses** (musiqi, effektlər, səviyyə), **Oyun** (çətinlik, **nişan yardımı**, avtomatik atəş,
  toxunmatik idarə, qaydalar düyməsi), **Hesap** (status, e-poçt, ad, ID, çıxış).

## Supabase (tam sistem)
`sql/supabase_schema.sql` — SQL Editor-də bir dəfə işlədin (idempotentdir):
- Cədvəllər: `profiles`, `friend_requests`, `friends`, `game_rooms`, `room_players`, `room_invites`.
- Əlaqələr (FK), unikal indekslər, username/status/online indeksləri.
- **RLS** bütün cədvəllərdə + `are_friends()` / `is_room_member()` SECURITY DEFINER köməkçiləri.
- `auth.users` triggeri → avtomatik profil.
- RPC-lər: `touch_presence`, `sync_stats`, `search_profiles`, `send_friend_request`,
  `respond_friend_request`, `remove_friend`, `list_friends`, `list_friend_requests`,
  `create_game_room`, `join_game_room`, `leave_game_room`, `list_open_rooms`,
  `invite_friend_to_room`, `respond_room_invite`, `list_room_invites`, `list_room_members`,
  `cleanup_stale_rooms`.
- Realtime: `friend_requests`, `friends`, `room_invites`, `game_rooms`, `room_players`, `profiles`.
- Onlayn status = son 70 saniyə heartbeat (25 san-də bir `touch_presence`).

### Vacib: E-poçt təsdiqi
Supabase layihəsində `mailer_autoconfirm = false`-dır, yəni qeydiyyatdan sonra istifadəçi
e-poçtundakı linki təsdiqləməlidir. Linkə klikləyən kimi avtomatik giriş olunur.
İstəsəniz Dashboard → Authentication → Providers → Email → **Confirm email** söndürün.

### Təhlükəsizlik
Yalnız **publishable** açar (`cloud.js` içindədir) istifadə olunur. `secret` / `service_role`
açarları **heç bir faylda yoxdur** və brauzer kodunda istifadə edilməməlidir.

## Çox oyunculu texniki qərar
- Otaq kodu (6 simvol) → hem Supabase `game_rooms` sətri, hem MQTT mövzu prefiksi.
  Mövcud realtime nəqliyyatı (`net.js`) saxlanıldı, lobi isə Supabase ilə işləyir.
- Zombi ko-op: **host** sürünü simulyasiya edir; dalğa (`wave`), fasilə (`wbreak`) və
  doğuş (`zspawn`) hadisələri yayımlanır; snapshots mövqeləri sinxronlaşdırır.
  Hər oyunçu **öz canını** idarə edir — host `dmg` hadisəsi ilə dişləmə xəbəri göndərir.
  Zombilər partiyanın **ən yaxın** üzvünü hədəf alır (tək oyunda dəyişiklik yoxdur).
- BR / Labirent əvvəlki kimi işləyir.

## Son yeniləmə — donma, görünməz personaj və divar keçmə (v2)

Bu dəyişikliklər real brauzerdə (headless Chromium) avtomatik testlərlə ölçülərək edildi.

### 1. Donma — əsas səbəb: ölü canlıların yığılması
- Ölü canlılar massivdən **heç vaxt silinmirdi**. Ölçmə: 311 → 613 → 913 → 1213 canlı,
  kadr müddəti artırdı. Uzun dalğalarda bu, oyunun donmasına gətirib çıxarırdı.
- İndi cəsəd 900 ms solur və `monsters` massivindən çıxarılır (`updateMonsters` və
  `updateClientMonsterAnim`). Yoxlama: 300/600/900 saxta cəsəd əlavə edildikdən sonra
  canlı sayı sabit qalır (11–13), kadr vaxtı artmır.

### 2. Atış zamanı donma — kadr başına bahalı gradientlər
- Hər canlının gözləri və hər toz zərrəciyi üçün hər kadrda `createRadialGradient()`
  qurulurdu. Sürü ekranda olanda bu, kadr büdcəsini doldururdu.
- İndi hər ikisi əvvəlcədən hazırlanmış `glowSprite` teksturası ilə çəkilir
  (`drawGlowScreen`). Vizual eyni qalır, CPU yükü kəskin azalır.

### 3. Personajın görünməz olması
- `clamp()` NaN qəbul edirdi və NaN bütün kadra yayılırdı (personaj addımın ortasında
  "donur" və çəkilmir). İndi NaN aşağı sərhədə düşür.
- `heroOccluded()` yalnız diaqonal divarı yoxlayırdı. İndi şərq (`cx+1, cy`) və cənub
  (`cx, cy+1`) divarları da nəzərə alınır, çünki 74px hündürlükdə onlar da personajın
  yuxarı hissəsini örtür.
- Divar arxasındakı "xəyal" surəti daha da görünən edildi: alfa 0.52 → **0.80**.

### 4. Divardan keçmə (labirint daxil)
- `monsterStep()` hər rejimdə divarı yoxlayır (əvvəlki düzəliş saxlanıldı).
- **Yeni qoruyucu**: hər kadrda canlının hüceyrəsi yoxlanılır; kimsə (köhnə yol, snapshot
  və ya yuvarlaqlaşdırma səbəbindən) daşın içində qalıbsa, geri — son mövqeyə və ya ən
  yaxın açıq qonşu hüceyrəyə — çıxarılır. Beləliklə heç bir canlı divarın içindən keçmir.

### Test nəticələri
- 600+ kadr invariant yoxlaması (labirint + zombi): divarda personaj **0**, divarda canlı **0**,
  `save/restore` disbalansı **0**, sızmış `globalAlpha`/`composite` **0**, JS xətası **0**.
- Atış stress testi (avtomatik atəş, 9999 patron) və uzun yürüş testləri: donma aşkarlanmadı.

## Əvvəlki yeniləmə — hərəkət, balans və düzəlişlər

### Yeni hərəkət atlası (assets/br_heroes.png)
Atlas 4 skin × **10 poz** (128px xana) formatına keçdi: idle, 4 fazalı gəzinti,
2 arxa-addım pozu, atəş rekoseti və zərbə flinchi.

- Gəzinti artıq həqiqi **4 pozalı dövrədir** (`HERO_WALK`), təkrar iki kadr deyil.
- Hər addımda yumşaq yellənmə, ayaq izi kölgəsinin sıxılması və hərəkət
  istiqamətinə yüngül əyilmə var — personaj "stiker" kimi sürüşmür.
- Zərbə alanda `hurtT` flinch pozu göstərir, atışda rekoset pozu.
- Botlar da eyni atlasdan istifadə edir və **real gəzinti dövrü** ilə hərəkət edir.

### Sürət idarəsi
- `MOVE_MS` 205 → **250** (əsas temp yavaşladı).
- **AYARLAR → Oyun → Qaçış sürəti**: 60%–160% slayder, canlı tətbiq olunur
  (`SET.runSpeed`, `playerStepMs()`). Seçim yadda saxlanılır.
- Çevik perk və sürət ayarı birlikdə işləyir; ko-opda real temp qarşı tərəfə
  ötürülür.

### Düzəldilmiş xətalar (bu buraxılış)
1. **Kritik: zərər heç vaxt keçmirdi.** Modul səviyyəsindəki `invuln` sayğacı
   heç vaxt azalmırdı — yalnız `player.invuln` azalırdı. Ona görə ilk zərbədən
   sonra zombilər, botlar və tələlər oyunçunu **bir daha vura bilmirdi**.
   Hər iki sayğac indi hər kadrda azalır.
2. **Battle Royale-də botları vurmaq mümkün deyildi.** Botlar ayrı massivdə
   yaşayırdı və nə yaxın döyüş qövsü, nə güllə onlara baxırdı. `hurtBot()`
   əlavə olundu: can, flaş, geri itələmə, ölüm. Məsafəli atəş də botları vurur.
3. **BR solo heç vaxt bitmirdi** — bütün botlar öləndə qələbə yoxlanmırdı.
   İndi `botsAlive() === 0` → qələbə ekranı.
4. **Otaq rejimi itirdi**: `net.js` hər "br" olmayan rejimi `coop`-a yığırdı,
   yəni zombi otağı labirent kimi başlayırdı. `normalizeMode()` əlavə olundu.
5. **Otaqdan çıxandan sonra açıq otaqlar siyahısı donurdu** — soket bağlanırdı
   və bir daha açılmırdı. `watchRooms(true)` indi soketi yenidən açır.
6. **Ko-opda komanda yoldaşına zombi dəymirdi** — host öz toxunulmazlıq
   pəncərəsində olanda uzaq dişləmələr də hesablanmırdı. Sıra dəyişdirildi.
7. **Bot atəşi toxunulmazlığı sıfırlayırdı** (`invuln = 0`), yəni bir neçə bot
   eyni anda oyunçunu ildırım sürəti ilə öldürə bilirdi. Silindi — normal 1.15s
   pəncərə işləyir.
8. **Bot animasiyası donurdu** — `moving` heç vaxt `false` olmurdu, addım kadrı
   bir pozada ilişib qalırdı.

### İki dil dəstəyi (AZ / TR)
- `i18n.js` — 200+ açarlı sözlük; statik səhifə, placeholder/title/aria-label,
  `setText`, `flashPrompt`, `showBanner`, toast və canlı lobi sətirləri tərcümə
  olunur.
- **AYARLAR → Ümumi → Dil**: Azərbaycan / Türkçe. Seçim `localStorage`-da saxlanır.
- Sözlükdə olmayan mətn olduğu kimi qalır — tərcümə heç vaxt oyunu poza bilməz.

### Dəvətlər və dostluq sorğuları — anlıq
- Realtime kanallarına əlavə olaraq **3 saniyəlik yüngül sürətli sorğu**
  (`FAST_MS`) yalnız `list_room_invites` + `list_friend_requests` çağırır.
- Gizli tabda sorğu dayanır (şəbəkəyə yük düşmür).
- `refreshInvites()` yalnız məlumat **həqiqətən dəyişəndə** DOM-u yeniləyir —
  siyahı titrəmir.
- Dəvət göndərən tərəf dərhal öz siyahısında nəticəni görür.

## Düşmən süni intellekti (yenilənmiş)
Düşmənlər artıq oyunçunun hərəkətlərini güzgü kimi təkrarlamır:
- **Qavrayış öz saatı ilə işləyir** (`senseTarget`): hər canlı 210–400 ms-də bir
  oyunçunu *görüb-görmədiyini* yoxlayır. Gec görən canlı bir addım geri qalır.
- **Yaddaş + qoxu izi**: canlı oyunçunun canlı koordinatını deyil, *xatırladığı*
  kataklı (`scent`) hədəf alır. Oyunçu qaçandan sonra canlı son görülən yerə gedir.
- **Kəlmə-kəlmə izləmə yoxdur**: `scentGoal` 22–64% hallarda hədəfin qonşu
  kataklığını seçir — stalker künc kəsir, prowler qabağını kəsir.
- **Yenidən yol planlama gecikməsi** (`huntCadence` 480–1160 ms): canlı plana
  bağlanır, oyunçu onu aldada bilər.
- **Fərdi ritm** (`m.gait` 0.9–1.14): sürü heç vaxt nə oyunçu ilə, nə də bir-biri
  ilə eyni tempdə addım atmır.
- Bitərəf: canlı oyunçunun kataklığına *heç vaxt* girmir — bitişikdə dayanıb
  zərbə endirir ( əvvəl olduğu kimi "strike" pəncərəsi ).

## Düzəldilmiş xətalar
- **OYUN DONMASI (kritik, həll edildi)**: `game.js`-də `T` adı iki dəfə istifadə
  olunurdu — tərcümə funksiyası `function T(s)` və tələ sprite cədvəli
  `var T = { plate: … }`. `var` funksiyanı üzərinə yazdığı üçün hər `T(...)`
  çağırışı `TypeError: T is not a function` atırdı. Bu, `flashPrompt` /
  `setText` / `showBanner` içində baş verirdi: atış edəndə (güllə bitəndə),
  zərər alanda, Esc/pauza basanda `frame()` dövrəsi `requestAnimationFrame`-ə
  çatmadan qırılırdı → oyun tam donurdu, personaj görünmürdü, heç bir düymə
  (çıxış daxil) işləmirdi. Tələ cədvəli indi **`TRAPS`** adlanır.
- **Kadr dövrəsi qorundu**: `frame()` → `frameBody()` + `try/catch`. Gələcəkdə
  hər hansı alt-sistem xətası olsa belə dövr dayanmır; canvas transformu və
  `globalAlpha` sıfırlanır ki, yarımçıq kadr ekranı korlamasın.
- **Personaj divar arxasında görünməz olması (həll edildi)**: izometrik
  tərtibatda `(cx+1, cy+1)` divarı personajdan iki dərinlik vahidi öndə olduğu
  üçün ondan sonra çəkilir və `WALL_H` hündürlüyü bütün sprite-ı örtürdü.
  İndi həmin vəziyyətdə `drawPlayerGhost()` personajı yarımaşəffaf surət kimi
  yuxarıda yenidən çəkir + hüceyrə konturu göstərir → özünü həmişə görürsən.
  (Divarlar şəffaf olmur; yalnız personajın surəti üstə çəkilir.)
- **Divarların içindən keçmə (həll edildi)**: `monsterStep()` əvvəl `walkable()`
  yoxlamasını YALNIZ onlayn zombi rejimində edirdi. Solo/labirent rejimində
  köhnəlmiş yol (path) və ya yuvarlaqlaşdırma kənarı canlını daşın içinə
  sala bilirdi. İndi `walkable()` yoxlaması **bütün rejimlərdə** işləyir;
  başqa oyunçunun tutduğu hüceyrə ayrıca `blocked` yoxlaması ilə qorunur.
- **Dostluq lentində (feed) HTML** düzgün göstərilir (`innerHTML` + `esc()`).
- **Ko-op qonaqda ikiqat zərər**: host dişləməni `dmg` hadisəsi ilə elan edir,
  qonaq artıq həm lokaldan, həm hadisədən zərər almır.
- **Ayarlar həqiqətən tətbiq olunur**: çətinlik (can/zərər/sürət/say),
  ekran sarsıntısı və avtomatik atəş əvvəl yadda saxlanılırdı, amma oyunda
  istifadə edilmirdi — indi bağlıdır.

## Oyun balansı dəyişiklikləri
- **Zombilər yavaşladı**: `step` 330→395, 300→365, 375→445, 340→405 ms; dalğa sürət
  azalması `max(0.52, 1-0.035n)` → `max(0.72, 1-0.022n)`.
- **Atış isabeti yaxşılaşdı**: `fireProjectile` artıq 0.55× yayılma istifadə edir +
  **nişan yardımı** (0.40 rad konus, 520px məsafə, 0.88 çəki) — ayarlardan söndürülə bilər.
- Tüfəng: 5→6 saçma, yayılma 0.34→0.22, ziyan 2→3, atəş aralığı 700→660 ms.

## Fayl strukturu
```
index.html      bütün ekranlar (lobi 2.0, auth, ayarlar, qaydalar, mağaza, fasilə, nəticə)
lobby.css       lobi 2.0 + modal üslubları
lobby.js        lobi idarəçisi (auth, dostlar, davetlər, otaq, ayarlar)
cloud.js        Supabase qatı (auth / profil / dost / otaq / presence / realtime)
net.js          MQTT multiplayer nəqliyyatı
game.js         oyun məntiqi (arena, zombi dalğaları, halqa, render) + SZGame körpüsü
styles.css      baza HUD / ekran üslubları
sql/supabase_schema.sql   tam Supabase sxemi + RLS + RPC + Realtime
assets/         atlaslar (br_heroes.png = 4 skin × 10 poz)
i18n.js         AZ/TR sözlüyü + canlı DOM tərcüməsi
docs/LAYIHE_QIYMETLENDIRME.md   layihə qiymətləndirməsi (daxili qeyd)
```

## İdarəetmə
| Düymə | Əməliyyat |
|---|---|
| WASD / oxlar | hərəkət |
| Space | vur / at |
| E | sandıq aç |
| Q / 1-5 | silah dəyiş |
| M | musiqi |
| R | bölməni yenidən başlat |
| Esc | fasilə |

## Ayarlar (AYARLAR → ⚙)
- **Ümumi**: istifadəçi adı, **dil (AZ/TR)**, tam ekran, ekran silkələnməsi, aşağı qrafika
- **Səs**: musiqi, effektlər, səviyyə
- **Oyun**: çətinlik, **qaçış sürəti (60–160%)**, nişan köməyi, avtomatik atəş, toxunma idarəsi
- **Hesab**: durum, e-poçt, istifadəçi adı, ID, çıxış

## Test
`index.html?selftest=1` → konsolda `SELFTEST …`.
`?autostart=zombie`, `?autostart=arena`, `?autostart=solo` birbaşa rejim açır.
`?debug=1` → `window.__sz`.
Konsolda `window.SZGame`, `window.SZNet`, `window.SZCloud` / `window.SZLobby` əlçatandır.

## URL-lər
- GitHub: https://github.com/nihadslimov8-jpg/the
- Statik hostinq: Render / GitHub Pages / Cloudflare Pages (build tələb etmir)
