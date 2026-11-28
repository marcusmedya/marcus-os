/* AYRILMIŞ VE DONDURULMUŞ MARKANIN KARTLARI PANODA ÇİZİLMİYOR
 * `lib/marka-aktifligi.js`
 *
 * NEDEN VAR: ayrılmış ya da dondurulmuş markaların kartları Operasyon panosunda
 * aylarca sütunlarda duruyordu. Artık çizilmiyorlar — AMA SİLİNMİYORLAR. Bu testin en
 * önemli iki kontrolü tam olarak bunlar:
 *
 *   1. `yeni` durumundaki markanın kartı GÖRÜNMEYE DEVAM EDİYOR (kullanıcının kararı:
 *      yalnızca `ayrildi` ve `donduruldu` gizlenir).
 *   2. Gizleme VERİ KAYBI DEĞİL: girdi hiç değişmiyor, kartlar aynı nesneler olarak
 *      dönüyor ve marka tekrar aktif yapılınca hepsi geri geliyor.
 *
 * FAIL-OPEN AYRI AYRI ÖLÇÜLÜYOR: markası boş kart ve müşteri listesinde EŞLEŞMEYEN ad
 * taşıyan kart gizlenmez. `references/para.md`'nin ölçülmüş dersi bu — "markası
 * girilmemiş iş hiçbir markanın altına düşmez ve sessizce kaybolur".
 *
 * DAVRANIŞ sınanıyor, kaynak metni DEĞİL: hiçbir kontrol dosyanın içine `grep` atmıyor,
 * hepsi modülü ÇAĞIRIP dönen değere bakıyor. `new Date` hiç kullanılmıyor — modül
 * tarihe bakmıyor, yoksa test aylar sonra kimse dokunmadan kırılırdı.
 *
 * SON BÖLÜM İKİZ KURALI ÖLÇÜYOR: aynı süzgeç `src/tema.jsx` → `computeLive` içinde
 * satır içi de duruyor (`activeClients`) ve ikisi BİLEREK aynı. `.jsx` Node'dan import
 * edilemediği için t107'nin yöntemi kullanılıyor: dosya projenin zaten kullandığı
 * esbuild ile çevrilip geçici bir `.mjs` olarak çağrılıyor, sonra silinir.
 */
import { transform } from "esbuild";
import { readFileSync, writeFileSync, rmSync } from "fs";
import path from "node:path";
import {
  markaAktifMi, aktifMarkaAdlari, aktifMarkaninIsleri, PASIF_DURUMLAR,
} from "../lib/marka-aktifligi.js";

const kok = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const gecici = path.join(kok, "testler", ".gecici-tema-aktiflik.mjs");

let g = 0, k = 0;
const t = (ad, kosul, not) => {
  if (kosul) { g++; console.log(`  ✓ ${ad}`); }
  else { k++; console.log(`  ✗ ${ad}${not ? " — " + not : ""}`); }
};
const bolum = (baslik, adet, fn) => {
  console.log(`\n${baslik}`);
  const once = g + k;
  return Promise.resolve().then(fn)
    .catch((e) => { for (let i = g + k - once; i < adet; i++) { k++; console.log(`  ✗ [bölüm çöktü] ${e.message}`); } });
};

/* ── UYDURMA DÜNYA ───────────────────────────────────────────────────────────────
 * Dört durumun hepsi temsil ediliyor; adlar bilerek gerçek dışı. */
const MARKALAR = () => ([
  { id: 1, ad: "Aktif Kafe", durum: "aktif" },
  { id: 2, ad: "Yeni Kafe", durum: "yeni" },
  { id: 3, ad: "Donuk Market", durum: "donduruldu" },
  { id: 4, ad: "Giden Butik", durum: "ayrildi" },
]);

