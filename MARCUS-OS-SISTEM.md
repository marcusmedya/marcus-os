# Marcus OS — Sistem Envanteri

Bu belge **şu anda çalışan sistemin tam dökümü**: hangi uç ne yapıyor, hangi modül
neyi sahipleniyor, veri belgesinde ne var, hangi ekran neyi okuyup yazıyor.

`CLAUDE.md`'den farkı: orası her oturumda okunan, "bilmeden dokunulursa bir şey
kırılır" bilgisini taşıyan kısa dosya. Burası envanter — arandığında bakılır.
Değişiklik geçmişi ve gerekçeler `README.md`'de.

**Her teknik iddia koddan doğrulandı.** Bir cümle koda uymuyorsa kod haklıdır ve bu
belge yanlıştır; düzeltilmesi gerekir.

---

## 1. Mimari

```
Tarayıcı (React 18 + Vite SPA)
    │  fetch
    ▼
Vercel serverless fonksiyonları  (api/*.js — 11 dosya, sınır 12)
    │
    ▼
Upstash Redis (@vercel/kv)
    └── marcus-os-data  ←  TÜM uygulama verisi TEK bir JSON belgesi
```

Yan sistemler: **Google Drive** (dosya deposu, iki ayrı kimlik), **Resend** (e-posta),
**Vercel Cron** (gece yedeği + günlük hatırlatma).

Kod ve arayüz tamamen Türkçe — değişken ve fonksiyon adları dahil.

### Dosya düzeni

| Klasör | İçerik |
|---|---|
| `src/` | React arayüzü (Vite ile derlenir) |
| `api/` | Serverless fonksiyonlar — **her dosya bir fonksiyon**, Hobby sınırı 12 |
| `lib/` | Ortak mantık — hem `api/` hem `src/` buradan import eder, **fonksiyon sayılmaz** |
| `testler/` | 118 test dosyası (t1…t118) + 27 statik denetim betiği |
| `.claude/` | Claude Code katmanı — komutlar, ajanlar ve uzmanlık skill'leri (denetim 26 bayatlamayı sınar) |

En büyük dosyalar: `src/App.jsx` (9.653), `src/CekimEditTakibi.jsx` (2.734),
`api/data.js` (2.008), `src/musteriPaneli.jsx` (1.383), `src/tema.jsx` (1.039).

---

## 2. Uçlar — `api/`

11 fonksiyon kullanılıyor, sınır 12. **Yeni yetenek yeni dosya açmaz**; mevcut bir uca
yeni bir `action` eklenir. `api/data.js` içindeki `driveAction`, `authAction`,
`onizlemeAction`, `musteriAction` bu yüzden var.

### `api/data.js` (2.008 satır) — ana uç

Uygulamanın kalbi. Tek dosyada beş ayrı sorumluluk taşıyor, çünkü her biri ayrı dosya
olsa fonksiyon sınırı aşılırdı.

**GET** — veriyi okur. Rol'e göre süzer:
- `owner` → belgenin tamamı
- `staff` → izinlerine ve marka kilidine göre süzülmüş (`markayaGoreSuz`), `_alanSurumleri` dahil
- `musteri` → yalnızca `musteriGorunumuUret` projeksiyonu
- `?video=` → video akışı jetonuyla Drive'dan video akıtır

**POST (gövde)** — belgeyi yazar. `guvenliGuncelle` üzerinden, alan bazlı sürüm
kontrolü ve kimlik onarımıyla.

**POST `authAction`** — `girisBasla` · `kodDogrula` · `cikis` · `tumCihazlardanCikis` ·
`kilidiAc`. İki adımlı doğrulama, oturum jetonu, hız sınırı (yalnızca giriş
denemelerinde).

**POST `driveAction`** — `yuklemeBasla` · `yuklemeBitti` · `yuklemeIptal` · `medyaSil` ·
`kucukResim` · `klasorDurumu` · `duzeneAl`. Dosya yükleme oturumu, önizleme, silme.

**POST `onizlemeAction`** — `gorsel` · `videoJetonu`. Müşteri ve personelin kendi
markasının önizlemesini alması.

**POST `sistemAction`** — `saglik`. **Yalnızca yönetici.** Belge ölçümü (toplam boyut,
en çok yer kaplayan alanlar, kayıt sayıları), fonksiyon sayısı, ortam değişkenlerinin
**var/yok** durumu ve isteğe bağlı **salt okunur** Drive sağlık kontrolü. Hiçbir şey
yazmaz; sır değeri asla döndürmez; üretim Drive'ında deneme yapmaz.

**POST `ortakAction`** — `asamaIlerlet`. Çözüm ortağının kartı ilerletmesi; şu an
yalnızca `Kontrol Bekliyor` hedefine izin veriliyor ve marka kontrolü yapılıyor.

**POST `musteriAction`** — `onayla` · `revizeIste` · `talepOlustur`. Müşteri panelinin
yazabildiği **tek** üç işlem.

### `api/paylasim.js` (~1000 satır) — paylaşım, stok, şube, üyelik

