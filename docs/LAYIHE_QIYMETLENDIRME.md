# SON ZONA — Layihə Qiymətləndirməsi (daxili qeyd)

Bu fayl yalnız layihə sahibi üçün nəzərdə tutulub: repoda saxlanılır, oyunun
interfeysində və ya README-də göstərilmir.

---

## 1️⃣ Fikrin keyfiyyəti — 30 bal üzərindən: **25 / 30**

**Güclü tərəflər**
- **Aydın, yaddaqalan MƏQSƏD**: "Son Zona" — fənər işığı, qasqas, qaranlıq
  səhra. Bir cümlə ilə danışılır: *"Fənərin bitməmiş son zonada son qalan ol."*
- **Friendslop ruhu var**: oyun qəsdən "ciddi taktiki shooter" deyil — qəhrəman
  qısa, yumru, kaska fənərli, yöndəmsiz qaçır. Zombi dalğaları arkadaşla
  birlikdə oynananda səhvlər, qışqırıqlar, "məni niyə vurmur" anları yaranır —
  bu, friendslop janrının ən güclü təsiridir.
- **Üç rejim bir mətbədə**: Zombi dalğaları / Battle Royale / Labirent. Hər biri
  eyni xəritə dilini və eyni idarəetməni paylaşır — bu, fikrin bütövlüyünü
  göstərir, "hər şeydən bir az" səpələnməsi deyil.
- **İki dil (AZ/TR)** və "qonaq kimi oyna" — heç bir maneə olmadan oyuna girmək.

**Zəif tərəflər (bal itkisi)**
- **Fərqləndirici "hook" zəifdir**: fənər batareyası ideya kimi gözəldir, amma
  oyun boyu hiss olunan mərkəzi mexanizmə çevrilməyib — sadəcə yavaş-yavaş
  azalan sayğac. Bir "fənəri söndür, zombiləri çaşdır" taktiki qatı olsa idi,
  fikir daha orijinal olardı.
- **Vizual kimlik yarımçıq**: atlas üslubu (piksel-qasqas + foto-realistik
  teksturalar) yerdə-yerdə uyğunsuz görünür.
- **Ad ("SON ZONA") generikdir** — PUBG-nin "son zona"sı ilə qarışır, brend
  kimi yadda qalmır.

**Nəticə**: fikir oynanıla bilən, izah edilə bilən və yoldaşla paylaşıla bilən
bir ideyadır; orijinallıq və brend dərinliyi isə hələ artırılmalıdır.

---

## 2️⃣ Fikrin reallaşdırıla bilməsi — 20 bal üzərindən: **19 / 20**

**Nə üçün yüksək**
- **Build addımı yoxdur**: saf HTML/CSS/JS + canvas. `render.yaml`, GitHub Pages,
  Cloudflare Pages, hər hansı statik hostinq — hamısı birbaşa işləyir. Bu, jam
  şəraitində ən böyük riski (build/infra xətası) tamamilə aradan qaldırır.
- **Backend yoxdur**: çoxoyunçuluq brauzerdən birbaşa MQTT brokerlərinə WebSocket
  ilə gedir; dostlar/otaqlar üçün Supabase (yalnız publishable açar). Server
  saxlamaq, deploy etmək, miqyaslamaq problemi yoxdur.
- **Kod bazası artıq işlək vəziyyətdədir**: 3 rejim, lobi 2.0, mağaza, skinlər,
  ayarlar, iki dil, self-test (`?selftest=1`). Komanda sıfırdan başlamır.
- **Əhatə dairəsi məqbuldur**: hər rejim tək fayl (`game.js`) içində, ortaq
  xəritə generatoru və renderer üzərində qurulub — yeni rejim əlavə etmək
  bahalı deyil, amma mövcud olanlar artıq tamamlanıb.

**Bal itkisi**
- **Çoxoyunçuluq public MQTT brokerlərindən asılıdır** — jam demo günü broker
  cavab verməsə, ko-op pozulur (tək oyun işləyir).
- **Supabase sxemi əl ilə bir dəfə SQL Editor-da işlədilməlidir** — "klonla və
  oyna" təcrübəsində əlavə addım.
- **Kod mono-fayldır** (`game.js` ~7 min sətir) — jam üçün məqbul, lakin 5+ nəfər
  komandada merge konflikti riski yüksəkdir.

---

## 3️⃣ MVP fikrin hissiyatını yaşadırmı — 30 bal üzərindən: **24 / 30**

**Yaşadır**
- **Döyüş dövrəsi tamdır**: yığ (silah/mərmi/sandıq) → vur → dalğa bitir →
  can bərpa → daha çətin dalğa. Bu, "bir də bir dalğa" effekti yaradır.
