/**
 * MARKA AKTİFLİĞİ — Operasyon panosunda hangi markanın kartları ÇİZİLİR?
 *
 * Ayrılmış ya da dondurulmuş markaların kartları panoda duruyordu: marka gitmiş, iş
 * bitmiş, kartlar aylarca sütunlarda birikiyordu. Artık çizilmiyorlar.
 *
 * ── KARTLAR SİLİNMİYOR, YALNIZCA ÇİZİLMİYOR ─────────────────────────────────────
 *
 * Bu modül bir GÖRÜNÜRLÜK kuralı; hiçbir yazma yapmıyor ve `cekimIsleri` alanına hiç
 * dokunmuyor. Marka tekrar `aktif` ya da `yeni` yapılınca kartlar aynen geri gelir.
 * Stok motoru, aşama onarımı ve Drive tarafı belgedeki ham listeyi okumaya devam ediyor.
 *
 * Freelancer hak edişi ve aylık iş raporu BAŞKA prop'lardan besleniyor (`src/App.jsx`
 * → Personel ekranı) ve orası BİLEREK süzülmüyor: ayrılmış bir markada çalışmış kişinin
 * ödemesi oradan hesaplanıyor, süzülse ödeme ekrandan kaybolurdu.
 *
 * ── AYNI KURAL İKİ YERDE: BİLEREK ───────────────────────────────────────────────
 *
 * `src/tema.jsx` → `computeLive` içindeki `activeClients` satırı aynı kuralı satır içi
 * taşıyor (`c.durum !== "ayrildi" && c.durum !== "donduruldu"`). İkisi BİLEREK birebir
 * aynı: paranın süzgeciyle panonun süzgeci ayrışmasın. Birleştirmek ayrı bir iş —
 * `marcus-design` §5: sapma temizliği davranış değişikliğiyle aynı commit'te olmaz.
 * Biri değişirse diğeri de değişmek zorunda; t118 ikisinin aynı sonucu verdiğini
 * (aynı dört durum üzerinde) ölçüyor.
 *
 * ── FAIL-OPEN, FAIL-CLOSE DEĞİL ─────────────────────────────────────────────────
 *
 * Kartı gizlemek "veriyi göstermemek"tir ve iki yöne düşmenin maliyeti SİMETRİK DEĞİL:
 * fazladan görünen bir kart göze batar ve düzeltilir, kaybolan bir kart kimseye
 * görünmez. `references/para.md`'nin ölçülmüş dersi tam buydu — "markası girilmemiş iş
 * hiçbir markanın altına düşmez ve SESSİZCE KAYBOLUR". Bu yüzden:
 *
 *   · markası BOŞ kart                            → GÖSTERİLİR
 *   · `clients` içinde eşleşmeyen ad taşıyan kart  → GÖSTERİLİR
 *   · `clients` hiç gelmediyse (ilk render, süzülmüş rol) → hepsi GÖSTERİLİR
 *   · müşteri kaydı okunamıyorsa (null, metin)     → GÖSTERİLİR
 *
 * Kart yalnızca markasının ayrıldığı/dondurulduğu KESİN bilindiğinde gizlenir.
 *
 * SAF: `Date`, `window`, `process.env` yok. Girdi değiştirilmez, her çağrı yeni dizi
 * döndürür — dönüş değerini atmak hiçbir şey yapmaz (denetim 24 bunu zorluyor).
 */
import { markaAnahtari, markaKaydi } from "./marka-kilidi.js";

/* KARTLARI GİZLENEN DURUMLAR.
 *
 * `durum` dört değer alıyor: `aktif` · `yeni` · `donduruldu` · `ayrildi`.
 * `yeni` BU LİSTEDE DEĞİL ve bu kullanıcının açık kararı: yeni marka henüz ödeme
 * yapmamış olabilir ama işi başlamıştır, kartları görünmeye devam eder. Listeyi
 * genişletmek bir ÜRÜN kararıdır, kod temizliği değil — t118 `yeni`nin görünür
 * kaldığını ayrıca ölçüyor. */
export const PASIF_DURUMLAR = ["ayrildi", "donduruldu"];

/* Durum bir SİSTEM anahtarı (`<select>` değeri), serbest metin değil: ASCII ve küçük
 * harfle yazılıyor. Bu yüzden yalnızca boşluk kırpılıyor, KÜÇÜLTME YAPILMIYOR —
 * `toLocaleLowerCase("tr")` "AYRILDI"yı "ayrıldı" yapar (Türkçe I→ı) ve eşleşme
 * sessizce kaybolur. `computeLive` ve `lib/aylik-ozet.js` de ham değeri
 * karşılaştırıyor; burada farklı davranmak iki süzgeci ayrıştırırdı. */
const durumu = (client) => {
  const ham = client && client.durum;
  return String(ham === null || ham === undefined ? "" : ham).trim();
};