| Action | Ne yapar |
|---|---|
| `stokDegistir` · `subeStokDegistir` | Stok yazan iç uçlar — **arayüzde elle +/− YOK**, stok kartların yansıması |
| `stokDuzelt` | Mutabakat düzeltmesi — hedef sayıyı **sunucu** hesaplar, tarayıcıdan gelene güvenilmez |
| `cekimSirasiKaydet` | Çekim listesinin elle sırası — marka kilitli hesap merkezî kuralla reddedilir |
| `driveEslestir` | Drive'ın üç durum klasörü ↔ kartlar — tür kırılımı, stok farkı — **salt okuma**, kilit almaz |
| `driveStokUygula` | Genel stoğu Drive'a eşitler — sunucu YENİDEN tarar, istemciden sayı almaz |
| `kartsizdanKartAc` | Kartsız Drive dosyaları için taslak kart açar — kartsız listesini sunucu yeniden hesaplar |
| `gunlukToggle` | Günlük Kontrol işaretleme, stok düşümü, geçmiş kaydı |
| `haftalikEkle` | Haftalık plana kayıt (opsiyonel `subeId`) |
| `haftalikToggle` | Paylaşıldı işaretleme, stok düşümü, kart aşama geçişi |
| `haftalikSil` · `haftalikAltMetin` | Plan silme (**tam geri alma**: aşama, stok, Drive), alt metin |
| `subeEkle` · `subeSil` | Şube yönetimi (aynı ad 409, kayıtlı şube onay ister; silme kart kapsamını AÇMAZ) |
| `subeUcret` | Şubenin aylık ücreti — **yalnızca yönetici** (403), boş gönderilirse alan silinir. Şube ekleme/silme ile birlikte marka toplamını tazeler |
| `markaTemelUcret` | Markanın temel ücreti — **yalnızca yönetici** (403). Şube ücretleriyle aynı blokta girildiği için müşteri formundan değil buradan geçer |
| `uyelikEkle` · `uyelikGuncelle` · `uyelikSil` | Abonelik/üyelik takibi |

**Marka kilidi tek yerde çözülür**: uç, `clientId` / `planId` / `subeId` / `uyelikId` /
`marka` alanlarından hedefin hangi markaya ait olduğunu bulur ve `markaErisimiVarMi`
ile kontrol eder. Action başına ayrı kontrol yazılmıyor — biri unutulurdu.

### `api/manage-staff.js` (240 satır) — personel hesapları
`ekle` · `guncelle` · `sil` · `silByClientId` · `sifreSifirla`.
Şifreler `scrypt` ile tuzlanarak saklanır. Güvenlik defterine yazar.

### `api/client-payment.js` — ödeme ve fatura kayıtları
`addKaydi` · `deleteKaydi` · `setOdemeGunu` · `addFatura` · `deleteFatura`. **Marka kilitli
hesap bu ucu hiç kullanamaz** — veri finansal iç bilgi; izin ayarı yanlış yapılsa bile ikinci
emniyet. Fatura kaydı (`{ ay, no, tarih, tutar, not }`) hesap özetinde "hangi fatura"
sorusunu cevaplar; **ay zorunlu** — ekstre ay bazlı olduğu için aysız fatura hiçbir satıra
düşmez ve sessizce kaybolurdu. Yeni uç açılmadı, mevcut ödeme ucuna eklendi (12 sınırı).

### `api/kasa.js` (125 satır) — şifre kasası
`dogrula` · `degistir`. Kasa şifresi ayrı; **değiştirmeyi yalnızca owner yapabilir.**

### `api/backup.js` — yedek listesi, özet, geri yükleme ve ELLE YEDEK ALMA
`GET` yedekleri listeler ya da tek bir yedeğin içeriğini/özetini verir; `?ozet=1`
ayrıca **ne kaybedileceğini** söyler (`yedekDegerlendir`). `POST` geri yükler.

`POST` + `action: "yedekAl"` — **elle yedek alma.** Belgenin o anki hâlini AYRI ve
EZİLMEYEN bir anahtara yazar: `marcus-os-snapshot-<YYYY-AA-GG>-elle-<SSDD>`. Yeni uç
açılmadı. Önek aynı ailede kaldığı için listeleme, anahtar doğrulaması ve geri yükleme
değişmeden çalışır; ama hiçbir otomatik yazma üstüne gelmez. **Günün otomatik anahtarı
KULLANILAMAZ**: `guvenliYaz` her kayıtta oraya yazıyor, yani orası bir geri dönüş noktası
tutamaz — ilk sürüm bunu yapıyordu ve düğme hiçbir şey üretmiyordu (t114 bölüm 7 ölçüyor).
Ömür **30 gün, açık TTL ile**: `api/data.js`'teki süpürücü adın tarih kısmını `new Date`
ile ayrıştırıyor ve damgalı ad `Invalid Date` verdiği için o kayıt asla silinmezdi.
Yalnızca yönetici — kapı ucun girişinde (`checkAuth` → 401). Kilidi kendisi alır ve **ana
belgeye yazmaz** (`_v` artsaydı açık sekmeler kendini bayat sanardı). `islemId` ile
tekrara dayanıklı: aynı istek iki kez gelirse ikinci yedek oluşmaz ve güvenlik defterine
ikinci satır düşmez (`yedek-elle-alindi`). Bozuk ya da boş belge yedeklenmez. Arayüz:
Ayarlar → Veri → Otomatik Yedekler → "Şimdi yedek al"; liste bu kayıtları **"Elle"**
rozetiyle ve saat:dakika ile ayırt eder. Ölçüm: `testler/t114.mjs` (29 kontrol).

