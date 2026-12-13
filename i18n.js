/* ============================================================
   SON ZONA — iki dil dəstəyi (Azərbaycan / Türk)
   ------------------------------------------------------------
   Sözlük AZ mənbə mətnini Türk mətninə çevirir. Səhifədəki statik
   mətn bir dəfə gəzilir; sonradan yaranan sətirlər (dostlar, dəvətlər,
   toast, oyun feed-i) MutationObserver ilə tərcümə olunur.

   Dizayn qaydası: heç bir funksiya xəta atmır. Sözlükdə olmayan mətn
   olduğu kimi qalır — yeni mətn əlavə etmək tərcüməni poza bilməz.
   ============================================================ */
(function (global) {
  'use strict';

  var TR = {
    /* ---------------- HUD ---------------- */
    'Dalğa': 'Dalga',
    'Zaman': 'Süre',
    'Oflayn': 'Çevrimdışı',
    'zombi': 'zombi',
    'Sağ qalan:': 'Kalan:',
    'Fırtına': 'Fırtına',
    'Oyunçular': 'Oyuncular',
    'Onlayn': 'Çevrimiçi',

    /* ---------------- kimlik kartı ---------------- */
    'Misafir': 'Misafir',
    'KOPYALA': 'KOPYALA',
    'Rekor': 'Rekor',

    /* ---------------- dostlar ---------------- */
    'DOSTLAR': 'ARKADAŞLAR',
    'oflayn': 'çevrimdışı',
    '0 onlayn': '0 çevrimiçi',
    'onlayn': 'çevrimiçi',
    'Hələ dostun yoxdur.': 'Henüz arkadaşın yok.',
    'ilə istifadəçi adı və ya ID əlavə et.': 'ile kullanıcı adı veya ID ekle.',
    'AÇIQ OTAGLAR': 'AÇIK ODALAR',
    'Hazırda açıq otaq yoxdur.': 'Şu anda açık oda yok.',
    'Oynayır': 'Oynuyor',
    'QƏBUL': 'KABUL',
    'DƏVƏT': 'DAVET',
    'DOST': 'ARKADAŞ',
    'GÖNDƏRİLDİ': 'GÖNDERİLDİ',
    'ƏLAVƏ ET': 'EKLE',
    'Yenilə': 'Yenile',

    /* ---------------- rejim seçimi ---------------- */
    'MADENÇİ': 'MADENCİ',
    'ZOMBİ': 'ZOMBİ',
    'Dalğalar': 'Dalgalar',
    'BATTLE ROYALE': 'BATTLE ROYALE',
    '12 oyunçu': '12 oyuncu',
    'LABİRENT': 'LABİRENT',
    'Fərdi / Koop': 'Tekil / Koop',
    'TƏK OYNA': 'TEK OYNA',
    'Zombi dalğaları': 'Zombi dalgaları',
    'OTAQ': 'ODA',
    'Aç / Qoşul': 'Aç / Katıl',
    'MAĞAZA': 'MAĞAZA',
    'OYNA': 'OYNA',
    'Zombi dalğaları · dostlarınla': 'Zombi dalgaları · arkadaşlarınla',
    'Botlara qarşı': 'Botlara karşı',
    'Təkbaşına': 'Tek başına',
    'Açarı tap, çıxışa çat': 'Anahtarı bul, çıkışa ulaş',
    '12 oyunçu · fırtına': '12 oyuncu · fırtına',

    /* ---------------- otaq ---------------- */
    'Rejim': 'Mod',
    'Savaş': 'Savaş',
    'Labirent': 'Labirent',
    'Tutum': 'Kapasite',
    'OTAĞ YARAT': 'ODA OLUŞTUR',
    'Otaq kodun var?': 'Oda kodun var mı?',
    'QOŞUL': 'KATIL',
    'Otaq kodu': 'Oda kodu',
    'Kopyala': 'Kopyala',
    'BAŞLAT': 'BAŞLAT',
    'Otaqdan çıx': 'Odadan çık',
    'host': 'host',
    'oyunçu': 'oyuncu',
    'Sən': 'Sen',

    /* ---------------- dəvətlər ---------------- */
    'DƏVƏTLƏR': 'DAVETLER',
    'Gələn dəvət yoxdur.': 'Gelen davet yok.',
    'DOST DƏVƏT ET': 'ARKADAŞ DAVET ET',
    'SÜRƏTLİ OTAQ': 'HIZLI ODA',
    'Son qalan qazanır': 'Son kalan kazanır',
    'KÖMƏK': 'YARDIM',
    'TAM EKRAN': 'TAM EKRAN',

    /* ---------------- giriş / qeydiyyat ---------------- */
    'GİRİŞ ET': 'GİRİŞ YAP',
    'QEYDİYYATDAN KEÇ': 'KAYIT OL',
    'Dost əlavə et, otaq qur və birlikdə oyna.': 'Arkadaş ekle, oda kur ve birlikte oyna.',
    'Hesab yarat: dostların səni tapa bilsin.': 'Hesap oluştur: arkadaşların seni bulabilsin.',
    'Giriş': 'Giriş',
    'Qeydiyyat': 'Kayıt',
    'E-poçt': 'E-posta',
    'İstifadəçi adı': 'Kullanıcı adı',
    'Şifrə': 'Şifre',
    'Qonaq kimi davam et': 'Misafir olarak devam et',
    'Şifrəmi unutdum': 'Şifremi unuttum',
    'GÖZLƏ…': 'BEKLE…',

    /* ---------------- ayarlar ---------------- */
    'AYARLAR': 'AYARLAR',
    'Səs, görüntü və oyun ayarları': 'Ses, görüntü ve oyun ayarları',
    'Ümumi': 'Genel',
    'Səs': 'Ses',
    'Oyun': 'Oyun',
    'Hesab': 'Hesap',
    'Dil': 'Dil',
    'Azərbaycan dili': 'Azerice',
    'Türkçe': 'Türkçe',
    'Tam ekran': 'Tam ekran',
    'Oyunu tam ekranda oyna': 'Oyunu tam ekranda oyna',
    'Ekran silkələnməsi': 'Ekran sarsıntısı',
    'Zərbələrdə kamera titrəməsi': 'Darbelerde kamera titremesi',
    'Aşağı qrafika': 'Düşük grafik',
    'Zəif cihazlarda daha axıcı oyun': 'Zayıf cihazlarda daha akıcı oyun',
    'Musiqi': 'Müzik',
    'Menyu və döyüş musiqisi': 'Menü ve savaş müziği',
    'Səs effektləri': 'Ses efektleri',
    'Silah və mühit səsləri': 'Silah ve ortam sesleri',
    'Səs səviyyəsi': 'Ses seviyesi',
    'Çətinlik': 'Zorluk',
    'Asan': 'Kolay',
    'Normal': 'Normal',
    'Çətin': 'Zor',
    'Qaçış sürəti': 'Koşu hızı',
    'Nişan köməyi': 'Nişan yardımı',
    'Dəqiqliyi artırır': 'İsabeti artırır',
    'Avtomatik atəş': 'Otomatik ateş',
    'Düyməni basılı tutanda ardıcıl atəş': 'Tuşu basılı tutunca sürekli ateş',
    'Toxunma idarəsi': 'Dokunmatik kontrol',
    'Mobil üçün ekran düymələri': 'Mobil için ekran tuşları',
    'Qaydaları göstər': 'Kuralları göster',
    'Durum': 'Durum',
    'Giriş edilib': 'Giriş yapıldı',
    'Giriş edilməyib': 'Giriş yapılmadı',
    'Qonaq': 'Misafir',
    'GİRİŞ / QEYDİYYAT': 'GİRİŞ / KAYIT',
    'HESABI DƏYİŞ': 'HESABI DEĞİŞTİR',
    'Çıxış et': 'Çıkış yap',

    /* ---------------- qaydalar ---------------- */
    'QAYDALAR': 'KURALLAR',
    'Necə oynanır, nələrə diqqət yetirmək lazımdır': 'Nasıl oynanır, nelere dikkat etmek gerekir',
    'Zombi Dalğaları': 'Zombi Dalgaları',
    'Hər dalğa daha kalabalıq, daha güclü gəlir.': 'Her dalga daha kalabalık ve daha güçlü gelir.',
    'Dalğa bitəndə canının bir hissəsi və mərmi bərpa olunur.':
      'Dalga bitince canının bir kısmı ve mermi yenilenir.',
    'Hər 5-ci dalğada': 'Her 5. dalgada',
    'nəhəng': 'dev',
    ', hər 10-cu dalğada': ', her 10. dalgada',
    'sürü başçısı': 'sürü lideri',
    'gəlir.': 'gelir.',
    'Fırtına halqası daralır, çöldə canın daim azalır.':
      'Fırtına halkası daralır, dışarıda canın sürekli azalır.',
    'Son qalan oyunçu qazanır.': 'Son kalan oyuncu kazanır.',
    'Sandıq, hava yardımı və zireh yığ.': 'Sandık, hava yardımı ve zırh topla.',
    'Açarı tap, çıxışa çat.': 'Anahtarı bul, çıkışa ulaş.',
    'Dostlarınla eyni xəritədə irəliləyin.': 'Arkadaşlarınla aynı haritada ilerleyin.',
    'Fənər batareyasını qənaətlə işlət.': 'Fener pilini tasarruflu kullan.',
    'İdarəetmə': 'Kontroller',
    'hərəkət': 'hareket',
    'vur / atəş aç': 'vur / ateş et',
    'sandıq aç,': 'sandık aç,',
    'silah dəyiş': 'silah değiştir',
    'silah seç,': 'silah seç,',
    'fasilə': 'mola',
    'Çoxoyunçulu': 'Çok oyunculu',
    'Otaq yarat': 'Oda oluştur',
    'ilə kod al, dostların kodu daxil etsin.': 'ile kod al, arkadaşların kodu girsin.',
    'Dostlarını': 'Arkadaşlarını',
    'Dəvət et': 'Davet et',
    'ilə otağa çağır.': 'ile odaya çağır.',
    'Otağın rejimi sabitdir — otaqda başqa rejim seçilə bilməz.':
      'Odanın modu sabittir — odada başka mod seçilemez.',
    'ANLADIM': 'ANLADIM',

    /* ---------------- dost əlavə et ---------------- */
    'DOST ƏLAVƏ ET': 'ARKADAŞ EKLE',
    'İstifadəçi adı və ya ID ilə axtar': 'Kullanıcı adı veya ID ile ara',
    'AXTAR': 'ARA',
    'Axtarmaq üçün ən azı 2 simvol yaz.': 'Aramak için en az 2 karakter yaz.',
    'İstifadəçi tapılmadı.': 'Kullanıcı bulunamadı.',
    'Axtarılır…': 'Aranıyor…',

    /* ---------------- mağaza ---------------- */
    'Qazandığın qızılı yeni görünüş və gücə çevir.':
      'Kazandığın altını yeni görünüm ve güce dönüştür.',
    'Görünüş': 'Görünüm',
    'Silahlar': 'Silahlar',
    'Perklər': 'Perkler',
    'BAĞLA': 'KAPAT',
    'SEÇİLİB': 'SEÇİLİ',
    'SEÇ': 'SEÇ',
    'Kifayət qızıl yoxdur — daha çox oyna.': 'Yeterli altın yok — daha çok oyna.',

    /* ---------------- fasilə / nəticə ---------------- */
    'FASİLƏ': 'MOLA',
    'Mərhələ': 'Aşama',
    'Vaxt': 'Süre',
    'Can': 'Can',
    'Batareya': 'Pil',
    'DAVAM ET': 'DEVAM ET',
    'Bölməni yenidən başlat': 'Bölümü yeniden başlat',
    'Ana menyu': 'Ana menü',
    'ÇIXIŞ TAPILDI': 'ÇIKIŞ BULUNDU',
    'Fənər hələ də yanır. Daha dərinə en.': 'Fener hâlâ yanıyor. Daha derine in.',
    'Qızıl': 'Altın',
    'NÖVBƏTİ BÖLMƏ': 'SONRAKİ BÖLÜM',
    'Space ilə də keçə bilərsən.': 'Space ile de geçebilirsin.',
    'OYUN BİTDİ': 'OYUN BİTTİ',
    'Qaranlığın canlıları səni tapdı.': 'Karanlığın canlıları seni buldu.',
    'YENİDƏN CƏHD ET': 'TEKRAR DENE',
    'YENİDƏN OYNA': 'TEKRAR OYNA',
    'Yüklənir…': 'Yükleniyor…',

    /* ---------------- dinamik: lobi ---------------- */
    'İcra olunur…': 'İşleniyor…',
    'Çoxoyunçulu hazırdır': 'Çok oyunculu hazır',
    'Qoşulur…': 'Bağlanıyor…',
    'Bağlantı xətası · yenidən cəhd et': 'Bağlantı hatası · tekrar dene',
    'bağlı': 'bağlı',
    'qoşulur…': 'bağlanıyor…',
    'bərpa olunur…': 'yenileniyor…',
    'xəta': 'hata',
    'hazır': 'hazır',
    'qonaq': 'misafir',
    'Yeniləndi': 'Yenilendi',
    'ID kopyalandı.': 'ID kopyalandı.',
    'Qızıl qazanmaq üçün oyna!': 'Altın kazanmak için oyna!',
    'Əvvəlcə hesabına giriş et.': 'Önce hesabına giriş yap.',
    'Artıq dostsunuz!': 'Artık arkadaşsınız!',
    'Dostluq istəyi göndərildi.': 'Arkadaşlık isteği gönderildi.',
    'İstək qəbul edildi.': 'İstek kabul edildi.',
    'İstək rədd edildi.': 'İstek reddedildi.',
    'Əvvəlcə otaq yarat və ya bir otağa qoşul.': 'Önce oda oluştur veya bir odaya katıl.',
    'Artıq bir otaqdasan. Əvvəlcə otaqdan çıx.': 'Zaten bir odadasın. Önce odadan çık.',
    'Artıq bir otaqdasan.': 'Zaten bir odadasın.',
    'Otaq rejimi kilidlidir — əvvəlcə otaqdan çıx.': 'Oda modu kilitli — önce odadan çık.',
    'Rejimi otaq sahibi müəyyən edir.': 'Modu oda sahibi belirler.',
    'Tutumu otaq sahibi dəyişir.': 'Kapasiteyi oda sahibi değiştirir.',
    'Oyunu otaq sahibi başladır. Onu gözlə.': 'Oyunu oda sahibi başlatır. Onu bekle.',
    'Oyunu otaq sahibi başladır.': 'Oyunu oda sahibi başlatır.',
    'Otaqdan çıxdın.': 'Odadan çıktın.',
    'Əvvəlcə otaq yarat.': 'Önce oda oluştur.',
    'Dost siyahısından DƏVƏT düyməsinə bas.': 'Arkadaş listesinden DAVET tuşuna bas.',
    'Otaq kodu 6 simvol olmalıdır.': 'Oda kodu 6 karakter olmalıdır.',
    'Otaq artıq açıq deyil.': 'Oda artık açık değil.',
    'Bulud bağlantısı yoxdur — qonaq kimi davam et.':
      'Bulut bağlantısı yok — misafir olarak devam et.',
    'Bulud kitabxanası yüklənmədi — qonaq rejimi.':
      'Bulut kütüphanesi yüklenmedi — misafir modu.',
    'Əvvəlcə e-poçt ünvanını yaz.': 'Önce e-posta adresini yaz.',
    'Sıfırlama bağlantısı e-poçtuna göndərildi.': 'Sıfırlama bağlantısı e-postana gönderildi.',
    'Düzgün e-poçt daxil et.': 'Geçerli bir e-posta gir.',
    'Şifrə ən azı 6 simvol olmalıdır.': 'Şifre en az 6 karakter olmalıdır.',
    'İstifadəçi adı 3–16 simvol; hüruf, rəqəm və _ ola bilər.':
      'Kullanıcı adı 3–16 karakter; harf, rakam ve _ olabilir.',
    'Təsdiq bağlantısı e-poçtuna göndərildi. Təsdiqlədikdən sonra giriş et.':
      'Onay bağlantısı e-postana gönderildi. Onayladıktan sonra giriş yap.',
    'İstifadəçi adı yeniləndi.': 'Kullanıcı adı güncellendi.',
    'İstifadəçi adı üçün giriş etməlisən.': 'Kullanıcı adı için giriş yapmalısın.',
    'Çıxış edildi.': 'Çıkış yapıldı.',
    'Yeni dostluq sorğusu!': 'Yeni arkadaşlık isteği!',
    'Yalnız dostlarını dəvət edə bilərsən.': 'Sadece arkadaşlarını davet edebilirsin.',
    'Bu ad artıq götürülüb.': 'Bu ad zaten alınmış.',
    'Otaq tapılmadı. Kodu yoxla.': 'Oda bulunamadı. Kodu kontrol et.',
    'Otaq doludur.': 'Oda dolu.',
    'Bu istifadəçi artıq dostundur.': 'Bu kullanıcı zaten arkadaşın.',

    /* ---------------- dinamik: oyun ---------------- */
    'Dalğalar başlayır. Sağ qal!': 'Dalgalar başlıyor. Hayatta kal!',
    's fasilə': 'sn mola',
    'Dalğa bitdi. Can bərpa olundu.': 'Dalga bitti. Can yenilendi.',
    'Səhraya düşdün — silah tap və sağ qal': 'Sahaya indin — silah bul ve hayatta kal',
    'SON ZONA — 12 oyunçu, bir qalib': 'SON ZONA — 12 oyuncu, tek kazanan',
    'HALQA DARALIR — içəri qaç': 'HALKA DARALIYOR — içeri koş',
    'Fırtına halqası daralmağa başladı': 'Fırtına halkası daralmaya başladı',
    'Fırtınadasan! Halqaya qayıt': 'Fırtınadasın! Halkaya dön',
    'Fırtına halqası səni uddu.': 'Fırtına halkası seni yuttu.',
    'Səhrada yıxıldın.': 'Sahada düştün.',
    'Oyun dayandırıldı.': 'Oyun durduruldu.',
    'SƏHRADA YIXILDIN': 'SAHADA DÜŞTÜN',
    'ZOMBİLƏR SƏNİ UDDU': 'ZOMBİLER SENİ YUTTU',
    'ZONADAN ÇIXDIN': 'ZONADAN ÇIKTIN',
    'SON ZONA QALİBİ': 'SON ZONA ŞAMPİYONU',
    'SON SAĞ QALAN': 'SON KALAN',
    'SÜRÜ DƏF EDİLDİ': 'SÜRÜ PÜSKÜRTÜLDÜ',
    'Öldürmə': 'Öldürme',
    'Yer': 'Sıra',
    'Səhrada tək sən qaldın.': 'Sahada tek sen kaldın.',
    'Bütün dalğaları dəf etdin. Daha çox oyunçu ilə onlayn cəhd et.':
      'Tüm dalgaları püskürttün. Daha çok oyuncuyla çevrimiçi dene.',
    'Halqa səni udmadı — səhranın son sağ qalanı sənsən.':
      'Halka seni yutmadı — sahanın son kalanı sensin.',
    'Zərbə aldın': 'Darbe aldın',
    'Diqqətli ol!': 'Dikkatli ol!',
    'Tikan tələsi!': 'Diken tuzağı!',
    'Batareya bitdi. Qaranlıq!': 'Pil bitti. Karanlık!',
    'Komanda yoldaşı yaralandı': 'Takım arkadaşı yaralandı',
    'Komanda yoldaşı yıxıldı': 'Takım arkadaşı düştü',
    'qoşuldu': 'katıldı',
    'əlaqəni itirdi': 'bağlantıyı kaybetti',
    'öldü': 'öldü',
    'fırtına': 'fırtına',
    'WASD hərəkət · Space atəş · E sandıq · Q silah · Esc fasilə':
      'WASD hareket · Space ateş · E sandık · Q silah · Esc mola',
    'Əvvəlcə otağa qoşul': 'Önce odaya katıl',
    'Ox': 'Ok',
    'Güllə': 'Mermi',
    'Patron': 'Fişek',
    'Fişəng': 'Fişek',
    'yaxın döyüş': 'yakın dövüş',
    'atəş açdı': 'ateş açtı',
    'səni dişlədi!': 'seni ısırdı!',
    'Zərbə endirdi!': 'Darbe indirdi!',
    'Qaranlıq canlısı!': 'Karanlık canlısı!'
  };

  var lang = 'az';

  // yaddaş: node -> { src, tr }. Yalnız tərcümə olunmuş düyünlər üçün.
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  function t(str) {
    if (typeof str !== 'string') return str;
    if (lang === 'az') return str;
    var key = norm(str);
    if (!key) return str;
    if (TR[key] != null) return TR[key];
    // Uzun açarlarla qismən uyğunluq: "Dalğa 3: 12 zombi" kimi birləşmiş mətn.
    // Açar 4 simvoldan qısa olsa, təsadüfi uyğunluq riski var — onları atırıq.
    var best = null, bestLen = 0;
    for (var k in TR) {
      if (!Object.prototype.hasOwnProperty.call(TR, k)) continue;
      if (k.length < 6) continue;
      if (key.indexOf(k) !== -1 && k.length > bestLen) { best = k; bestLen = k.length; }
    }
    if (best != null) return key.split(best).join(TR[best]);
    return str;
  }

  var ATTRS = ['placeholder', 'title', 'aria-label'];

  function trNode(node) {
    if (lang !== 'tr') return;
    var st = node.__sz;
    if (st && st.tr != null && node.nodeValue === st.tr) return;   // artıq tərcümə olunub
    var src = node.nodeValue;
    if (!src || !norm(src)) return;
    var out = t(src);
    node.__sz = { src: src, tr: out };
    if (node.nodeValue !== out) node.nodeValue = out;
  }

  function restoreNode(node) {
    var st = node.__sz;
    if (!st || st.tr == null) return;
    if (node.nodeValue === st.tr) node.nodeValue = st.src;
  }

  function trAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i];
      if (!el.getAttribute) continue;
      var val = el.getAttribute(a);
      if (val == null) continue;
      var st = el.__szA || (el.__szA = {});
      if (lang === 'az') {
        if (st[a] != null && val === st[a].tr) el.setAttribute(a, st[a].src);
        continue;
      }
      if (st[a] && val === st[a].tr) continue;
      var out = t(val);
      st[a] = { src: val, tr: out };
      if (out !== val) el.setAttribute(a, out);
    }
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { trNode(root); return; }
    if (root.nodeType !== 1) return;
    var tag = (root.tagName || '').toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'canvas' || tag === 'svg') return;
    trAttrs(root);
    var kids = root.childNodes;
    for (var i = 0; i < kids.length; i++) walk(kids[i]);
  }

  function walkRestore(root) {
    if (!root) return;
    if (root.nodeType === 3) { restoreNode(root); return; }
    if (root.nodeType !== 1) return;
    var tag = (root.tagName || '').toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'canvas' || tag === 'svg') return;
    trAttrs(root);
    var kids = root.childNodes;
    for (var i = 0; i < kids.length; i++) walkRestore(kids[i]);
  }

  var observer = null;

  function startObserver() {
    if (observer || typeof MutationObserver !== 'function' || !document.body) return;
    observer = new MutationObserver(function (list) {
      if (lang !== 'tr') return;
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === 'childList') {
          for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
        } else if (m.type === 'characterData') {
          trNode(m.target);
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function apply(root) {
    var node = root || document.body;
    if (!node) return;
    if (lang === 'tr') { walk(node); startObserver(); }
    else walkRestore(node);
    if (document.title) {
      if (!document.__szTitle) document.__szTitle = document.title;
      document.title = lang === 'az' ? document.__szTitle : t(document.__szTitle);
    }
    document.documentElement.lang = lang === 'tr' ? 'tr' : 'az';
  }

  function setLang(next) {
    var want = next === 'tr' ? 'tr' : 'az';
    if (want === lang) { apply(document.body); return lang; }
    lang = want;
    try { localStorage.setItem('sonzona.lang', lang); } catch (e) { }
    apply(document.body);
    try { global.dispatchEvent(new CustomEvent('sz:lang', { detail: { lang: lang } })); } catch (e) { }
    return lang;
  }

  try {
    var saved = localStorage.getItem('sonzona.lang');
    if (saved === 'tr') lang = 'tr';
  } catch (e) { }

  global.SZI18N = {
    t: t,
    setLang: setLang,
    lang: function () { return lang; },
    apply: function () { apply(document.body); },
    dictionary: TR
  };
  global.T = t;

  function boot() {
    apply(document.body);
    if (lang === 'tr') startObserver();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
