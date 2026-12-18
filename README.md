# Blank State: konuştukça büyüyen tuval

[![Test ve ekran görüntüleri](https://github.com/sayko89/Blank-Slate/actions/workflows/ci.yml/badge.svg)](https://github.com/sayko89/Blank-Slate/actions/workflows/ci.yml)
[![GitHub Pages demosu](https://github.com/sayko89/Blank-Slate/actions/workflows/pages.yml/badge.svg)](https://github.com/sayko89/Blank-Slate/actions/workflows/pages.yml)

**Canlı uygulama:** https://blankstate-eta.vercel.app (Vercel + Supabase; hesabın ve tuvalin veritabanında saklanır)

**Tarayıcı demosu:** https://sayko89.github.io/Blank-Slate/ (sunucusuz; veriler yalnızca senin tarayıcında saklanır)

Blank State, boş bir sayfayla başlayan bir web uygulaması. Kullanıcı giriş yapar ve ne istediğini anlatır. Sayfa bu isteğe göre kendini kurar, ardından her adımda bir sonrakini önerir: "Kategori grafiği ekleyeyim mi?", "Aylık limit koyalım mı?" gibi. Kullanıcı **Ekle** ya da **Geç** der. Sayfa zamanla onun işine yarayan küçük bir araca dönüşür.

Proje, *AI forward deployed engineer* (FDE) ödevi kapsamında yapıldı. İnsan bir FDE müşterinin yanına gider, ihtiyacını anlar, küçük bir çözüm kurar ve geri bildirime göre büyütür. Blank State aynı döngüyü her kullanıcının yanında çalışan bir yapay zekâyla yapıyor. Bu döngüyü insan FDE'nin ekonomik olarak hizmet veremediği küçük işletmelere (kuaför, kafe, klinik) götürmeyi amaçlıyor.

![Simülasyon: öneriler tuvalde kurşun kalem taslağı olarak](docs/simulasyon-oneri.png)

Arayüz bir resim atölyesi gibi kurulu:

- **Tuval:** Şövaleye oturmuş tuval, kullanıcının sayfası.
- **Raf:** Şövalenin rafındaki boya tüpleri bileşenleri temsil ediyor (Başlık, Metin, Liste, Tablo, Form, Özet, Grafik, Not). Dokununca tuvale eklenir. Tutup sürüklersen tuvalde yeşil bir çizgi bırakma yerini gösterir; bıraktığın yerde oluşur.
- **Palet:** Paletteki boya lekeleri tuvalin rengini belirler.
- **Stok kutusu:** Tuvalde ne olduğunu ve kaç kayıt bulunduğunu gösterir; satıra tıklayınca o parçaya gidilir.
- **Öneriler:** AI'ın önerileri tuvalin üstünde kurşun kalem taslağı olarak durur.

- **Nasıl çalışır? simülasyonu:** İlk girişte sahte bir imleç arayüzde dolaşır. Sohbete yazar, öneriye "Ekle" der, raftan tüp seçer, paletten renk değiştirir; her adımda kısa bir açıklama balonu çıkar. Kullanıcının kendi tuvaline dokunulmaz. Üst çubuktaki **Nasıl çalışır?** düğmesiyle tekrar izlenebilir; Esc ile atlanır.

![Simülasyon: raftan tüp seçme](docs/simulasyon-raf.png)

## Ne yapabiliyor

- **Giriş ve kişisel sayfa:** E-posta ve şifreyle hesap açılır. Her kullanıcının kalıcı, kendine ait bir sayfası olur.
- **Sohbetle kurulum:** "Aylık harcamalarımı takip etmek istiyorum" gibi bir cümle; başlık, tablo ve örnek satırlar olarak sayfaya yansır.
- **Sayfada taslak öneriler:** Öneriler, kabul edilene kadar sayfanın üstünde kesik çizgili kurşun kalem taslakları olarak durur. Kabul edilince mürekkebe dönüşür ve kısa süre fosforlu kalemle vurgulanır.
- **Belirsizlikte soru sorma:** İstek net değilse ajan tahmin yürütmez. "Liste mi, tablo mu, not mu?" diye seçenek sunar.
- **Canlı bileşenler:** Tablo, yapılacaklar listesi, form, özet sayı (limit uyarılı), grafik, not, başlık. Grafik ve özetler tabloya bağlıdır; satır eklendikçe güncellenir.
- **Doğrudan düzenleme:** Satır ekleme ve silme, madde işaretleme, metne tıklayıp düzenleme, bileşen kaldırma.
- **Doğal onay:** Sohbete "evet" ya da "hayır" yazmak, en son öneriye cevap sayılır.
- **Geri al ve sürüm geçmişi:** Her değişiklik bir sürüm olarak kaydedilir. İstenen sürüme tek tıkla dönülür.
- **Karar günlüğü:** Hangi değişikliğin kim tarafından, neden yapıldığı yazılır.
- **Tercih öğrenme:** Kabul edilen ve geçilen öneri türleri sayılır. İki kez geçilen bir türü ajan artık önermez. Öneri sıklığı "Kapalı / Az / Çok" olarak ayarlanabilir.
- **İki çalışma modu:** `ANTHROPIC_API_KEY` tanımlıysa Claude ile, değilse kural tabanlı **demo ajanıyla** çalışır. Demo modu sunumda internet ya da anahtar sorunu yaşanmasın diye var.

## GitHub Actions

| İş akışı | Ne yapar |
| --- | --- |
| `ci.yml` | Her push'ta birim testlerini, üretim derlemesini ve Playwright ile 5 uçtan uca senaryoyu (simülasyon ve sürükle-bırak dahil) çalıştırır. Ekran görüntülerini çalıştırmanın **Artifacts** bölümüne `ekran-goruntuleri` adıyla yükler. |
| `pages.yml` | Tarayıcıda çalışan demoyu (`scripts/build-static.mjs`) derleyip GitHub Pages'e yayınlar. Bu sürümde sunucu yoktur: aynı servis kodu tarayıcıda çalışır, veriler `localStorage`'da tutulur ve demo ajanı kullanılır. |

## Çalıştırma (Windows PowerShell)

Gerekenler: Node.js 20 veya üstü.

```powershell
cd Blank-Slate
npm install
copy .env.example .env.local   # Claude kullanacaksan ANTHROPIC_API_KEY'i doldur
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini aç, bir hesap oluştur ve başla. Anahtar yoksa sağ üstte "Demo modu" yazar.

Testler:

```powershell
npm test
```

Üretim derlemesi:

```powershell
npm run build
npm start
```

Canlıda `BLANK_STATE_SESSION_SECRET` değişkenine en az 32 karakterlik rastgele bir değer vermek zorunlu.

## Supabase ve Vercel ile canlıya alma

Canlı sürüm Vercel'de çalışır ve verileri Supabase'te (Postgres) tutar. Gerekli ortam değişkenleri tanımlı değilse uygulama yerel `data/` klasörünü kullanır. Vercel'in dosya sistemi kalıcı olmadığı için orada Supabase zorunludur.

**Güvenlik modeli:** Tablolara tarayıcıdan ya da herkese açık anahtarla doğrudan erişim yoktur (RLS açık, politika yok). Sunucu yalnızca `bs_*` veritabanı fonksiyonlarını çağırır. Bu fonksiyonlar her çağrıda sunucunun gizli anahtarını (`BLANK_STATE_DB_SECRET`) doğrular; anahtarın yalnızca SHA-256 özeti, dışarıya kapalı `private` şemasında tutulur. Böylece `service_role` anahtarına gerek kalmaz.

1. **Supabase:** Yeni bir projede `supabase/migrations/0001_blank_state.sql` dosyasını çalıştır. Ardından kendi gizli anahtarının SHA-256 özetini `private.app_config` tablosuna yaz (komut dosyanın sonunda).
2. **Vercel:** Bu repoyu Vercel'e bağla ve şu ortam değişkenlerini ekle:

   | Değişken | Değer |
   | --- | --- |
   | `SUPABASE_URL` | Supabase Project URL |
   | `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable anahtarı (herkese açık olabilir) |
   | `BLANK_STATE_DB_SECRET` | 1. adımda özetini yazdığın gizli anahtar |
   | `BLANK_STATE_SESSION_SECRET` | Oturum çerezini imzalamak için en az 32 karakterlik rastgele metin |
   | `ANTHROPIC_API_KEY` | İsteğe bağlı. Verilirse Claude, verilmezse demo ajanı çalışır. |

3. Her `main` push'unda Vercel kendiliğinden yeniden yayınlar.

## Mimari

```
Kullanıcı ── sohbet ──▶ /api/chat ──▶ service.chat()
                                        │
                                        ▼
                              Ajan (Claude veya Demo)
                     araç çağrıları: add / update / remove / propose
                                        │
                                        ▼
                         spec.ts: her işlemi doğrular ve uygular
                                        │
                     ┌──────────────────┼───────────────────┐
                     ▼                  ▼                   ▼
              sayfa (JSON spec)   bekleyen öneriler   sürümler + karar günlüğü
                                        │
                                        ▼
                    React bileşen kütüphanesi sayfayı çizer
```

**Temel tasarım kararı: AI kod yazmaz, sayfanın JSON tarifini değiştirir.** Sayfa, bildirimsel bir JSON şablondan (`spec`) oluşur. Model yalnızca `add_component`, `update_component`, `remove_component` ve `propose` araçlarını çağırabilir. Her çağrı `lib/spec.ts` içinde doğrulanır:

- Bilinmeyen bileşen türleri reddedilir.
- Eksik ya da yanlış biçimli alanlar normalize edilir.
- Var olmayan bir tabloya bağlanan grafik veya form engellenir.

Hata olursa model hata mesajını görür ve düzeltir. Bileşenler React ile düz metin olarak çizildiği için model sayfaya HTML ya da script enjekte edemez. Bu yaklaşım Google'ın açık [A2UI](https://github.com/google/A2UI) standardıyla ve aşağıdaki literatürle aynı yönde.

| Dosya | Görevi |
| --- | --- |
| `lib/spec.ts` | Bileşen şeması, doğrulama, işlemlerin uygulanması, grafik ve özet hesapları |
| `lib/agent/claude.ts` | Claude tool-use döngüsü (en fazla 6 adım, doğrulama hataları modele geri döner) |
| `lib/agent/demo.ts` | Anahtarsız, kural tabanlı ajan (harcama, randevu, stok, yapılacaklar ve komutlar) |
| `lib/agent/suggest.ts` | Sayfadaki eksiklerden sonraki adımı türeten öneri motoru (iki modda da çalışır) |
| `lib/agent/profile.ts` | Kabul ve ret sayaçlarından tercih çıkarımı |
| `lib/service.ts` | Sohbet, öneri kabul/ret, düzenleme, geri alma, sürümler |
| `lib/store.ts` | Depo arayüzü. Üç uygulaması var: `store-supabase.ts` (canlı, Postgres RPC), `store-file.ts` (yerel geliştirme, `data/`), `store-local.ts` (Pages demosu, tarayıcı). Seçim `server-store.ts` içinde. |
| `lib/local-api.ts`, `lib/api.ts` | Pages demosunda `/api` çağrılarını tarayıcı içinde karşılayan katman |
| `lib/parts.ts`, `components/Atelier.tsx` | Raftaki boya tüpleri, palet ve stok kutusu |
| `components/Tour.tsx` | "Nasıl çalışır?" simülasyonu (gerçek demo ajanıyla üretilen geçici kareler) |
| `lib/auth.ts` | bcrypt ile şifre, imzalı JWT çerezi ile oturum |
| `components/` | Sayfa, bileşenler, taslak öneriler, sohbet ve geçmiş paneli |

## Literatürle bağlantı

| Çalışma | Projedeki karşılığı |
| --- | --- |
| [Generative UI: Definition and Design Space](https://arxiv.org/pdf/2612.10732) (2026): mevcut sistemlerin çoğunun oluşturulduktan sonra pek değişmeyen arayüzler ürettiğini gösteriyor | Blank State'in sayfası kalıcı ve zamanla büyüyor |
| [Elicitive User Interfaces](https://arxiv.org/pdf/2609.23642) (KAIST, UCSD, 2026): tercihlerin çoğu arayüzün içindeki öneri işaretleriyle ortaya çıkıyor | Sayfanın içindeki taslak öneriler ve belirsiz istekte seçenek sunma |
| Aynı çalışma: kullanıcılar öneri sıklığını tek ayarla yönetmeyi tercih ediyor | "Öneriler: Kapalı / Az / Çok" ayarı |
| [Generative and Malleable UIs](https://arxiv.org/html/2503.04084v1) (CHI 2025): kod yerine veri modeli üretmek | JSON spec + bileşen kütüphanesi |
| [Conversational Customization](https://arxiv.org/abs/2605.11149) (UIST 2026): geri alma, görünürlük ve güvenli deneme ihtiyacı | Sürüm geçmişi, karar günlüğü, geri al |

## Yol haritası

- [x] Depoyu Supabase'e taşımak (kod hazır) ve Vercel'e yayınlamak
- [ ] Sektöre özel başlangıç şablonları (kafe, klinik, öğrenci kulübü)
- [ ] Spec biçimini A2UI ile uyumlu hale getirmek
- [ ] Sayfayı salt okunur bir bağlantıyla paylaşmak
- [ ] 3–5 gerçek işletmeyle saha denemesi ve kullanım ölçümü