Geri yükleme sistemdeki en tehlikeli yazma. Üç koruma: **yapı doğrulaması** (bozuk ya
da yabancı belge yazılmadan reddedilir), **kilit** (alınamazsa geri yükleme YAPILMAZ),
ve **geri-alma kopyası** (mevcut veri ayrı bir anahtara 30 gün saklanır). Sürüm sayacı
geriye gitmez — açık sekmeler bayatlıklarını anlayabilsin diye.

### `api/daily-backup.js` (112 satır) — gece yedeği
**Cron: her gün 03:00 UTC.** `BACKUP_EMAIL` adres(ler)ine yedek gönderir.
`CRON_SECRET` ile korunur.

### `api/daily-reminders.js` (286 satır) — günlük hatırlatma
**Cron: her gün 15:00 UTC.** Yaklaşan teslimler, geciken ödemeler, biten üyelikler.
`CRON_SECRET` ile korunur.

### `api/notify-job.js` (194 satır) — iş bildirimi
Kartta atanan kişiye "iş atandı" / "durum değişti" e-postası.

### `api/logo.js` (61 satır) — logo sunucusu
Ayarlar'a yüklenen logo veride base64 duruyor; tarayıcı sekmesi, telefon ana ekranı ve
link önizlemeleri gerçek bir görsel ADRESİ istiyor. Bu uç o boşluğu kapatır.

### `api/devir-teslim.js` (130 satır) — devir raporu
Sistem devir belgesini üretir.

**Güvenlik notu — hepsinde ortak:** eskiden "yapılandırma eksikse izin ver" davranışı
vardı. Ölçüldü: `SITE_PASSWORD` tanımsızken uçlar kimliksiz isteklere yanıt veriyordu.
Artık **tanımsızsa kimse giremez.**

---

## 3. Ortak mantık — `lib/`

`lib/` altındaki dosyalar Vercel fonksiyonu **sayılmaz**; istendiği kadar dosya konabilir.