const KARTLAR = () => ([
  { id: "k1", marka: "Aktif Kafe", icerikTuru: "Reels 1", asama: "Çekim Bekliyor", medya: [] },
  { id: "k2", marka: "Yeni Kafe", icerikTuru: "Reels 2", asama: "Çekim Bekliyor", medya: [] },
  { id: "k3", marka: "Donuk Market", icerikTuru: "Reels 3", asama: "Onaylandı", medya: [] },
  { id: "k4", marka: "Giden Butik", icerikTuru: "Reels 4", asama: "Teslim Edildi", medya: [] },
  { id: "k5", marka: "", icerikTuru: "Markasiz", asama: "Çekim Bekliyor", medya: [] },
  { id: "k6", marka: "Listede Olmayan Marka", icerikTuru: "Eslesmeyen", asama: "Çekim Bekliyor", medya: [] },
]);

const idleri = (liste) => liste.map((x) => x.id).join(",");

await bolum("1) markaAktifMi — DÖRT DURUM", 5, () => {
  t("aktif marka aktif", markaAktifMi({ durum: "aktif" }) === true);
  /* KULLANICININ KARARI — BU TESTİN EN ÖNEMLİ KONTROLÜ. `yeni` markanın kartları
   * görünmeye devam edecek; listeye eklenmesi bir ÜRÜN kararıdır, kod temizliği değil. */
  t("YENİ marka aktif sayılıyor (kartları görünür)", markaAktifMi({ durum: "yeni" }) === true,
    "yeni marka gizlenirse henüz çalışmaya başlamış markanın işi panodan kaybolur");
  t("dondurulmuş marka aktif DEĞİL", markaAktifMi({ durum: "donduruldu" }) === false);
  t("ayrılmış marka aktif DEĞİL", markaAktifMi({ durum: "ayrildi" }) === false);
  t("gizlenen durum listesi tam olarak iki tane", PASIF_DURUMLAR.length === 2
    && PASIF_DURUMLAR.includes("ayrildi") && PASIF_DURUMLAR.includes("donduruldu"),
    JSON.stringify(PASIF_DURUMLAR));
});

await bolum("2) markaAktifMi — FAIL-OPEN (bilmiyorum ≠ ayrıldı)", 6, () => {
  t("durumu olmayan kayıt aktif", markaAktifMi({ id: 9, ad: "Durumsuz" }) === true);
  t("durumu boş kayıt aktif", markaAktifMi({ durum: "" }) === true);
  t("tanınmayan durum aktif", markaAktifMi({ durum: "beklemede" }) === true);
  t("null kayıt aktif (gizlenmez)", markaAktifMi(null) === true);
  t("tanımsız kayıt aktif (gizlenmez)", markaAktifMi(undefined) === true);
  t("kayıt yerine metin gelirse aktif", markaAktifMi("Giden Butik") === true,
    "okunamayan kayıt 'ayrıldı' sayılırsa kart sessizce kaybolur");
});

await bolum("3) markaAktifMi — boşluk kırpılıyor, KÜÇÜLTME YAPILMIYOR", 2, () => {
  t("baştaki/sondaki boşluk gizlemeyi bozmuyor", markaAktifMi({ durum: "  ayrildi  " }) === false);
  /* Durum bir SİSTEM anahtarı: küçük harf ASCII yazılıyor. Türkçe küçültme "AYRILDI"yı
   * "ayrıldı" yapar (I→ı) ve eşleşmeyi sessizce bozardı; o yüzden hiç küçültülmüyor ve
   * büyük harfli bir değer DE gizlenmiyor — fail-open tarafta kalıyor. */
  t("büyük harfli durum gizlenmiyor (fail-open)", markaAktifMi({ durum: "AYRILDI" }) === true);
});

