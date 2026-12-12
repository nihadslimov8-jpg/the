# Ember Labyrinth — İdeya Bazası

Bu fayl **tətbiq edilməyib**. Sadəcə oyunu daha maraqlı etmək və oyunçunu
daha uzun saxlamaq üçün ideyalar toplusudur. İstənilən vaxt seçib tətbiq etmək olar.

---

## 1. Oyunçunu saxlamağın əsas prinsipi

Oyunçunu oyunda saxlayan 4 şey var:

1. **Qısa dövrə** (30-90 saniyə): bir addım at, bir şey tap, bir qorxu yaşa.
2. **Nəticə hissi**: hər cəhd bir şey qazandırır (qızıl, bacarıq, açılmış əşya).
3. **Gözlənilməzlik**: növbəti otaqda nə olacağını bilməmək.
4. **İtirmək qorxusu**: "az qaldı, bir də cəhd edim".

Aşağıdaki ideyalar bu 4 prinsipə xidmət edir.

---

## 2. Qısa dövrəni gücləndirən ideyalar (asan, təsirli)

- **Otaq təmizləmə mükafatı.** Bir otaqdakı bütün düşmənləri öldürəndə kiçik
  sandıq açılır. Oyunçu "bu otağı təmizləyim" qərarı verir, sadəcə qaçmır.
- **Yaxın qaçış anları.** Can 1-ə düşəndə ekran kənarı qırmızı pulsasiya etsin
  və ürək döyüntüsü səsi gəlsin. Bu, oyunçunu "bir də cəhd edim" deməyə aparır.
- **Kombo sayğacı.** 6 saniyə içində 3 düşmən öldürəndə "x2 qızıl" yazısı.
  Sürətli, aqressiv oynamağı mükafatlandırır.
- **Tapmacalı qapı.** Açarı tapandan sonra çıxışa gedən yolda bir qapı olsun ki,
  yalnız müəyyən sayda qızılla açılsın. Oyunçu qızılı xərcləməyə dəyər görsün.

---

## 3. Uzunmüddətli irəliləyiş (retention)

- **Qalıcı yüksəlişlər.** Hər ölümdən sonra toplanan "qığılcım" (ember) xalları
  ilə daimi təkmilləşdirmə: +1 can, daha böyük fənər radiusu, başlanğıc silahı.
  Bu, uduzmağı da faydalı edir — oyunçu növbəti cəhdə həvəslə qayıdır.
- **Silah ustalığı.** Hər silahla 50 öldürmə → kiçik bonus (daha sürətli atəş,
  daha az mərmi xərci). Rəqəm görünsün, oyunçu "bitirmək" istəsin.
- **Gündəlik labirint.** Gündə bir dəfə xüsusi toxumlu xəritə, hamı üçün eyni.
  Lider cədvəli olmasa da, "bu günkü xəritəni keçdim" hissi güclü motivasiyadır.
- **Nailiyyətlər.** 20-30 sadə nailiyyət: "ilk dəfə açar tap", "heç zərər almadan
  mərhələ keç", "5 düşməni bir kombo ilə öldür". Profil pəncərəsində göstər.

---

## 4. Ko-op-u daha maraqlı edən ideyalar

- **Yoldaşı diriltmək.** Dostun yıxılanda onun yanına get və 2 saniyə basılı saxla.
  Bu, komanda oyununu həqiqi komanda oyununa çevirir.
- **Rol seçimi.** Otağa girəndə rol seç: *Fənərçi* (daha geniş işıq),
  *Ovçu* (silah zərəri +), *Yükdaşıyan* (daha çox mərmi). 3 nəfərlik komanda
  üçün ideal tarazlıq.
- **Bölünmüş işıq.** İki oyunçu uzaqlaşanda hər ikisinin fənəri yanar, amma
  aralarında qaranlıq qalır — bu, "birlikdə qal" psixologiyası yaradır.
- **Səsli nişan.** Komanda yoldaşına ekranda işarə qoya biləsən ("bura gəl",
  "təhlükə"). Səs olmadan da koordinasiya mümkün olur.

---

## 5. Atmosfer və "canlı dünya" hissi

- **Səssizcə dəyişən zindan.** Uzaqda qapı çırpılması, damcı səsi, nəfəs.
  Oyunçunu narahat edir, amma qorxutmadan.
- **İşığın iz qoyması.** Oyunçu keçdiyi yerdə 2 saniyəlik zəif isti iz qalsın.
  Vizual olaraq "buradan keçdim" hissi yaranır.
- **Düşmənin danışığı.** Döyüşdən əvvəl qara quş qısa "qışqırsın", sonra hücum etsin.
  Sürpriz azalır, ədalət hissi artır.
- **Hava effektləri.** Bəzi mərhələlərdə toz fırtınası, bəzilərində duman.
  Xəritə eyni olsa da, hər mərhələ fərqli görünür.

---

## 6. Sosial / paylaşma (heç bir backend lazım deyil)

- **Nəticə kartı.** Ölüm ekranında "Mərhələ 7, 12 öldürmə, 340 qızıl" şəklində
  gözəl bir kart. `html2canvas` ilə şəkil kimi yüklənsin, oyunçu paylaşa bilsin.
- **Dost dəvəti linki.** `?room=A1B2C3` linki paylaşanda lobbi avtomatik dolsun.
- **Lider cədvəli (yerli).** Brauzerdə saxlanan ən yaxşı 5 nəticə. Server lazım deyil.
- **Klip anı.** Kombo və ya yaxın qaçış anında 3 saniyəlik "highlight" göstərişi.

---

## 7. Performans və rahatlıq (artıq qismən edildi)

- **Adaptiv keyfiyyət.** FPS 40-dan aşağı düşəndə işıq keçidini avtomatik
  yumşalt. Artıq keşlənmiş glow sprite-lər var, növbəti addım budur.
- **Oyunçunun sürət seçimi.** "Rahat" / "Sürətli" rejim — kimsə yavaş, kimsə
  sürətli oynamaq istəyir. Sadəcə `MOVE_MS` dəyərini dəyişmək kifayətdir.
- **Klaviatura və toxunma bərabərliyi.** Toxunma kontrolunda da kombo və
  silah dəyişmə rahat olsun.

---

## 8. Vacib xəbərdarlıq (dizayn tələləri)

- **Çox mürəkkəblik öldürür.** Bir dəfəyə 1-2 sistem əlavə et, oyunçuların
  necə oynadığına bax, sonra davam et.
- **Cəza çox olmasın.** Permadeath yaxşıdır, amma daimi irəliləyiş olmadan
  oyunçu 3 cəhddən sonra çıxır.
- **Gizli məlumat yorur.** Oyunçu nə üçün öldüyünü anlamalıdır. Ədalətli ölüm > sürpriz ölüm.
- **UI həddindən artıq dolu olmasın.** Ekranda hər şey birdən görünməsin;
  vacib olan öndə, qalanı detaldadır.

---

## 9. Prioritet sırası (əgər başlasan)

1. Otaq təmizləmə mükafatı (ən asan, ən böyük təsir)
2. Kombo sayğacı
3. Yoldaşı diriltmək (ko-op üçün)
4. Qalıcı yüksəlişlər (qığılcım xalları)
5. Rol seçimi
6. Gündəlik labirint