| Modül | Sahiplendiği konu |
|---|---|
| `kv-yaz.js` | **Yazma çekirdeği.** Kilit, alan bazlı sürüm, işlem kimliği, stok otoritesi |
| `islem-kimligi.js` | Aynı işlemin iki kez uygulanmasını engelleyen kimlik kaydı (24 saat) |
| `mesgul-tekrar.js` | Tarayıcı tarafı: 503 `mesgul` ve ağ hatasında otomatik tekrar |
| `kimlik.js` | Kayıt numarası çakışmalarını onarır, türetilmiş alanları ayıklar, yeni kayıtları korur |
| `marka-kilidi.js` | Marka kilidi: okuma süzgeci, yazma birleştirme, `markaninIdsi`, izin daraltma |
| `is-yetkisi.js` | Operasyon kartını kim işleyebilir (yetkiye bakar, atamaya değil) |
| `asamalar.js` | **Aşama tablolarının tek sahibi.** Medya yuvaları, slayt sınırı, kart klasörü adı |
| `stok.js` | Stok motoru: onaya göre artış/düşüş, şube stoğu, toplu kayıp freni |
| `stok-mutabakat.js` | Kartlardan olması gereken stok + kayıtlıyla fark — **yalnızca okur** |
| `pano-suzgeci.js` | Operasyon panosu kategori + marka süzgeci |
| `marka-aktifligi.js` | **Ayrılmış/dondurulmuş markanın kartları panoda ÇİZİLMEZ** — `ayrildi` ve `donduruldu` gizlenir, `yeni` GÖRÜNÜR kalır (kullanıcının kararı). Kart SİLİNMEZ: yalnızca görünürlük, marka tekrar aktif olunca hepsi geri gelir. Fail-open — markası boş ya da müşteri listesinde eşleşmeyen kart GÖSTERİLİR; ad eşleştirmesi `markaninIdsi` ile aynı (`markaKaydi`). Gizlenen SAYISI döner, ekran onu yazar. Aynı kural `computeLive`da satır içi de duruyor ve bilerek ikizdir (t118 ikisini karşılaştırır) (**saf**) |
| `sube-kullanimi.js` | Şube bazlı içerik kullanımı — durum, özet, listeler, müşteri satırları |
| `musteri-gorunumu.js` | **Müşteri ve çözüm ortağı görünümünün tek kaynağı** |
| `drive-tasima.js` | Klasör ağacı, dosya/klasör taşıma, kart klasörü, önizleme, çöpe atma |
| `drive-eslestirme.js` | Drive dosyaları ↔ kartlar — durum/tür kırılımı, kartsız dosya, yanlış klasördeki kart, Drive'a göre stok (**saf, ağ yok**) |
| `cekim-sirasi.js` | Çekim listesinin elle sırası — dinamik listeye dayanan sıralama (**saf**) |
| `mp4-faststart.js` | MP4 oynatma bilgisi başta mı sonda mı — "video neden geç açılıyor" teşhisi (**saf**) |
| `alt-yazi.js` | Alt yazı devralma — kartın metni, plan gerekirse değiştirir (**saf**) |
| `marka-ucreti.js` | **Şube bazlı aylık ücret** — toplam = temel + şube ücretleri; ücret dönemleriyle geçmiş ayın tutarı dondurulur (**saf**) |
| `odeme-hesabi.js` | Aylık ödeme durumu (ödenen/kalan/ödendi mi) — o AYIN ücretine göre. `src/tema.jsx`ten testler çağırabilsin diye taşındı (**saf**) |
| `ekstre.js` | **Müşteri hesap özeti** — ay ay tahakkuk/fatura/tahsilat/bakiye; fatura bedele EKLENMEZ, başlamadığı aya bedel yazılmaz (**saf**) |
| `ekstre-belgesi.js` | Hesap özetinin yazdırılabilir HTML'i — müşteriye giden belge, iç bilgi taşımaz (**saf**) |
| `reklam-gruplari.js` | Reklam listesinin markaya göre gruplanması — ad Türkçe-duyarlı eşleşir, bitiş tarihi sırası korunur (**saf**) |
| `kart-yetkisi.js` | **Operasyon alt yetkileri** — kart açma/onaylama/düzenleme/silme; izinsiz değişikliği geri alır, kaydı reddetmez (**saf**) |
| `video-yon.js` | Video yönü ve oynatıcı kutusunun oranı — metadata gelene kadar kartın kayıtlı yönü (**saf**) |
| `video-bilgi.js` | Oynatıcının altındaki ölçüm satırı: çözünürlük · boyut · bit hızı · fast start. Eksik/anlamsız değerde o parçayı hiç yazmaz (**saf**) |
| `toplu-kart.js` | Toplu kart açma: ad numaralandırma (seri devam eder, başlangıç elle de seçilebilir), çakışan ad uyarısı, kart üretimi ve toplu etiketiyle kart bulma (**saf**) |
| `toplu-tasima.js` | Panoda seçilen kartları toplu aşama değiştirme: kategori uyumu, zaten-orada elemesi, geçmiş notu (**saf**) |
| `silme-defteri.js` | Yazmanın öncesi/sonrası karşılaştırılıp silinen kayıtları bulur — güvenlik defteri için (**saf**) |
| `para-hareketleri.js` | Dönem bazlı **giren/çıkan para dökümü** — tahsilatlar, ödemeler, avanslar; tarihi iki alandan okur, tarihsiz kaydı sayar (**saf**) |
| `sade-ozet.js` | **Muhasebe bilmeyene göre anlatım** — rakamları düz Türkçe cümlelere çevirir, terim kullanmaz (**saf**) |
| `gider-dagilimi.js` | **"Para Nereye Gidiyor?" dağılımı** — altı gider kaleminin oranı ve sırası; tutarı SIFIR olan kalem listeden düşmez, neden sıfır olduğunu söyler (**saf**) |
| `muhasebe-belgesi.js` | **Yazdırılabilir (PDF) raporlar** — tahsilat dökümü, ödeme dökümü, aylık tek sayfa özet (**saf**) |
| `finans-hareketleri.js` | **Birleşik finans hareketleri** — on beş ayrı para listesini TEK normalleştirilmiş kayıt biçimine çevirir; rakam yeniden hesaplanmaz (`kaydinAyi`, `isUcretiHesapla` import edilir), tarihsiz kayıt gizlenmez, KDV/stopaj uydurulmaz, kimlik kararlıdır. `eksikBilgiOzeti` eksik alanları kaynak kaynak sayar — sayım ekranda değil modülde (**saf**) |
| `finans-mutabakat.js` | **Migrasyonun önündeki kapı** — eski motorun (`computeLive`, `hesapBakiyesi`, `para-hareketleri`, `ekstre`) toplamlarıyla yeni hareketleri satır satır karşılaştırır; tek kuruş fark `bloke: true`. Her satır birimini kendisi taşır (`birim: "tl" | "adet"`) — ekran onu başlık metninden tahmin etmesin (**saf**) |
| `aylik-ozet.js` | **Ay ay gelir–gider** — tahakkuk (o ayın ücretiyle), tahsilat, fark ve freelancer gideri; geçmişi "ayı kapat" fotoğrafından değil kayıtlardan türetir (**saf**) |
| `marka-donemi.js` | **Markanın çalışma dönemi** — `bitisAyi` alanı sayesinde "bu marka o ay çalışıyor mu?" sorusunu TARİHLE cevaplar: başlangıçtan önce hayır, bitiş ayına kadar (DAHİL) evet, sonrası hayır. `bitisAyi` BOŞSA bugünkü davranış birebir korunur (`donduruldu`/`ayrildi` aktif değil) — geriye dönük uyumluluğun tamamı o maddede. `new Date` yok, ay parametre (**saf**) |
| `mali-tahmin.js` | **İleriye dönük mali tahmin** (Finans → Önümüzdeki Aylar) — ay ay gelir/gider/net ve bir önceki aya göre DÜŞEN markalar adıyla ve tutarıyla. Gelir `ayinUcreti` ile (bugünkü `aylikUcret` ile DEĞİL), gider DIŞARIDAN gelir (`computeLive` `.jsx` içinde) ve verilmezse `gider: null` + sebep — sessiz sıfır yok. Ay döngüsünde sonsuz döngü üst sınırı var (600 ay). `new Date` yok (**saf**) |
| `is-ucreti.js` | **İş başı ücret matematiği** — freelancer hak edişi, marka maliyeti ve ŞİRKET toplamı (`sirketAylikIsMaliyeti`); dönem = işin teslim edildiği ay (**saf**) |
| `is-takibi.js` | **Günlük iş takibi** — kim ne zaman hangi işi ilerletti; günlük akış, kişi panosu ("iş kimin elinde" = son dokunan), üretim raporu. Eski tr-TR zaman metnini de ayrıştırır (**saf**) |
| `kart-secici.js` | Plan hücresine kart seçerken TÜRE göre ayırma: seçilen türün kartları / aynı türün paylaşılmışları / başka tür (gizlenmez, ayrılır) (**saf**) |
| `bugun.js` | "Bugün" panelinin çekirdeği: geciken/bugün teslim/müşteride/paylaşım özeti, plan tarihini haftaKey+gün kaymasından üretir (**saf**) |
| `kategori.js` | **Kategoriler ve stok türlerinin TEK kaynağı** — Reels/Post/Carousel + eski adların eşlemesi (**saf**) |
| `finans-sekmeleri.js` | **Finans menüsünün ve sekmelerinin TEK kaynağı** — hangi iznin hangi sekmeyi açtığı; `finans` Finans sekmelerini (**Önümüzdeki Aylar** dahil), `odemeTakvimi` yalnızca Ödemeler'i, Doğrulama yalnızca yöneticide. `finansMenudeMi` menüde madde çizilip çizilmeyeceğini söyler: yalnızca `odemeTakvimi` izni olan kişi de görür, yoksa ekrana hiç ulaşamaz. Fail-close, girdi değiştirilmez (**saf**) |
| `musteri-karar.js` | **Müşteri detayının karar şeridi** — gecikme/ödeme uyarısı/ödeme günü yok/sakin arasından TEK şerit seçer, birincil eylemi ve en fazla üç rozeti belirler; sağlıklı markada düğme üretmez (**saf**) |
| `drive-denetimi.js` | Kayıtlı stok ile Drive'ın söylediği stoğun farkı + uygulama frenleri (**saf, ağ yok**) |
| `drive-yukleme.js` | Yükleme oturumu açma, tamamlama, dosya çöpe atma |
| `onizleme-bellegi.js` | Önizleme önbelleği ve sunucu kaydını bekleme |
| `suren-isler.js` | Yükleme sürerken arka plan tazelemesini durdurur (10 dk zaman aşımı) |
| `oturum.js` | İki adımlı doğrulama, oturum jetonu, owner yetkisi |
| `eposta.js` | Resend üzerinden e-posta gönderimi ve şablonlar |
| `eposta-hata.js` | Resend hata metnini sebep+koda çevirir ve ne yapılacağını söyler (**saf**) |
| `istek-hatasi.js` | Sunucu yanıtını (401 · 403 · 409 · 503 · 500) sebep+ne yapılacak mesajına çevirir (**saf**) |
| `video-jeton.js` | Video akışı için kısa ömürlü imzalı jeton |
| `sistem-sagligi.js` | Belge ölçümü, büyüyen alanlar, ortam değişkeni var/yok — **yalnızca okur** |
| `yedek-dogrula.js` | Geri yüklemeden önce yedeğin yapısı ve kayıp özeti — saf, yan etkisiz |