await bolum("4) aktifMarkaAdlari", 6, () => {
  const markalar = MARKALAR();
  const adlar = aktifMarkaAdlari(markalar);
  t("yalnızca aktif ve yeni markalar", adlar.join(",") === "Aktif Kafe,Yeni Kafe",
    JSON.stringify(adlar));
  t("boş ad listeye girmiyor",
    aktifMarkaAdlari([{ id: 1, ad: "", durum: "aktif" }, { id: 2, ad: "  ", durum: "aktif" }]).length === 0);
  t("aynı marka iki yazımla girilmişse tekilleşiyor",
    aktifMarkaAdlari([{ id: 1, ad: "Kanatçı Diren", durum: "aktif" },
      { id: 2, ad: "KANATÇI  DIREN", durum: "aktif" }]).length === 1,
    "tekilleştirme projenin ortak anahtarıyla (markaAnahtari) yapılmalı");
  t("dönen değer EKRANDA YAZAN ad (anahtar değil)",
    aktifMarkaAdlari([{ id: 1, ad: "Kanatçı Diren", durum: "aktif" }])[0] === "Kanatçı Diren");
  t("liste yerine başka bir şey gelirse boş dizi", aktifMarkaAdlari(null).length === 0
    && aktifMarkaAdlari(undefined).length === 0 && aktifMarkaAdlari("x").length === 0);
  t("girdi değişmedi", JSON.stringify(markalar) === JSON.stringify(MARKALAR()));
});

await bolum("5) aktifMarkaninIsleri — HANGİ KART ÇİZİLİR", 8, () => {
  const kartlar = KARTLAR();
  const { gorunenler, gizlenen } = aktifMarkaninIsleri(kartlar, MARKALAR());
  const kalanlar = idleri(gorunenler);

  t("AKTİF markanın kartı görünüyor", gorunenler.some((j) => j.id === "k1"), kalanlar);
  t("YENİ markanın kartı GÖRÜNÜYOR (kullanıcının kararı)",
    gorunenler.some((j) => j.id === "k2"), kalanlar);
  t("DONDURULMUŞ markanın kartı gizlendi", !gorunenler.some((j) => j.id === "k3"), kalanlar);
  t("AYRILMIŞ markanın kartı gizlendi", !gorunenler.some((j) => j.id === "k4"), kalanlar);
  t("markası BOŞ kart görünüyor (fail-open)", gorunenler.some((j) => j.id === "k5"),
    "markasız kart gizlenirse hiçbir yerde görünmez ve sessizce kaybolur");
  t("EŞLEŞMEYEN marka adı taşıyan kart görünüyor (fail-open)",
    gorunenler.some((j) => j.id === "k6"),
    "müşteri kaydı bulunamayan ad 'ayrıldı' sayılırsa kart kaybolur");
  t("gizlenen SAYISI doğru (2)", gizlenen === 2, `gelen: ${gizlenen}`);
  t("görünen + gizlenen = tüm kartlar", gorunenler.length + gizlenen === kartlar.length,
    `${gorunenler.length} + ${gizlenen} ≠ ${kartlar.length}`);
});

await bolum("6) GİZLEME VERİ KAYBI DEĞİL", 5, () => {
  const kartlar = KARTLAR();
  const markalar = MARKALAR();
  const sonuc = aktifMarkaninIsleri(kartlar, markalar);

  t("girdi dizisi DEĞİŞMEDİ (hiçbir kart silinmedi)",
    kartlar.length === 6 && JSON.stringify(kartlar) === JSON.stringify(KARTLAR()),
    "kartlar yalnızca çizilmiyor; belgedeki liste olduğu gibi kalmalı");
  t("müşteri listesi DEĞİŞMEDİ", JSON.stringify(markalar) === JSON.stringify(MARKALAR()));
  t("dönen dizi YENİ bir dizi", sonuc.gorunenler !== kartlar);
  /* Kartlar KOPYALANMIYOR: kopyalansaydı kartın içindeki `medya` dizisi de yeni bir
   * nesne olur ve kimlik karşılaştırmasına dayanan her yer (React anahtarları, açık
   * kart eşleştirmesi) sessizce bozulurdu. */
  t("kartların KENDİSİ dönüyor (kopya değil)",
    sonuc.gorunenler.every((j) => kartlar.includes(j)));
  t("aynı girdi iki kez çağrılınca aynı sonuç",
    idleri(aktifMarkaninIsleri(KARTLAR(), MARKALAR()).gorunenler) === idleri(sonuc.gorunenler));
});

