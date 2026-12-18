<div align="center">

# Blank State

**Boş bir tuval. Ne istediğini yaz; sayfa seninle birlikte büyüsün.**

[![Canlı](https://img.shields.io/badge/canlı-blankstate--eta.vercel.app-1d2a44?style=for-the-badge)](https://blankstate-eta.vercel.app)
[![Demo videosu](https://img.shields.io/badge/demo-YouTube-c4302b?style=for-the-badge&logo=youtube&logoColor=white)](https://youtu.be/9RlWGgl25ow)

[![Testler](https://github.com/sayko89/Blank-Slate/actions/workflows/ci.yml/badge.svg)](https://github.com/sayko89/Blank-Slate/actions/workflows/ci.yml)
[![Pages](https://github.com/sayko89/Blank-Slate/actions/workflows/pages.yml/badge.svg)](https://github.com/sayko89/Blank-Slate/actions/workflows/pages.yml)
![Z1–Z9](https://img.shields.io/badge/Z1–Z9-otomatik%20test%20edildi-2e7d32)
![Altın set](https://img.shields.io/badge/altın%20set-10%2F10-2e7d32)
![Maliyet](https://img.shields.io/badge/sorgu%20başına-0%20%24%20(ücretsiz%20katman)-555)

<img src="docs/demo.gif" alt="Blank State çalışırken: niyet yazılır, kutu önizlenir, Evet ile saklanır, Hayır ile atılır, kutular taşınır ve büyütülür, sayfa yenilenince her şey yerinde" width="820">

<sub>Demo videosunun 3 kat hızlı hâli. Alttaki etiketler ödevin hangi maddesinin (Z1–Z9) gösterildiğini yazar.</sub>

</div>

---

## Ne yapıyor?

Kullanıcı giriş yapar ve **bomboş bir tuval** görür. Bir cümle yazar; yapay zekâ bunu bir **kutuya** çevirip tuvalde kesik çizgili bir önizleme olarak gösterir ve sorar: **"Saklayayım mı?"**

| 1. Yaz | 2. Önizle | 3. Karar ver | 4. Şekillendir |
| :---: | :---: | :---: | :---: |
| "Final sınavıma geri sayım koy: 15 Ocak 09:00" | Kutu tuvalde kesik çizgiyle belirir | **Evet** sabitler, **Hayır** iz bırakmadan siler | Başlığından sürükle, köşesinden büyüt, "ilerleme çubuğu ekle" de |

Tuval kullanıcıya özeldir ve Supabase'te saklanır: sayfayı yenilesen, başka cihazdan girsen de kutular aynı yerinde ve boyutunda durur.

**Model kod yazmaz, karar verir.** Katalogdan bir kutu türü seçip parametrelerini JSON olarak doldurur; bu JSON doğrulanmadan hiçbir şey ekrana çıkmaz. Bu yüzden model sayfaya HTML ya da script enjekte edemez, çıktısı test edilebilir.

## "Nasıl çalışır?" simülasyonu

İlk girişte uygulama kendini tanıtır: sahte bir imleç arayüzde dolaşır, sohbete yazar, önizlemeyi "Evet" ile saklar, kutuyu taşıyıp büyütür, raftan bir boya tüpü seçer ve paletten rengi değiştirir. Kullanıcının kendi tuvaline dokunulmaz; üst çubuktaki **Nasıl çalışır?** ile tekrar izlenebilir, Esc ile atlanır.

<p align="center"><img src="docs/simulasyon.gif" alt="Uygulama içi simülasyon: sahte imleç adım adım akışı gösteriyor" width="760"></p>

## Ekran görüntüleri

| İlk giriş: boş tuval | Dört kutulu tuval |
| --- | --- |
| ![Boş tuval](docs/bos-tuval.png) | ![Dört kutulu tuval](docs/dort-kutu.png) |
| **Önizleme ve "Saklayayım mı?"** | **İyileştirme ve silmeden sonra** |
| ![Önizleme](docs/onizleme-saklayayim-mi.png) | ![İyileştir ve sil](docs/iyilestir-sil.png) |

## 30 saniyede dene

1. https://blankstate-eta.vercel.app adresini aç, **Hesap oluştur**.
2. Şunları sırayla yaz ve her birine **Evet** de:
   - `Final sınavıma geri sayım koy: 15 Ocak 09:00`
   - `İstanbul hava durumu`
   - `Bugünkü yapılacaklarım: rapor yaz, faturayı öde, spora git`
3. `Seul'de saat kaç, bir saat ekle` yaz ve bu sefer **Hayır** de.
4. Bir kutuyu başlığından sürükle, sağ alt köşesinden büyüt.
5. `Geri sayıma ilerleme çubuğu ekle`, sonra `Hava durumunu sil` yaz.
6. Sayfayı yenile: her şey yerinde.
7. İstersen **Paylaş** ile salt okunur bir bağlantı oluştur ve gizli sekmede aç. Yeni bir hesapta da **Kafe** şablon kartıyla başlayabilirsin.

## Kasa ve POS aktarımı

<p align="center"><img src="docs/kasa.gif" alt="Kasa: ürünlere dokunulur, satış kaydedilir, tabloya satır düşer; 'Bir günü canlandır' ile satışlar fişe birer birer yazılır ve sonunda Z raporu çıkar" width="680"></p>

Kafe şablonunda bir **kasa** kutusu var (sohbette "kasa ekle" ya da raftaki **Kasa** tüpü de kurar):

- **Ürün düğmeleri ve sepet:** Ürüne dokun, adedi sepette artır ya da azalt; yeşil ekranlı yazar kasa göstergesi toplamı gösterir. **Satışı kaydet** deyince satış bağlı tabloya satır olarak yazılır; günün cirosu ve grafik kendiliğinden güncellenir.
- **Bir günü canlandır:** Örnek bir iş günü birkaç saniyede oynar: satışlar saatleriyle fişe birer birer düşer, ekranda gün toplamı yükselir, sonunda **Z raporu** çıkar ve satışlar tek seferde tabloya yazılır. Durdurursan hiçbir şey kaydedilmez. Ucuz ürünler daha sık, sabah ve öğlen daha yoğun satılır; gerçek veri değildir, kasanın ve bağlı kutuların nasıl çalıştığını göstermek içindir.
- **POS dosyası (CSV):** Yazar kasa ya da POS programının dışa aktardığı CSV doğrudan tabloya alınır. `;`, `,` ve sekme ayraçları, Türkçe ve İngilizce başlıklar ("Ürün", "Miktar", "Tutar", "product", "qty", "total"…) ve `1.234,50` gibi Türkçe sayı yazımı tanınır; okunamayan satırlar atlanıp sayılır.
- **Sohbetten:** "Kasa ekle" var olan satış tablosuna bağlanır ve ürünlerle fiyatları tablodaki satışlardan çıkarır; "kasaya ürün ekle: simit 20, ayran 30" yeni ürün ekler.

Canlı bir POS cihazına bağlantı yok; aktarım dosya ile. Hesap kısmı arayüzden bağımsız ve test edilir (`lib/pos.ts`).

## Sektör şablonları, paylaşım ve A2UI

| Sektör şablonu | Salt okunur paylaşım |
| --- | --- |
| ![Kafe şablonu: satışlar, ciro, grafik, stok, açılış listesi](docs/sablon-kafe.png) | ![Paylaşılan tuval: düzenleme araçları ve sohbet yok](docs/paylasilan-tuval.png) |

- **Sektör şablonları:** Boş tuvalde Kafe, Klinik ve Öğrenci kulübü kartları var; sohbette "Bir kafe işletiyorum, panel kur" demek de yeter. Şablon da tek bir önizleme olarak gelir ve **Saklayayım mı?** diye sorar; ilk giriş yine boş tuvalle başlar. Şablonlar modeli çağırmaz: deterministik, ücretsiz ve test edilir (`lib/templates.ts`).
- **Salt okunur bağlantı:** Üst çubuktaki **Paylaş** ile tuval `/p/<jeton>` adresinden düzenlenemez biçimde paylaşılır. Sohbet, geçmiş ve hesap bilgisi dışarı çıkmaz. Paylaşım kapatılınca bağlantı hemen 404 verir; tekrar açınca yeni bir jeton üretilir. Jeton 144 bit rastgeledir; veritabanında yine gizli anahtarla korunan bir fonksiyonla aranır (`supabase/migrations/0002_share.sql`).
- **A2UI uyumu:** Tuval, Google'ın açık [A2UI 1.0](https://a2ui.org) standardındaki mesajlar olarak dışa aktarılır (Paylaş → A2UI dosyasını indir) ve **Paylaş → A2UI dosyasından yükle** ile geri kurulur. Yüklenen kutular hemen kaydedilmez: önizleme olarak gelir ve **Saklayayım mı?** diye sorulur; kimlikleri yenilenir (mevcut kutularla çakışmaz), tablo bağları yeni kimliklere taşınır ve kutular mevcut tuvalin altına yerleşir. Hatalı dosya tuvale dokunmaz, nedeni sohbette yazar. Kutular Blank State'in yayındaki [A2UI kataloğuyla](https://blankstate-eta.vercel.app/a2ui/catalog.json) tanımlı; tablo satırları ve liste maddeleri bileşenin içinde değil veri modelinde tutulur ve `@path` ile bağlanır. İçe aktarılan her kutu aynı doğrulamadan geçer, yani başka bir ajanın A2UI çıktısı da güvensiz bağlantı ya da katalog dışı bileşen getiremez (`lib/a2ui.ts`).

<details>
<summary><b>Örnek A2UI çıktısı</b></summary>

```jsonl
{"version":"1.0","createSurface":{"surfaceId":"blank-state","catalogId":"https://blankstate-eta.vercel.app/a2ui/catalog.json"}}
{"version":"1.0","updateDataModel":{"surfaceId":"blank-state","path":"/","value":{"tables":{"tbl_1":{"rows":[{"id":"r1","urun":"Latte","adet":31,"tutar":3565}]}},"checklists":{}}}}
{"version":"1.0","updateComponents":{"surfaceId":"blank-state","components":[{"id":"root","component":"Board","columns":12,"children":["tbl_1","c_2"]},{"id":"tbl_1","component":"DataTable","layout":{"x":0,"y":2,"w":7,"h":6},"title":"Bugünkü satışlar","columns":[{"key":"urun","label":"Ürün","type":"text"},{"key":"adet","label":"Adet","type":"number"},{"key":"tutar","label":"Tutar (TL)","type":"number"}],"rows":{"@path":"/tables/tbl_1/rows"}},{"id":"c_2","component":"Stat","layout":{"x":7,"y":2,"w":5,"h":2},"label":"Günün cirosu","table":"tbl_1","column":"tutar","aggregate":"sum","unit":"TL","limit":12000}]}}
```

</details>

## İş modeli

**Blank State, küçük işletmelerin ve öğrenci topluluklarının Excel'e ya da pahalı bir yazılıma geçmeden, ne istediklerini Türkçe söyleyerek kendi çalışma sayfalarını kurmasını sağlar. Bireysel kullanım ücretsizdir; işletmeler kullanıcı başına değil işletme başına sabit aylık ücret öder, isteyen işletme bir defalık kurulum ziyareti (insan FDE) satın alır.**

| | |
| --- | --- |
| Ödeyen müşteri | 1–9 çalışanlı hizmet işletmeleri: kafe, klinik ve muayenehane, kurs, küçük dükkân |
| Ücretsiz kullanıcı | Öğrenciler ve kulüpler; ilk kullanıcılar ve işletmelere ulaşan kanal |
| Ana gelir (varsayım) | İşletme planı: işletme başına aylık 249 TL |
| Yan gelir (varsayım) | Kurulum ziyareti: bir kişi işletmeye gidip tuvali kendi verileriyle kurar, bir defalık 1.500 TL |
| Maliyet | Sorgu başına 0 $ (ücretsiz katman) ile ≈0,003–0,005 $ (ücretli katman) |
| İlk hedef (12 ay, varsayım) | Bir kampüs çevresinde 20 ücretsiz kulüp, 10 ödeyen işletme |

**Kullanım senaryoları**, kim hangi anda ne görüyor:

| Kullanıcı | An | Ne görüyor | Durum |
| --- | --- | --- | --- |
| Kafe sahibi | Sabah açılışta | Kafe şablonu: kasa, satış tablosu, limitli ciro kutusu, grafik, stok, açılış listesi | Uygulamada çalışıyor |
| Kafe sahibi | Kasada, gün içinde | Ürüne dokunur, satış tabloya yazılır; akşam POS programının CSV'sini yükler | Uygulamada çalışıyor |
| Klinik sekreteri | Telefonda randevu alırken | Randevu tablosu, kayıt formu, sayaç, gün sonu listesi | Uygulamada çalışıyor |
| Klinikteki hekim | Gün içinde, telefonunda | Aynı tuval, salt okunur bağlantıyla | Uygulamada çalışıyor |
| Öğrenci kulübü başkanı | Etkinlikten önce | Geri sayım, üye listesi, kayıt formu; bağlantı WhatsApp grubunda | Uygulamada çalışıyor |
| İşletme + kurulum ekibi | Satın almadan sonra | İşletmenin kendi verileriyle kurulmuş tuval | Plan, varsayım |

Değer önerisi, gelir ve birim ekonomisi, pazar (TÜİK verileriyle), rakipler, pazara giriş ve sınanacak varsayımlar ile eşikleri: **[docs/is-modeli.md](docs/is-modeli.md)**

## Ödev gereksinimleri (Z1–Z9)

Her satır `e2e/odev.py` uçtan uca testinde otomatik olarak doğrulanır ve demo videosunda aynı sırayla görünür.

| # | Gereksinim | Nasıl karşılanıyor |
| --- | --- | --- |
| Z1 | Giriş, kullanıcıya özel tuval | E-posta + şifre (bcrypt), imzalı JWT çerezi. Tuval kullanıcı kimliğiyle saklanır. |
| Z2 | İlk girişte boş tuval | Yeni hesabın tuvali boştur; ortada örnek isteklerle bir davet çıkar. |
| Z3 | Niyetten kutu | Mesaj → ajan → katalogdan bir kutu tanımı (JSON). Model HTML üretmez. |
| Z4 | Önizleme + "Saklayayım mı?" | Değişiklik önce kesik çizgili önizleme olur. Evet kaydeder, Hayır atar ve reddi tercih profiline yazar. Sohbete "evet / hayır" yazmak da çalışır. |
| Z5 | Sabitle, taşı, boyutlandır | 12 sütunlu ızgara. Kutu başlığından tutup sürüklenir, sağ alt köşeden boyutlandırılır, −/+ düğmeleri de var. Çakışan kutular aşağı itilir. |
| Z6 | İstekle iyileştir ve sil | "Geri sayıma ilerleme çubuğu ekle", "şehri Ankara yap", "hava durumunu sil" gibi istekler var olan kutuyu hedefler; yine önizleme ve onayla. |
| Z7 | Kalıcılık | Konum ve boyut (`layout {x,y,w,h}`) her değişiklikte Supabase'e yazılır; yenileyince aynen gelir. Sürüm geçmişi ve Geri al da var. |
| Z8 | Canlıda | Vercel (https://blankstate-eta.vercel.app) ve GitHub Pages. |
| Z9 | Güvenli hata yönetimi | Bozuk/katalog dışı model çıktısı reddedilir; LLM zaman aşımı (20 sn) ya da kota hatasında kural motoruna düşülür ve kullanıcıya söylenir; boş/bozuk istek 400 ile açıklanır; bağlantılar yalnızca http/https; hava servisi hatası kutunun içinde gösterilir. |

## Kutu kataloğu

`note` (not), `checklist` (yapılacaklar), `countdown` (geri sayım, ilerleme çubuğu), `clock` (saat dilimiyle saat), `weather` (Open-Meteo ile anlık hava), `link` (bağlantı), `table` (tablo), `chart` (tablodan grafik), `stat` (toplam / ortalama, limit uyarısı), `form`, `heading`, `text`.

`register` (kasa: ürün düğmeleri, sepet, POS CSV). Kutular sohbetten ya da şövalenin rafındaki boya tüplerinden eklenir: tüpe dokununca eklenir, tuvale sürükleyince bırakılan ızgara hücresine oturur.

## Teknolojiler

| Katman | Seçim |
| --- | --- |
| Uygulama | Next.js 16 (App Router), React 19, TypeScript |
| LLM | Gemini Flash (`gemini-flash-latest`) ya da OpenRouter ücretsiz katman; ikisi de `temperature: 0`, sabit model, JSON çıktı. Anahtar yoksa kural tabanlı Türkçe niyet motoru. Claude desteği isteğe bağlı. |
| Veri | Supabase (Postgres, RLS açık, yalnızca gizli anahtarla korunan RPC fonksiyonları) |
| Yayın | Vercel (her `main` push'unda otomatik), GitHub Pages (sunucusuz demo) |
| Kimlik | bcryptjs, jose (JWT çerezi) |
| Test | node:test + tsx (birim, altın set, şema), Playwright Python (Z1–Z9 uçtan uca, snapshot) |
| CI | GitHub Actions |

## Mimari

```mermaid
flowchart TD
    U([Kullanıcı]) -- "Final sınavıma geri sayım koy" --> API["/api/chat"]
    API --> AG{Ajan}
    AG -- anahtar var --> LLM["Gemini Flash / OpenRouter<br/>temperature 0, JSON karar"]
    AG -- anahtar yok --> RM["Türkçe kural motoru"]
    LLM -. "hata / zaman aşımı / bozuk çıktı" .-> RM
    LLM --> V["spec.ts<br/>şema + ızgara doğrulaması"]
    RM --> V
    V -- geçersiz --> E["Anlaşılır hata mesajı (Z9)"]
    V -- geçerli --> P["Önizleme<br/>Saklayayım mı?"]
    P -- Evet --> DB[("Supabase<br/>bs_* RPC")]
    P -- Hayır --> X["Atılır, ret sayılır"]
    DB --> B["Board.tsx<br/>12 sütun ızgara"]
```

```mermaid
sequenceDiagram
    actor K as Kullanıcı
    participant T as Tuval
    participant S as Sunucu
    participant M as Model
    participant D as Supabase
    K->>T: "İstanbul hava durumu"
    T->>S: POST /api/chat
    S->>M: katalog + tuval + mesaj
    M-->>S: {"action":"create","box":{"type":"weather",...}}
    S->>S: doğrula, yerleşim bul
    S-->>T: kesik çizgili önizleme
    T->>K: Saklayayım mı?
    K->>T: Evet
    T->>S: POST /api/proposals (accept)
    S->>D: bs_save_canvas
    K->>T: kutuyu sürükle / köşeden büyüt
    T->>S: move {x,y,w,h}
    S->>D: kaydet (Z7)
```

**Temel karar: yapay zekâ kod yazmaz, karar verir.** Model katalogdan bir kutu türü seçip parametrelerini JSON olarak doldurur. Bu JSON `lib/spec.ts` içinde doğrulanmadan hiçbir şey uygulanmaz ve kutular React bileşenleriyle düz metin olarak çizilir. Bu yüzden model sayfaya HTML ya da script enjekte edemez. Aynı yön Google'ın açık [A2UI](https://github.com/google/A2UI) standardında da var.

| Dosya | Görevi |
| --- | --- |
| `lib/spec.ts` | Kutu şeması, ızgara yerleşimi, çakışma çözümü, doğrulama, işlemlerin uygulanması |
| `lib/agent/llm.ts` | Gemini / OpenRouter karar ajanı, sistem istemi, çıktı ayrıştırma, yedeğe düşme |
| `lib/agent/demo.ts`, `lib/agent/intent.ts` | Anahtarsız Türkçe niyet motoru (tarih, şehir, URL, liste ayrıştırma; Türkiye saati) |
| `lib/agent/suggest.ts`, `profile.ts` | Bir sonraki adımı öneren motor ve kabul/ret sayaçlarından tercih çıkarımı |
| `lib/service.ts` | Sohbet, önizleme önerisi, Evet/Hayır, düzenleme, geri alma, sürümler |
| `lib/store*.ts` | Depo arayüzü: Supabase (canlı), dosya (yerel), localStorage (Pages demosu) |
| `components/Board.tsx` | Izgara, sürükle-taşı, köşeden boyutlandır, canlı önizleme ve "Saklayayım mı?" |
| `components/blocks.tsx` | Kutu bileşenleri (geri sayım, saat, hava, bağlantı, tablo, grafik…) |
| `components/Atelier.tsx`, `Tour.tsx` | Şövale, raf (sürükle-bırak), palet, stok kutusu; "Nasıl çalışır?" simülasyonu |
| `supabase/migrations/` | Tablolar, `bs_*` RPC fonksiyonları ve paylaşım jetonuyla arama |
| `lib/templates.ts` | Kafe, klinik ve öğrenci kulübü şablonları |
| `lib/pos.ts` | Kasa: sepetten satır, POS CSV okuma, gün simülasyonu |
| `lib/a2ui.ts`, `public/a2ui/catalog.json` | A2UI 1.0 dışa/içe aktarma ve Blank State kataloğu |
| `app/p/[token]`, `components/SharedCanvas.tsx` | Salt okunur paylaşım sayfası |

## Kurulum

<details>
<summary><b>Yerelde çalıştırma (Windows PowerShell), Supabase ve Vercel</b></summary>


Gerekenler: Node.js 20 veya üstü. Uçtan uca testler için Python 3.10+.

```powershell
git clone https://github.com/sayko89/Blank-Slate.git
cd Blank-Slate
npm install
copy .env.example .env.local
# .env.local içine GEMINI_API_KEY yaz (ücretsiz: https://aistudio.google.com/apikey).
# Boş bırakırsan uygulama kural motoruyla çalışır.
npm run dev
```

`http://localhost:3000` adresini aç, hesap oluştur. Sol üstteki rozet hangi motorun çalıştığını gösterir.

API anahtarları yalnızca `.env.local` dosyasında ve Vercel ortam değişkenlerinde durur; `.env` ve `.env.local` `.gitignore`'dadır ve repoda hiçbir anahtar yoktur.

### Supabase ve Vercel

1. Supabase'te `supabase/migrations/` içindeki iki dosyayı sırayla (`0001_blank_state.sql`, `0002_share.sql`) çalıştır; kendi gizli anahtarının SHA-256 özetini `private.app_config` tablosuna yaz (komut dosyanın sonunda).
2. Vercel'de repoyu bağla ve ortam değişkenlerini ekle: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `BLANK_STATE_DB_SECRET`, `BLANK_STATE_SESSION_SECRET` (32+ karakter) ve isteğe bağlı `GEMINI_API_KEY`.

Güvenlik modeli: tablolara herkese açık anahtarla doğrudan erişim yok (RLS açık, politika yok). Sunucu yalnızca `bs_*` fonksiyonlarını çağırır; bunlar her çağrıda gizli anahtarı doğrular. `service_role` anahtarı kullanılmaz.

</details>

## Testler ve sonuçlar

```powershell
npm test                                  # birim, altın set, şema, LLM, şablonlar, A2UI, paylaşım, kasa
npm run build; npx next start -p 3123     # ayrı bir pencerede
python e2e/odev.py                        # Z1–Z9 uçtan uca
python e2e/yol_haritasi.py                # şablon, kasa, POS CSV, paylaşım, A2UI dışa/içe aktarma
python e2e/snapshot.py                    # ekran görüntüsü karşılaştırması
$env:GEMINI_API_KEY="..."; npm run golden:llm   # altın seti gerçek modele karşı çalıştırır
```

| Test | Ne doğrular | Sonuç |
| --- | --- | --- |
| Birim testleri (`tests/core.test.mts`) | Şema doğrulama, normalize etme, servis akışı (Z3–Z7), Supabase deposu, Claude ajanı | geçti |
| Altın set (`tests/golden.json`, `tests/golden.test.mts`) | 10 niyetin doğru işlem (oluştur / güncelle / sil / taşı) ve doğru kutu türüne dönüşmesi; her sonucun şemaya ve ızgaraya uyması | 10 / 10 niyet doğru (kural motoru) |
| Şema ve güvenlik | `javascript:` bağlantı reddi, çakışma çözümü, ızgara sınırları, Türkiye saatiyle tarih | geçti |
| LLM katmanı | Bozuk / düz metin / katalog dışı çıktının reddi; Gemini isteğinin `temperature: 0` ve sabit modelle gitmesi; zaman aşımı ve 429'da yedeğe düşme | geçti (sahte ağ ile) |
| Şablonlar (`tests/templates.test.mts`) | Üç şablonun şemaya uyması, kutuların çakışmaması ve ızgarada kalması, grafik/özet/formun gerçekten tabloya bağlı olması; sohbetten tanınma ("Kafede kurabiye yedim" şablon açmaz); önizleme + Evet; şablon üzerinde limit ve yeni sütun | geçti |
| A2UI (`tests/a2ui.test.mts`) | v1.0 zarfı, `root` kökü, verinin `@path` ile bağlanması; üç şablonda dışa aktar → geri oku sonucunun birebir aynı olması (JSONL dahil); yanlış sürüm, yabancı katalog, katalog dışı bileşen, `javascript:` bağlantı ve kırık tablo bağının reddi; katalogun A2UI 1.0 kurallarına uyması ve yayındaki dosyayla aynı olması | geçti |
| Kasa ve POS (`tests/pos.test.mts`) | Sepetin tablo satırına dönüşmesi (tutar = adet × fiyat); kasanın tabloya, sayı türünde tutar sütununa ve en az bir ürüne bağlı olması; tablo silinince kasanın da kalkması; tablodan ürün ve birim fiyat çıkarma; sohbetten kasa kurma ve ürün ekleme; POS CSV'de TR/EN başlıklar, ayraçlar, tırnaklı alanlar, `1.234,50` biçimi ve bozuk satır; gün simülasyonunun aynı tohumla aynı günü üretmesi | geçti |
| Paylaşım (`tests/share.test.mts`) | Bağlantının yalnızca tuvali döndürmesi (sohbet, geçmiş, kimlik yok); kapatınca geçersiz olması, tekrar açınca yeni jeton; geçersiz jetonların depoya hiç sorulmaması; Supabase RPC çağrısı | geçti |
| Uçtan uca (`e2e/odev.py`) | Z1–Z9'un tamamı gerçek tarayıcıda: giriş, boş tuval, 4 kutu, bir Hayır, taşıma, boyutlandırma, iyileştirme, silme, yenileme sonrası kalıcılık, bozuk isteğe 400 | geçti |
| Uçtan uca (`e2e/yol_haritasi.py`) | Şablon kartı → 7 kutulu önizleme → Evet; kasada 2 latte + 1 çay → tabloya 2 satır, ciro 10.490 TL; gün simülasyonu → Z raporu ve 12 satır; POS CSV → 2 satır aktarıldı, 1 atlandı; A2UI dosyasını başka hesapta yükleme → önizleme → Evet, bozuk dosyada tuval değişmez; Paylaş → bağlantı; A2UI dosyasını indirip okuma; oturumsuz tarayıcıda salt okunur görünüm (düzenleme araçları ve sohbet yok); paylaşımı kapatınca 404 | geçti |
| Snapshot (`e2e/snapshot.py`) | Sabit saat ve sabit hava verisiyle aynı 4 kutulu tuvalin piksel piksel aynı çizilmesi (eşik %0,5). İlk çalıştırma `e2e/baseline/tuval.png` referansını üretir, sonrakiler ona karşı karşılaştırır; CI'da iki kez çalışır. | geçti (ardışık çalıştırmalarda fark %0) |
| Toplam | `npm test` | 35 / 35 |

Her push'ta GitHub Actions hepsini çalıştırır ve ekran görüntülerini **Artifacts → ekran-goruntuleri** altına yükler. Altın setin gerçek LLM sonucu anahtar gerektirdiği için CI'da çalışmaz; `npm run golden:llm` bir sonuç tablosu basar.

## Sorgu başına yaklaşık maliyet

Sistem istemi yaklaşık 2.000 karakter (~700 token); tuvaldeki kutuların JSON'u eklenince bir istek tipik olarak 1.000–2.000 girdi token'ı ve 100–200 çıktı token'ı tutar.

| Kurulum | Sorgu başına |
| --- | --- |
| Gemini Flash, ücretsiz katman (varsayılan) | **0 $** (dakika/gün kotası dolarsa kural motoruna düşülür) |
| OpenRouter `:free` modelleri | **0 $** |
| Gemini Flash, ücretli katman (ör. 1,50 $ / 1M girdi, 7,50 $ / 1M çıktı) | yaklaşık **0,003–0,005 $** (1.000 sorgu ≈ 3–5 $) |
| Kural motoru (anahtarsız) | **0 $** |

Barındırma Vercel Hobby ve Supabase Free katmanlarında ücretsizdir.

## Literatürle bağlantı

| Çalışma | Projedeki karşılığı |
| --- | --- |
| [Generative UI: Definition and Design Space](https://arxiv.org/pdf/2612.10732) (2026) | Oluşturulduktan sonra donmayan, zamanla büyüyen sayfa |
| [Elicitive User Interfaces](https://arxiv.org/pdf/2609.23642) (2026) | Önizleme + onay; belirsiz istekte seçenek sunma; öneri sıklığı ayarı |
| [Generative and Malleable UIs](https://arxiv.org/html/2503.04084v1) (CHI 2025) | Kod yerine veri modeli (JSON spec) üretmek |
| [Conversational Customization](https://arxiv.org/abs/2605.11149) (UIST 2026) | Geri alma, sürüm geçmişi, güvenli deneme |

## Yol haritası

- [x] Sektöre özel başlangıç şablonları (kafe, klinik, öğrenci kulübü)
- [x] Spec biçimini A2UI ile uyumlu hâle getirmek (dışa ve içe aktarma, özel katalog)
- [x] Tuvali salt okunur bir bağlantıyla paylaşmak
- [x] İş modeli ve kullanım senaryoları ([docs/is-modeli.md](docs/is-modeli.md))
- [ ] 3–5 gerçek işletmeyle saha denemesi (varsayım kaydındaki eşiklerle)
- [x] A2UI içe aktarmayı arayüze eklemek (dosyadan tuval kurma, önizleme ve onayla)
- [x] Kasa kutusu ve POS verisini (CSV) tabloya almak; gün simülasyonu
- [ ] Canlı POS / yazar kasa entegrasyonu (bir sağlayıcının API'siyle)

---

<div align="center"><sub>YZM301, AI Forward Deployed Engineer ödevi. Safiye Özkan</sub></div>