`kv-yaz.js` ayrıca **bozuk belge korumasını** taşır (`belgeOkunabilirMi`): `kv.get`
nesne dışında bir şey döndürürse okuma da yazma da reddedilir. Boş/`null` belge bozuk
sayılmaz — ilk kurulumda belge henüz yoktur.

---

## 4. Veri belgesi — `marcus-os-data`

Tüm uygulama verisi **tek bir JSON belgesi**. Üst düzey alanlar:

### Üretim
`cekimIsleri` — Operasyon kartları · `haftalikPaylasimlar` — paylaşım planı (şube kaydı
dahil) · `gunlukKontrol` — günlük kontrol işaretleri · `stoklar` — marka ve şube stok
sayaçları · `paylasimGecmisi` — stok hareketleri defteri · `subeler` — marka şubeleri ·
`markalasmaSurecleri` — markalaşma görev listeleri

### Müşteri
`clients` — müşteri kayıtları · `musteriHesaplari` — müşteri paneli girişleri ·
`musteriIcerikleri` — müşteri onayına sunulan kayıtlar · `musteriTalepleri` — müşteriden
gelen içerik istekleri · `musteriGirisleri` — şifre kasası kayıtları ·
`bekleyenTahsilatlar` — ödeme kayıtları

**Müşteri kaydındaki fatura ve ödeme alanları.** `odemeKayitlari[]` = `{ id, ay, tutar,
hesapId, banka, tarih, not }` — tahsilatlar. `faturalar[]` = `{ id, ay, no, tarih, tutar,
not }` — kesilen faturalar. Fatura, hizmet bedelinin **belgelenen kısmıdır**; bedele
EKLENMEZ, bakiyeyi değiştirmez. Eklenseydi faturalı bir ay müşteriye iki kez
borçlandırılırdı — belge müşteriye gittiği için en pahalı hata orası.

