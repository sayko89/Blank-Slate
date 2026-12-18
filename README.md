# Blank State: konuştukça büyüyen tuval

[![Test ve ekran görüntüleri](https://github.com/sayko89/Blank-Slate/actions/workflows/ci.yml/badge.svg)](https://github.com/sayko89/Blank-Slate/actions/workflows/ci.yml)
[![GitHub Pages demosu](https://github.com/sayko89/Blank-Slate/actions/workflows/pages.yml/badge.svg)](https://github.com/sayko89/Blank-Slate/actions/workflows/pages.yml)

| | |
| --- | --- |
| **Canlı uygulama** | https://blankstate-eta.vercel.app (Vercel + Supabase; hesabın ve tuvalin veritabanında saklanır) |
| **Demo videosu** | _YouTube bağlantısı buraya eklenecek_ |
| **Tarayıcı demosu** | https://sayko89.github.io/Blank-Slate/ (sunucusuz; veriler yalnızca senin tarayıcında kalır) |
| **Ders** | YZM301, AI-native tuval ödevi (AI Forward Deployed Engineer kapsamı) |

Blank State boş bir tuvalle başlar. Kullanıcı giriş yapar ve ne istediğini bir cümleyle yazar: "Final sınavıma geri sayım koy", "İstanbul hava durumu", "Bugünkü yapılacaklarım: …". Yapay zekâ bu isteği bir **kutuya** (widget) çevirir ve tuvalde önizler: **"Saklayayım mı?"** Kullanıcı **Evet** derse kutu tuvale sabitlenir, **Hayır** derse iz bırakmadan kaybolur. Kutular sürüklenip taşınır, köşesinden büyütülür, yeni bir istekle iyileştirilir ya da silinir. Her şey kullanıcıya özel olarak saklanır; sayfa yenilense de yerinde durur.

| İlk giriş: boş tuval | Dört kutulu tuval |
| --- | --- |
| ![Boş tuval](docs/bos-tuval.png) | ![Dört kutulu tuval](docs/dort-kutu.png) |

| Önizleme ve "Saklayayım mı?" | İyileştirme ve silmeden sonra |
| --- | --- |
| ![Önizleme](docs/onizleme-saklayayim-mi.png) | ![İyileştir ve sil](docs/iyilestir-sil.png) |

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

Kutular sohbetten ya da şövalenin rafındaki boya tüplerinden eklenir: tüpe dokununca eklenir, tuvale sürükleyince bırakılan ızgara hücresine oturur.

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

```
Kullanıcı ── mesaj ──▶ /api/chat ──▶ service.chat()
                                        │
                                        ▼
                Ajan seçimi (lib/agent/index.ts)
     Gemini / OpenRouter ─(hata, zaman aşımı)─▶ kural motoru (yedek)
                                        │  karar JSON'u: create | update | delete | move | clarify
                                        ▼
               spec.ts: işlemleri doğrular (tür, alanlar, URL, ızgara sınırları)
                                        │
                                        ▼
                Önizleme önerisi (source: "intent") ── "Saklayayım mı?"
                     │ Evet                                   │ Hayır
                     ▼                                        ▼
         tuval JSON + sürüm + günlük               atılır, ret sayacı artar
                     │
                     ▼
    Supabase RPC (bs_save_canvas) ◀── kullanıcı kimliği + gizli anahtar
                     │
                     ▼
     React: Board.tsx ızgarayı çizer; kutular kendi bileşenleriyle (blocks.tsx)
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
| `supabase/migrations/0001_blank_state.sql` | Tablolar ve `bs_*` RPC fonksiyonları |

## Kurulum (Windows PowerShell)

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

1. Supabase'te `supabase/migrations/0001_blank_state.sql` dosyasını çalıştır; kendi gizli anahtarının SHA-256 özetini `private.app_config` tablosuna yaz (komut dosyanın sonunda).
2. Vercel'de repoyu bağla ve ortam değişkenlerini ekle: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `BLANK_STATE_DB_SECRET`, `BLANK_STATE_SESSION_SECRET` (32+ karakter) ve isteğe bağlı `GEMINI_API_KEY`.

Güvenlik modeli: tablolara herkese açık anahtarla doğrudan erişim yok (RLS açık, politika yok). Sunucu yalnızca `bs_*` fonksiyonlarını çağırır; bunlar her çağrıda gizli anahtarı doğrular. `service_role` anahtarı kullanılmaz.

## Testler ve sonuçlar

```powershell
npm test                                  # birim + altın set + şema + LLM katmanı
npm run build; npx next start -p 3123     # ayrı bir pencerede
python e2e/odev.py                        # Z1–Z9 uçtan uca
python e2e/snapshot.py                    # ekran görüntüsü karşılaştırması
$env:GEMINI_API_KEY="..."; npm run golden:llm   # altın seti gerçek modele karşı çalıştırır
```

| Test | Ne doğrular | Sonuç |
| --- | --- | --- |
| Birim testleri (`tests/core.test.mts`) | Şema doğrulama, normalize etme, servis akışı (Z3–Z7), Supabase deposu, Claude ajanı | 12 / 12 geçti |
| Altın set (`tests/golden.json`, `tests/golden.test.mts`) | 10 niyetin doğru işlem (oluştur / güncelle / sil / taşı) ve doğru kutu türüne dönüşmesi; her sonucun şemaya ve ızgaraya uyması | 10 / 10 niyet doğru (kural motoru) |
| Şema ve güvenlik | `javascript:` bağlantı reddi, çakışma çözümü, ızgara sınırları, Türkiye saatiyle tarih | geçti |
| LLM katmanı | Bozuk / düz metin / katalog dışı çıktının reddi; Gemini isteğinin `temperature: 0` ve sabit modelle gitmesi; zaman aşımı ve 429'da yedeğe düşme | geçti (sahte ağ ile) |
| Uçtan uca (`e2e/odev.py`) | Z1–Z9'un tamamı gerçek tarayıcıda: giriş, boş tuval, 4 kutu, bir Hayır, taşıma, boyutlandırma, iyileştirme, silme, yenileme sonrası kalıcılık, bozuk isteğe 400 | geçti |
| Snapshot (`e2e/snapshot.py`) | Sabit saat ve sabit hava verisiyle aynı 4 kutulu tuvalin piksel piksel aynı çizilmesi (eşik %0,5). İlk çalıştırma `e2e/baseline/tuval.png` referansını üretir, sonrakiler ona karşı karşılaştırır; CI'da iki kez çalışır. | geçti (ardışık çalıştırmalarda fark %0) |
| Toplam | `npm test` | 18 / 18 |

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

- [ ] Sektöre özel başlangıç şablonları (kafe, klinik, öğrenci kulübü)
- [ ] Spec biçimini A2UI ile uyumlu hâle getirmek
- [ ] Tuvali salt okunur bir bağlantıyla paylaşmak
- [ ] 3–5 gerçek işletmeyle saha denemesi