- **Təhlükə hissi realdır**: qaranlıq, fənər konusu, yavaş-yavaş yaxınlaşan
  qasqaslar, nəhəng boss. Ekranın qaranlığı oyunçunu fiziki olaraq yaxınlaşmağa
  məcbur edir — bu, "friendslop"un ən yaxşı hissəsidir (bir-birinə çırpınmaq).
- **Feedback qatı zəngindir**: zərbə parıltısı, qan sıçraması, kamera silkələnməsi,
  üzən "-7" mətnləri, feed hadisələri, musiqi/səs effektləri.
- **Yeni hərəkət atlası** personajı "stiker" olmaqdan çıxardı: 4 fazalı addım,
  yellənmə, atəş rekoseti, zərbə flinchi — personaj indi canlı görünür.

**Zəifləyir**
- **Uzunmüddətli motivasiya yoxdur**: mağaza var, amma qızıl xərcləmək üçün
  skin/perk-dən başqa məqsəd yoxdur; "niyə 20-ci dalğaya qalxım?" sualına cavab
  zəifdir.
- **Labirent rejimi digər ikisindən geri qalır** — hissiyat baxımından tamamlanmış
  deyil, "əlavə" kimi dayanır.
- **Tək oyunda 20-30 dəqiqədən sonra təkrarlanma** hissi gəlir: düşmən arxetipi
  4-dür, xəritə eyni biome-dadır.
- **Səs dizaynı prosessualdır** — yaxşı işləyir, amma "vau" effekti yaratmır.

**Nəticə**: MVP oyunçunu ilk 10 dəqiqədə qane edir və vaxtın necə keçdiyini
hiss etdirmir. Uzun seans üçün isə məzmun dərinliyi çatmır.

---

## 4️⃣ Marketinq potensialı — 20 bal üzərindən: **16 / 20**

**Güclü tərəflər**
- **Klip potensialı yüksəkdir**: "12 nəfər bir otaqda, hamı bir fənərlə" və ya
  "nəhəng zombi dalğası" 5-10 saniyəlik TikTok/Reels formatına mükəmməl uyğundur.
- **Yayım üçün əlverişlidir**: oyun ekranı yuxarıdan aşağı, HUD aydın, reaksiya
  anları (dar qaçışlar, boss) tez-tez baş verir — yayımçının "klip anı" boldur.
- **Hədəf auditoriya dəqiqdir**: 13-25 yaş, "friendslop" (Lethal Company,
  Content Warning, Chained Together) auditoriyası; AZ/TR bazarında bu janr
  praktiki olaraq boşdur — bu, ən böyük üstünlükdür.
- **Giriş maneəsi sıfırdır**: qeydiyyat olmadan "qonaq kimi" oynamaq → yayım
  zamanı "linki aç, oyna" çağırışı işləyir.

**Bal itkisi**
- **Brend identifikasiyası zəifdir**: loqo və ad PUBG assosiasiyası yaradır;
  özünəməxsus "maskot" və ya imza vizual yoxdur (demonun qasqası maskot ola
  bilər, amma istifadə olunmur).
- **Sosial sübut (social proof) mexanizmi yoxdur**: klip paylaşma, nəticə kartı
  yaratma, "dostunu dəvət et və hər ikiniz qızıl qazanın" dövrəsi yoxdur.
- **Mağazalaşdırma yoxdur**: heç bir monetizasiya/brənd inteqrasiyası planı
  görünmür — investor üçün "gəlir modeli" cavabı boşdur.
- **SEO/discovery**: statik oyundur, axtarışda tapılma kanalı yoxdur; yalnız
  birbaşa link və paylaşma ilə yayılır.

---

## Yekun

| Meyar | Bal | Maksimum |
|---|---|---|
| 1️⃣ Fikrin keyfiyyəti | 25 | 30 |
| 2️⃣ Reallaşdırıla bilməsi | 19 | 20 |
| 3️⃣ MVP hissiyatı | 24 | 30 |
| 4️⃣ Marketinq potensialı | 16 | 20 |
| **CƏMİ** | **84** | **100** |

**Bir cümləlik hökm**: texniki cəhətdən ən güclü tərəfi *icra* (build-siz, sağlam
arxitektura), ən zəif tərəfi isə *məzmun dərinliyi və brend kimliyi*dir. Növbəti
investisiya məhz bu ikisinə yönəlməlidir.

**Ən yüksək prioritetli 3 addım**
1. **Fənəri mərkəzi mexanizmə çevir** — batareyanı "söndür/qənaət et" seçimi,
   qaranlıqda zombilərin səni görməməsi. Bu, birjalı oyunu unikal edər.
2. **Nəticə kartı + dəvət dövrəsi** — oyun sonunda paylaşıla bilən şəkil
   (ötürmə/qələbə, dalğa, komanda) və "dostunu gətir, ikiniz qızıl qazanın".
3. **Labirenti bitir və ya çıxar** — yarımçıq rejim bütün məhsulun keyfiyyət
   qavrayışını aşağı salır.