**Müşteri kaydındaki ücret alanları.** `aylikUcret` toplam tutar — ciro, kâr marjı, ödeme
takvimi ve tebligat dahil 19 yerde okunuyor, bu yüzden yerinde bırakıldı. Şubelerine ayrı
ücret kesilen markalarda toplam artık ELLE girilmiyor: `temelUcret` (marka temel ücreti) +
o markanın `subeler[].aylikUcret` değerleri toplanıp sunucu `aylikUcret`e yazıyor, böylece
şube ayrılınca toplam kendiliğinden düşüyor. İkisi de girilmemişse marka eski tek kalemli
düzeninde kalır ve bu mekanizma hiç çalışmaz. `ucretGecmisi` ücret DÖNEMLERİ tutar
(`{ baslangicAy, tutar, dagilim }`) — ödeme durumu geçmiş ayları saklamayıp bugünkü
ücretten hesapladığı için, dönem kaydı olmadan ücret düşürüldüğünde tahsil edilmiş geçmiş
aylar da düşüyordu. Liste yalnızca ücret değiştikçe uzar; `0000-00` "geçmişin tamamı".

**Müşteri kaydındaki dönem alanları.** `baslangic` başlangıç ayı, `bitisAyi` **bitiş ayı** ("YYYY-AA", boşsa devam ediyor). `durum` TARİHSİZDİR ve işaretlendiği anda geçerli olur; bu yüzden "Eylül'de çalışan, Ekim'de çalışmayacak" marka ancak `bitisAyi` ile doğru anlatılabiliyor. Kural `lib/marka-donemi.js`'te: bitiş ayı DOLUYSA tarih durumu yener (bitiş ayına kadar dahil aktif), BOŞSA bugünkü davranış aynen sürer. Geçmiş ay hesabı (`lib/aylik-ozet.js` → `markaAktifMiydi`) bu alandan **bilerek** etkilenmiyor — o hâlâ "kanıt yoksa tahakkuk yazma" kuralında ve geçmiş rakamların değişmesi ayrı bir iştir.

### Para
`gelirKalemleri` · `giderKalemleri` · `ofisGiderleri` · `monthly` · `vergiTakvimi` ·
`hesaplar` · `hesapTransferleri` · `hesapDuzeltmeleri` · `hesapOlcumleri` · `birikimler`

### Personel
`personel` · `personelHesaplari` — giriş bilgileri (scrypt hash) · `personelOdemeleri` ·
`isUcretleri` · `isUcretDetaylari` · `avanslar` · `freelancerlar` · `staffPermissions` ·
`kisiselGorevler`

### Satış ve pazarlama
`teklifler` · `teklifSablonlari` · `sozlesmeSablonlari` · `tebligSablonu` · `reklamlar` ·
`uyelikler`

### Sistem
`firmaAdi` · `markaKimligiGorseli` · `acikZeminLogosu` · `paylasimGorseli` ·
`islemGecmisi` — kim ne zaman ne yaptı · `silinenler` — silinen kayıtların izi ·
`sonYedekTarihi` · `ownerKisiselSifreler` · `kasaSifresiHash` · `_v` ·
`_alanSurumleri` — alan bazlı sürüm sayaçları

### Türetilmiş — belgeye YAZILMAZ
`personelRosteri`, `musteriRosteri` yalnızca yanıtta üretilir (`TURETILMIS_ALANLAR`).
Belgeye yazılırlarsa iki kaynak oluşur ve ayrışırlar.

### Ajans geneli — marka kilidinden muaf
`gelirKalemleri`, `giderKalemleri`, `ofisGiderleri`, `monthly`, `vergiTakvimi`,
`personel`, `hesaplar`, `hesapTransferleri`, `hesapDuzeltmeleri`, `birikimler`,
`islemGecmisi`, `teklifSablonlari`, `sozlesmeSablonlari`, `kisiselGorevler`,
`isUcretleri`, `isUcretDetaylari`, `avanslar`, `freelancerlar`, `personelOdemeleri`,
`silinenler` (`AJANS_GENELI_ALANLAR`). Bunlar markaya ait değil, ajansa ait.

---

## 5. Roller ve ekranlar

Dört rol: **owner** (yönetici) · **staff** (personel) · **çözüm ortağı** (marka kilitli
personel) · **musteri** (müşteri paneli).

### Yönetici menüsü

| Sekme | İş |
|---|---|
| Dashboard | Genel durum, uyarılar |
| Planım | Kişisel görevler |
| **Müşteri** → Müşteriler | Müşteri kayıtları, **şube kurulumu**, maliyet, ödeme |
| Müşteri → Müşteri Hesapları | Müşteri paneli girişleri |
| Müşteri → Teklif & Sözleşme | Teklif ve sözleşme şablonları, gönderim |
| Müşteri → Reklamlar | Reklam kampanyası takibi |
| **Para** → Finans | Gelir/gider, aylık tablo, **Önümüzdeki Aylar** (ileriye dönük tahmin), vergi takvimi, **Doğrulama** (yalnızca yönetici) |
| Para → Ödeme Takvimi | Tahsilat takibi, ödeme günü, hatırlatma |
| Para → Personel | Ücret, avans, iş başı ödeme, freelancer |
| Para → Birikim | Fon takibi |
| **Üretim** → Operasyon | İş kartları panosu (Video / Fotoğraf / Carousel / Grafik Tasarım). Ayrılmış/dondurulmuş markanın kartları çizilmez (`lib/marka-aktifligi.js`), kaç kartın gizlendiği ekranda yazar |
| Üretim → Çekim | Çekim gereken markalar (şube dökümüyle) |
| Üretim → Günlük Kontrol | Bugün paylaşılması gerekenler |
| Üretim → Paylaşımlar | Haftalık plan ızgarası, marka ve şube stokları |
| Üretim → Müşteri Paneli | Müşterinin gördüğü ekranın yönetici tarafı |
| Şifre Kasası | Müşteri hesap bilgileri (ayrı şifreyle korunur) |
| Üyelikler | Abonelik/lisans takibi |
| Ayarlar | Marka kimliği, güvenlik, yedek, bildirimler, personel hesapları |