await bolum("7) MARKA TEKRAR AKTİF YAPILINCA KARTLAR GERİ GELİYOR", 3, () => {
  const kartlar = KARTLAR();
  const once = aktifMarkaninIsleri(kartlar, MARKALAR());
  t("önce iki kart gizli", once.gizlenen === 2);

  /* Markanın durumu "aktif" / "yeni" yapılıyor — kartlara HİÇ DOKUNULMUYOR. */
  const geriDonen = MARKALAR().map((c) => (c.durum === "ayrildi" ? { ...c, durum: "aktif" }
    : c.durum === "donduruldu" ? { ...c, durum: "yeni" } : c));
  const sonra = aktifMarkaninIsleri(kartlar, geriDonen);
  t("hiçbir kart gizli değil", sonra.gizlenen === 0, `gizlenen: ${sonra.gizlenen}`);
  t("bütün kartlar geri geldi (aynı sırayla)", idleri(sonra.gorunenler) === idleri(KARTLAR()),
    idleri(sonra.gorunenler));
});

await bolum("8) AD EŞLEŞTİRMESİ — projenin ortak kuralıyla aynı", 4, () => {
  /* Kartlar markayı ADIYLA saklıyor ve sahada üç yazım farkı yaşandı: büyük İ/I,
   * çift boşluk, Türkçe karakterin yazılmaması. `markaninIdsi` ile AYNI eşleştirici
   * kullanıldığı için üçü de tanınır. */
  const pasif = [{ id: 1, ad: "Kanatçı Diren", durum: "ayrildi" }];
  t("büyük harfli yazım da gizleniyor",
    aktifMarkaninIsleri([{ id: "a", marka: "KANATÇI DIREN" }], pasif).gizlenen === 1);
  t("çift boşluklu yazım da gizleniyor",
    aktifMarkaninIsleri([{ id: "a", marka: "Kanatçı  Diren" }], pasif).gizlenen === 1);
  t("Türkçe karakter yazılmamış yazım da gizleniyor",
    aktifMarkaninIsleri([{ id: "a", marka: "Kanatci Diren" }], pasif).gizlenen === 1);
  /* BELİRSİZLİKTE GİZLEME YAYILMIYOR: iki marka aynı toleranslı anahtara düşüyorsa
   * eşleştirici birebir yazıma döner. "Çem" aktif olduğu için kartı GÖRÜNÜR kalmalı —
   * yoksa ayrılan "Cem" yüzünden başka bir markanın işi kaybolurdu. */
  const ikizler = [{ id: 1, ad: "Cem", durum: "ayrildi" }, { id: 2, ad: "Çem", durum: "aktif" }];
  const ikizSonuc = aktifMarkaninIsleri(
    [{ id: "a", marka: "Cem" }, { id: "b", marka: "Çem" }], ikizler);
  t("aynı anahtara düşen iki markada yalnızca gerçekten ayrılan gizleniyor",
    ikizSonuc.gizlenen === 1 && idleri(ikizSonuc.gorunenler) === "b",
    `gizlenen: ${ikizSonuc.gizlenen}, kalan: ${idleri(ikizSonuc.gorunenler)}`);
});

await bolum("9) BOZUK VE EKSİK GİRDİ — fail-open", 5, () => {
  t("müşteri listesi YOKSA hiçbir kart gizlenmiyor",
    aktifMarkaninIsleri(KARTLAR(), undefined).gizlenen === 0,
    "ilk render'da ve süzülmüş rolde liste boş gelebilir; o an kart gizlemek yanlış");
  t("müşteri listesi BOŞSA hiçbir kart gizlenmiyor",
    aktifMarkaninIsleri(KARTLAR(), []).gizlenen === 0);
  t("kart listesi yoksa boş sonuç", (() => {
    const s = aktifMarkaninIsleri(undefined, MARKALAR());
    return s.gorunenler.length === 0 && s.gizlenen === 0;
  })());
  t("listede null kayıtlar varken çökmüyor ve gizlenmiyorlar", (() => {
    const s = aktifMarkaninIsleri([null, { id: "a", marka: "Giden Butik" }, undefined],
      [...MARKALAR(), null]);
    return s.gizlenen === 1 && s.gorunenler.length === 2;
  })());
  t("marka alanı metin değilse gizlenmiyor",
    aktifMarkaninIsleri([{ id: "a", marka: null }, { id: "b", marka: 0 }], MARKALAR()).gizlenen === 0);
});