/**
 * Bu markanın kartları panoda çizilir mi?
 *
 * Kayıt yok ya da okunamıyorsa EVET döner (fail-open) — "bilmiyorum" ile "ayrıldı"
 * aynı şey değil ve ikisini birleştirmek kartı sessizce yok eder.
 */
export function markaAktifMi(client) {
  if (!client || typeof client !== "object") return true;
  return !PASIF_DURUMLAR.includes(durumu(client));
}

/**
 * Aktif markaların ADLARI — ad düzeyinde sorulara cevap.
 *
 * Kartlar markayı ADIYLA saklıyor (`job.marka`), müşteri kaydı ise kimliğiyle duruyor;
 * bu asimetri bu projede birçok hatanın kaynağı oldu. Elinde yalnızca ad olan bir yüzey
 * (serbest yazılmış marka adı, dışarıdan gelen liste) aktifliği kayıt bulmadan
 * soramasın diye bu işlev var.
 *
 * Ad bazlı: boş adlar düşer, kırpılır ve `markaAnahtari` ile (Türkçe büyük/küçük harf
 * ve çift boşluk toleranslı, projenin ortak anahtarı) TEKİLLEŞTİRİLİR — dönen değer
 * yine EKRANDA YAZAN addır, anahtarın kendisi değil.
 */
export function aktifMarkaAdlari(clients) {
  const gorulen = new Set();
  const cikti = [];
  (Array.isArray(clients) ? clients : []).forEach((c) => {
    if (!markaAktifMi(c)) return;
    const ad = String((c && c.ad) || "").trim();
    if (!ad) return;
    const anahtar = markaAnahtari(ad);
    if (gorulen.has(anahtar)) return;
    gorulen.add(anahtar);
    cikti.push(ad);
  });
  return cikti;
}

/**
 * Pano kartlarını markanın durumuna göre ayırır.
 *
 * @param isler   kartlar (ham `cekimIsleri`)
 * @param clients müşteri kayıtları
 * @returns `{ gorunenler, gizlenen }` — `gizlenen` bir SAYI: kaç kart çizilmedi.
 *          Ekran onu yazmak zorunda; sessizce düşen kart bu projede en pahalı hata
 *          sınıfı (`marcus-design` → `references/bilesenler.md`: eksik veriyi gizleme,
 *          SÖYLE).
 */
export function aktifMarkaninIsleri(isler, clients) {
  const liste = Array.isArray(isler) ? isler : [];
  /* OKUNAMAYAN KAYITLAR AYIKLANIYOR — iki sebep birden:
   *   · Bu modülün fail-open sözü: okunamayan bir kayıt yüzünden kart gizlenmemeli.
   *   · `markaEslestirici` (`lib/marka-kilidi.js`) listedeki `null` bir kayıtta
   *     `c.ad` okuyup ÇÖKÜYOR. Bu modül listeyi kendisi temizliyor; paylaşılan
   *     eşleştiricinin davranışına dokunmuyor (orası ayrı bir iş, bütün çağıranlarını
   *     ilgilendirir). Temizlenmiş liste geçerli veride aynı sonucu verir. */
  const markalar = (Array.isArray(clients) ? clients : []).filter((c) => c && typeof c === "object");

  /* ÖNBELLEK — yalnızca HIZ için, sonucu değiştirmiyor. Aynı marka adı yüzlerce kartta
   * tekrar ediyor ve eşleştirici her çağrıda bütün müşteri listesini tarıyor; bu nesne
   * tek çağrı boyunca yaşıyor, girdi o sırada değişmiyor. */
  const bellek = new Map();
  const gizlenirMi = (ham) => {
    const ad = String(ham === null || ham === undefined ? "" : ham).trim();
    if (!ad) return false;                                  // markasız kart → görünür
    if (bellek.has(ad)) return bellek.get(ad);
    /* AD EŞLEŞTİRMESİ UYDURULMUYOR: `markaninIdsi` ile AYNI eşleştirici
     * (`markaEslestirici`) kullanılıyor — Türkçe büyük/küçük harf ve çift boşluk
     * toleranslı, iki marka aynı anahtara düşüyorsa birebir yazıma dönen. Kendi
     * normalleştirmesini yazan her yüzey bu projede bir markanın bir ekranda tanınıp
     * diğerinde tanınmaması olarak geri döndü. */
    const kayit = markaKaydi(markalar, ad);
    const sonuc = kayit ? !markaAktifMi(kayit) : false;      // eşleşmeyen ad → görünür
    bellek.set(ad, sonuc);
    return sonuc;
  };

  const gorunenler = liste.filter((kart) => !gizlenirMi(kart && kart.marka));
  return { gorunenler, gizlenen: liste.length - gorunenler.length };
}