### Personel izinleri

`dashboard` · `musteriler` · `finans` · `takvim` · `odemeTakvimi` · `teklif` ·
`reklamlar` · `cekimEdit` · `paylasimlar` · `personel` · `birikim` · `cekimListesi` ·
`sifreKasasi` · `markaYoneticisi` · `uyelikler`

Varsayılan açık olanlar: `reklamlar`, `paylasimlar`, `cekimEdit`.

### Çözüm ortağı (marka kilitli)

`KILITLI_IZINLER` dışındaki her izin **zorla kapatılır**: `paylasimlar`,
`cekimListesi`, `cekimEdit`, `reklamlar`, `uyelikler`, `sifreKasasi`, `takvim`,
`musteriAkisi`. Yalnızca kendisine atanan markaları görür ve yazabilir.

Paneli = müşteri paneli **eksi** "İçerik İste" sekmesi (`ORTAGA_KAPALI_SEKMELER`),
**artı** kendi markalarının paylaşım ve stok panelleri.

### Müşteri paneli

Sekmeleri: **Onay Bekleyenler · Revize İstediklerin · Paylaşım Takvimi · Reklamlar ·
Üretim Durumu · İçerik İste**. Paylaşım takvimi Instagram ızgarası ve tek tek gönderi
önizlemesi olarak gösterilir; çok şubeli markada aynı içerik tek satırda birleşir ve
şube etiketleri taşır.

Yazabildikleri **yalnızca üç şey**: `onayla`, `revizeIste`, `talepOlustur`. Yapısal
veriye (şube, stok, kart) hiç dokunamaz.

---

## 6. Kurallar — nerede duruyor

Her kuralın **tek** bir sahibi var. Aynı kuralı iki yere yazmak bu projede zaten bir kez
panel senkron hatasına yol açtı.

| Kural | Sahibi |
|---|---|
| Yazma sırası, kilit, sürüm | `lib/kv-yaz.js` |
| Aşama tabloları, medya yuvaları, slayt sınırı, kart klasörü adı | `lib/asamalar.js` |
| Stok artışı/düşüşü, şube stoğu | `lib/stok.js` |
| Şube bazlı kullanım | `lib/sube-kullanimi.js` |
| Müşteri ve ortak görünümü | `lib/musteri-gorunumu.js` |
| Marka adı → marka kimliği / müşteri kaydı | `markaninIdsi` · `markaKaydi` (`lib/marka-kilidi.js`) |
| Markanın kartları panoda çizilir mi | `lib/marka-aktifligi.js` |
| Kartı kim işleyebilir | `lib/is-yetkisi.js` |
| Drive klasör ağacı ve taşıma | `lib/drive-tasima.js` |

Ayrıntılı davranış kuralları (kilidin fail-close olması, işlem kimliğinin iki kuralı,
şube stok modeli, Carousel klasörü, slayt sınırı) **`CLAUDE.md`'de** — burada
tekrarlanmıyor, çünkü iki yerde duran kural ayrışır.

---

## 7. Google Drive

**İki ayrı kimlik, ikisi de eksik yetkili:**

| Kimlik | Yapabildiği | Yapamadığı |
|---|---|---|
| Servis hesabı | Klasör açar, dosya/klasör taşır, kendi açtığı klasörü çöpe atar | **Yükleyemez** — depolama kotası yok |
| OAuth (`drive.file`) | Dosya yükler, kendi yüklediğini çöpe atar | Uygulamanın oluşturmadığı dosyayı göremez |

Bu yüzden dosya **doğrudan hedef klasöre yüklenir** — "önce yükle sonra taşı" mümkün
değil. Çöpe atmak **sahiplik** ister, düzenleme yetkisi yetmez.

**Klasör ağacı:**

```
MARKA KLASÖRÜ / 1 SOSYAL MEDYA / <AY> / <DURUM> / [<KART KLASÖRÜ>] / dosya
```

`<DURUM>`: `1 ONAY BEKLEYENLER` · `2 ONAYLANANLAR` · `3 PAYLAŞILDI`.
`<KART KLASÖRÜ>` yalnızca Carousel'de (`#124 Bowl Karosel`).

Aşama → klasör eşlemesi olmayan aşamalarda dosyaya **dokunulmaz** — erken aşamalarda
dosya hâlâ ekibin çalışma alanındadır.

---

## 8. Güvenlik

- **Giriş**: `SITE_PASSWORD` + iki adımlı doğrulama (e-posta kodu, `OWNER_EMAIL`).
  Değişken tanımsızsa **kimse giremez**.