/* ── 10) İKİZ KURAL: computeLive ile AYNI SONUÇ ──────────────────────────────────
 *
 * `src/tema.jsx` → `computeLive` aynı süzgeci satır içi taşıyor (`activeClients`) ve
 * ikisi BİLEREK aynı; biri değişirse diğeri de değişmek zorunda. Burada ikisi aynı dört
 * durum üzerinde karşılaştırılıyor: `computeLive`in cirosuna (`recurring`) markanın
 * ücreti giriyorsa o marka onun için AKTİF demektir.
 *
 * `.jsx` Node'dan import edilemediği için t107'nin yöntemi: projenin zaten kullandığı
 * esbuild ile çevir, geçici `.mjs` olarak yaz, çağır, HER HÂLÜKÂRDA sil. */
const temizle = () => { try { rmSync(gecici, { force: true }); } catch { /* yoksa sorun değil */ } };
process.on("exit", temizle);
process.on("SIGINT", () => { temizle(); process.exit(130); });

await bolum("10) İKİZ KURAL — computeLive ile aynı dört cevap", 5, async () => {
  const { code } = await transform(readFileSync(path.join(kok, "src/tema.jsx"), "utf8"),
    { loader: "jsx", format: "esm", target: "node18" });
  writeFileSync(gecici, code);
  const { computeLive } = await import(gecici);

  const bosBelge = {
    cekimIsleri: [], isUcretleri: {}, isUcretDetaylari: {},
    gelirKalemleri: [], giderKalemleri: [], ofisGiderleri: [],
    personel: [], uyelikler: [], bekleyenTahsilatlar: [],
    hesaplar: [], avanslar: [], personelOdemeleri: [], monthly: [],
  };
  const UCRET = 10000;
  const temaAktifMi = (durum) => {
    const live = computeLive({ ...bosBelge, clients: [{ id: 1, ad: "Tek Marka", durum, aylikUcret: UCRET }] });
    return Number(live.recurring) === UCRET;
  };

  ["aktif", "yeni", "donduruldu", "ayrildi"].forEach((durum) => {
    const bizim = markaAktifMi({ durum });
    const tema = temaAktifMi(durum);
    t(`"${durum}" — iki süzgeç aynı cevabı veriyor (${bizim ? "görünür" : "gizli"})`,
      bizim === tema,
      `marka-aktifligi: ${bizim}, computeLive: ${tema} — iki kopya AYRIŞTI, ikisi birlikte güncellenmeli`);
  });
  /* Karşılaştırmanın kendisi boş yere geçmesin: `computeLive` dört durumda aynı cevabı
   * veriyor olsaydı (hepsi true) yukarıdaki dört kontrol hiçbir şey sınamazdı. */
  t("karşılaştırma ayırt edici (computeLive iki durumu gerçekten eliyor)",
    temaAktifMi("aktif") === true && temaAktifMi("ayrildi") === false,
    "computeLive bütün durumlara aynı cevabı veriyorsa bu bölüm boş yere geçer");
});

/* KAÇ KONTROLÜN ÇALIŞTIĞI DA SINANIYOR.
 *
 * t95 bir kez sessizce bozuldu: bölümler `await` edilmediği için hiç çalışmadı, test
 * "0 kaldı" deyip BAŞARIYLA çıktı ve koşucu da yakalamadı (çıkış kodu 0, ✗ yok). Hiçbir
 * şey ölçmeyen bir testin geçmesi, testin olmamasından daha tehlikeli: koruma var sanılır.
 * Kontrol eklerken bu sabit de artar; yasak olan sayının KENDİLİĞİNDEN düşmesi. */
const BEKLENEN = 49;
if (g + k !== BEKLENEN) {
  k++;
  console.log(`  ✗ yalnızca ${g + k - 1} kontrol çalıştı, ${BEKLENEN} olmalıydı — bir bölüm hiç koşmamış`);
}

console.log(`\n${g} geçti, ${k} kaldı`);
process.exit(k > 0 ? 1 : 0);