- **Oturum**: imzalı jeton, "tüm cihazlardan çıkış" desteği.
- **Hız sınırı**: giriş denemelerinde ve kimliği çözülemeyen isteklerde (15 dakika).
  Geçerli oturumu olan kullanıcı bu noktaya hiç gelmez, dolayısıyla kilitlenemez.
- **Personel şifreleri**: `scrypt` + tuz.
- **Şifre kasası**: ayrı şifre, değiştirmeyi yalnızca owner yapabilir.
- **Marka kilidi**: okuma süzgeci + yazma birleştirme + uç bazlı hedef kontrolü.
- **Cron uçları**: `CRON_SECRET`.
- **Güvenlik defteri**: hesap işlemleri `islemGecmisi`'ne yazılır.
- **Ortam görünürlüğü**: Ayarlar → Güvenlik, hangi ortamda hangi değişkenin eksik
  olduğunu gösterir (Canlı / Önizleme / Geliştirme ayrı ayrı). Değerler tarayıcıya
  gitmez, yalnızca var/yok bilgisi.

---

## 9. Ortam değişkenleri

| Değişken | Ne işe yarar |
|---|---|
| `SITE_PASSWORD` | Yönetici girişi. **Tanımsızsa kimse giremez** |
| `STAFF_PASSWORD` | Eski ortak personel şifresi (opsiyonel) |
| `CRON_SECRET` | Gece yedeği ve günlük hatırlatma uçlarını korur |
| `OWNER_EMAIL` | İki adımlı doğrulama kodunun gittiği adres |
| `RESEND_API_KEY` | E-posta gönderimi |
| `RESEND_FROM` | Gönderen adresi |
| `BACKUP_EMAIL` | Gece yedeğinin gittiği adres(ler), virgülle ayrılır |
| `KILIT_DENEME` | Yazma kilidi deneme sayısı (varsayılan 12, en fazla 40) |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Servis hesabı kimliği |
| `GOOGLE_PRIVATE_KEY` | Servis hesabı özel anahtarı |
| `GOOGLE_OAUTH_CLIENT_ID` | OAuth istemci kimliği |
| `GOOGLE_OAUTH_CLIENT_SECRET` | OAuth istemci sırrı |
| `GOOGLE_OAUTH_REFRESH_TOKEN` | OAuth yenileme jetonu |
| `DRIVE_ONAY_KLASOR_ID` | Ortak üst klasör (markanın kendi klasörü yoksa) |
| `VERCEL_ENV` | Ortam adı (Canlı / Önizleme / Geliştirme) |

---

## 10. Zamanlanmış işler

| Ne zaman (UTC) | Uç | İş |
|---|---|---|
| 03:00 | `/api/daily-backup` | Belgenin tamamını `BACKUP_EMAIL`'e yollar |
| 15:00 | `/api/daily-reminders` | Yaklaşan teslim, geciken ödeme, biten üyelik |

---

## 11. Çalıştırma ve doğrulama

```bash
bash testler/hepsinidenetle.sh     # 27 statik denetim
./testler/sunucutestleri.sh        # t1…t115, 2717 kontrol — SAHTE veritabanı
npm run build                      # üretim derlemesi
ls api/*.js | wc -l                # 12'yi GEÇMEMELİ
```

`sunucutestleri.sh`, `@vercel/kv` paketini geçici olarak `testler/taklit-kv` ile
değiştirir ve `trap` ile geri koyar. **Testler gerçek Redis'e asla dokunmaz.**

### Test disiplini — bu projede zorunlu

Bir düzeltme yapıldıktan sonra **koruma geri konup kaç kontrolün düştüğü ölçülür.**
"Test geçti" tek başına hiçbir şey söylemiyor: bu projede daha önce, iddia ettiği şeyi
hiç sınamayan testler yazıldı ve geçtiler.

Kaynak metnine bakan test yazılmaz, **davranış** sınanır. Kaçınılmaz olduğu yerlerde
(arayüz Node'da çalıştırılamıyor) iddia yazımı değil **niyeti** sabitlemelidir — yazımı
sabitleyen kontroller bu projede niyet değişmediği hâlde iki kez düştü.

Koruma kırıldığında test **çökmemelidir**: çöken test hiç sonuç yazmaz, ölçüm "0 düştü"
görünür ve koruma sınanmamış sayılır. Test dosyaları bunun için bölüm koruması taşır.

---

## 12. Belgeler

| Belge | İçerik |
|---|---|
| `CLAUDE.md` | Her oturumda okunur — "bilmeden dokunulursa kırılır" kuralları |
| `MARCUS-OS-SISTEM.md` | **Bu belge** — sistemin tam envanteri |
| `MARCUS-OS-DENETIM-RAPORU.md` | Güvenilirlik denetimi (Ağu 2026) — bulunan kusurlar, düzeltmeler, ölçümler |
| `README.md` | Sürüm sürüm tüm değişiklik geçmişi ve gerekçeleri |
| `MARCUS-OS-DEVIR-RAPORU.md` | Sistem devir raporu — mimari, kurulum, ortam |
| `MARCUS-OS-DEVIR-2.md` | İkinci devir notları |
| `MARCUS-OS-TANITIM.md` | Uygulamanın iş tarafından anlatımı |
