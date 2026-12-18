# İş modeli ve kullanım senaryoları

> **İki cümlede:** Blank State, küçük işletmelerin ve öğrenci topluluklarının Excel'e ya da pahalı bir yazılıma geçmeden, ne istediklerini Türkçe söyleyerek kendi çalışma sayfalarını kurmasını sağlar. Bireysel kullanım ücretsizdir; işletmeler kullanıcı başına değil **işletme başına sabit aylık ücret** öder, isteyen işletme bir defalık **kurulum ziyareti** (insan FDE) satın alır.

Bu belge bir **proje fikri ve ön çalışmadır**. Ürün çalışıyor ve canlıda ([blankstate-eta.vercel.app](https://blankstate-eta.vercel.app)); fiyatlar ve pazar hedefleri ise henüz bir müşteriyle sınanmadı. Her rakamın yanında kaynağı ya da **varsayım** etiketi var. Varsayımların nasıl sınanacağı [en altta](#varsayım-kaydı).

---

## Bir bakışta

| | |
|---|---|
| **Ödeyen müşteri** | 1–9 çalışanlı hizmet işletmeleri: kafe, klinik ve muayenehane, kurs, kuaför, küçük dükkân |
| **Ücretsiz kullanıcı** | Öğrenciler ve öğrenci kulüpleri. Hem ürünün ilk kullanıcıları hem de işletmelere ulaşan kanal |
| **Problem** | Küçük işletme satışını, stokunu, randevusunu ya defterde ya da boş bir Excel ızgarasında tutuyor. Hazır yazılımlar ya kullanıcı başına pahalı ya da işletmenin diline uymuyor |
| **Çözüm** | Boş tuval + niyet: "Bugünkü satışları takip etmek istiyorum" deyince tablo, ciro kutusu ve grafik önizlenir; **Evet** deyince sabitlenir. Sektör şablonu (kafe, klinik, kulüp) ile ilk dakikada dolu bir sayfa |
| **Fark** | Kod ya da formül yok; model yalnızca katalogdan seçer, her değişiklik onayla girer (yanlış bir şey kendiliğinden kaydolmaz); Türkçe; işletme başına fiyat; tuval açık [A2UI](https://a2ui.org) standardında dışa aktarılır (müşteri kilitlenmez) |
| **Gelir (varsayım)** | Ana: İşletme planı, **işletme başına aylık 249 TL**. Yan: **Kurulum ziyareti**, bir defalık 1.500 TL. İkiden fazla gelir kalemi yok |
| **Maliyet** | Sorgu başına LLM maliyeti ücretsiz katmanda 0 $, ücretli katmanda ≈0,003–0,005 $ ([README](../README.md#sorgu-başına-yaklaşık-maliyet)); barındırma şu an ücretsiz katmanlarda |
| **İlk pazar** | Bir üniversite kampüsü ve çevresi: öğrenci kulüpleri (ücretsiz) → kampüs çevresindeki kafe, kırtasiye, klinik (ücretli) |

---

## Neden?

| | |
|---|---|
| **Çok sayıda küçük işletme** | TÜİK'e göre 2025'te Türkiye'de 4.016.059 aktif girişim vardı; istihdamın %36,4'ünü 1–9 çalışanlı işletmeler sağladı ([DHA, TÜİK Yıllık Sanayi ve Hizmet İstatistikleri 2025](https://www.dha.com.tr/gundem/tuik-2025te-aktif-girisim-sayisi-4-milyon-16-bin-59-oldu-2934099)). |
| **Dijital araç kullanımı düşük** | 10 ve üzeri çalışanı olan girişimlerde bile yapay zekâ kullanımı 2026'da %14; 10–49 çalışanlılarda %12,8 ([24 Saat, TÜİK Yapay Zeka İstatistikleri 2026](https://www.24saatgazetesi.com/tuik-verileri-ortaya-koydu-yapay-zekayi-en-cok-gencler-kullaniyor)). 1–9 çalışanlı işletmeler bu ankete girmiyor; onlarda oranın daha düşük olduğunu **varsayıyoruz**. |
| **İnsanlar yapay zekâyla konuşmaya alıştı** | Üretken yapay zekâ kullanan bireylerin oranı bir yılda %19,2'den %37,6'ya çıktı; 16–24 yaşta %64,9 ([Webtekno, TÜİK 2026](https://webtekno.com/turkiye-yapay-zeka-kullanimi-tuik-rapor-h226309.html)). "Ne istediğini söyle" arayüzü artık yabancı değil. |
| **Hazır araçlar kullanıcı başına pahalı** | Airtable'ın Team planı kullanıcı başına aylık 20 $ (yıllık ödemede) ([Jet Admin, Temmuz 2026](https://www.jetadmin.io/blog/airtable-pricing-in-2026-plans-real-costs-and-when-to-upgrade/amp/)). Üç kişilik bir kafe için ayda 60 $ eder ve arayüz Türkçe değildir. |

---

## Kullanım senaryoları

Kim, hangi anda, ne görüyor? Her senaryonun yanında durumu yazıyor:

- **Uygulamada çalışıyor:** Canlı sitede bugün denenebilir.
- **Pilotta ölçülecek:** Ürün hazır, etkisi henüz ölçülmedi.
- **Plan, varsayım:** Henüz yapılmadı.

| # | Kullanıcı | An | Ne yapıyor | Ne görüyor | Durum |
|---|---|---|---|---|---|
| 1 | Kafe sahibi | Sabah açılışta | "Kafe şablonuyla başla" | Kasa, satış tablosu, günün cirosu (limitle), ürünlere göre grafik, stok, açılış listesi; önizleme ve **Saklayayım mı?** | Uygulamada çalışıyor |
| 2 | Kafe sahibi | Gün içinde, kasada | Kasa kutusunda ürüne dokunur, **Satışı kaydet** der; akşam POS programının CSV'sini yükler; "Limiti 15000 yap" | Satış tabloya satır olarak düşer; ciro kutusu hedefe göre doluyor, grafik kendiliğinden güncelleniyor | Uygulamada çalışıyor |
| 3 | Klinik sekreteri | Telefonda randevu alırken | "Yeni randevu" formunu doldurur | Randevu tablosu ve sayaç; gün sonu listesi | Uygulamada çalışıyor |
| 4 | Klinikteki hekim | Gün içinde, kendi telefonunda | Sekreterin paylaştığı bağlantıyı açar | Aynı tuval, **salt okunur**; sohbet ve geçmiş görünmez | Uygulamada çalışıyor |
| 5 | Öğrenci kulübü başkanı | Etkinlikten iki hafta önce | "Öğrenci kulübü şablonu", sonra bağlantıyı WhatsApp grubuna atar | Etkinlik geri sayımı, üye listesi, kayıt formu, hazırlık listesi | Uygulamada çalışıyor |
| 6 | Öğrenci (bireysel) | Final haftası | "Final sınavıma geri sayım koy", "Bugünkü yapılacaklarım: …" | Geri sayım, yapılacaklar, hava durumu | Uygulamada çalışıyor |
| 7 | İşletme sahibi + kurulum ekibi | Satın almadan sonraki ilk hafta | Bir kişi işletmeye gider, sahibiyle konuşarak tuvali kendi verileriyle kurar | Kendi ürünleri, fiyatları ve randevu düzeniyle hazır bir tuval | Plan, varsayım |
| 8 | Kulüpten işletmeye geçiş | Kulüp etkinliğinde | Kulüp, sponsor kafeyle paylaşılan tuvali gösterir; kafe kendi tuvalini ister | İlk ücretli müşteri | Pilotta ölçülecek |

### Senaryo 1–2: Kafe sahibi, bir gün

| | Blank State olmadan | Blank State ile |
|---|---|---|
| **Açılış** | Satışlar akşam deftere, belki haftada bir Excel'e geçer | Şablonla 6 kutulu bir panel; **Evet** deyince sabitlenir |
| **Gün içi** | Ciro gün sonunda hesaplanır | Kasa kutusunda ürüne dokunarak satış kaydedilir; ciro kutusu ve grafik anında güncellenir, limit aşılınca uyarır. POS programı varsa akşam CSV'si tek seferde aktarılır |
| **Değişiklik** | Yeni sütun için Excel bilen birini bekler | "Satış tablosuna ödeme türü sütunu ekle" der; önizlemeyi görüp onaylar |
| **Paylaşım** | Ortağına fotoğraf atar | Salt okunur bağlantıyı gönderir |

**Dürüst not:** Canlı bir POS ya da yazar kasa bağlantısı yok. Ya kasa kutusundan satış girilir ya da POS programının CSV dosyası yüklenir; ikisi de ek bir adım. İşletmenin bu adımı kabul edip etmediği ve ödeme isteğini ne kadar etkilediği **varsayım** (V2).

---

## Değer önerisi

| Profil | İş (yapılacak) | Acı | Acı giderici |
|---|---|---|---|
| **İşletme sahibi** (ödeyen) | Satışı, stoku, randevuyu takip etmek | Boş Excel ızgarası korkutuyor; hazır yazılım pahalı ve kendi işine uymuyor | Şablon + Türkçe niyet; kod ve formül yok; işletme başına fiyat |
| | Ortağına, hekime, ekibine durumu göstermek | Fotoğraf ve mesajla dağınık paylaşım | Salt okunur bağlantı, istediği an kapatılır |
| | Yapay zekâya güvenmek | "Yanlış bir şey yaparsa?" | Hiçbir değişiklik onaysız kaydolmaz; Geri al ve sürüm geçmişi var |
| **Öğrenci / kulüp** (kullanan) | Sınav, etkinlik, üye listesi | Birkaç uygulama arasında dağınıklık | Tek tuval; ücretsiz |
| **Kurulum ekibi** (FDE) | İşletmenin gerçek iş akışını yazılıma çevirmek | Her işletmeye sıfırdan yazılım yazmak ekonomik değil | Katalog ve şablon üzerine kurulum: bir ziyarette biter (**varsayım**, V3) |

---

## Gelir modeli (tahmin)

Bir ana gelir, bir yan gelir; ikiyi geçmiyoruz.

| Kalem | Tahmini fiyat | Gerekçe ve neyi ölçeceğiz |
|---|---|---|
| **Ana: İşletme planı** (aylık abonelik) | İşletme başına 249 TL/ay (**varsayım**) | Kullanıcı sayısından bağımsız. Sınırsız yapay zekâ isteği, salt okunur paylaşım, ekip üyeleri, sektör şablonları. Pilotta fiyat görüşmesi ve ödeme niyetiyle sınanacak (V2) |
| **Yan: Kurulum ziyareti** (insan FDE, bir defalık) | 1.500 TL (**varsayım**) | Bir kişi işletmeye gider, sahibiyle 1–2 saatte tuvali kendi verileriyle kurar. Yazılımın tek başına yetmediği yer burası; ilk müşterilerde ürünü öğrenmemizi de sağlar (V3) |
| **Ücretsiz: Kişisel tuval** | 0 TL | Öğrenciler ve kulüpler. Ücretsiz katmandaki yapay zekâ kotası bitince kural motoru devam eder; maliyet sıfıra yakın |

**Kaldırdıklarımız:**
- **Kullanıcı başına ücret:** Küçük işletmede kimin "kullanıcı" olduğu belirsiz; rakiplerin en çok şikâyet edilen yanı.
- **Reklam ve veri satışı:** İşletmenin satış ve randevu verisi bu iş modelinde ürün değil.
- **Tuvalde alan kiralama** (Million Dollar Homepage fikri, paylaşılan tuvallerde sponsor kutusu): Güveni ve kullanıcı deneyimini bozar. Kulüp tuvallerinde kulübün kendi sponsoru için ileride yeniden düşünülebilir.

### Birim ekonomisi (kaba, varsayım)

| | Tahmin | Dayanak |
|---|---|---|
| Bir işletmenin aylık yapay zekâ isteği | ~150 | **Varsayım**: iş günü başına 5–7 istek |
| Aylık LLM maliyeti (ücretli katman) | ≈0,45–0,75 $ | 150 × 0,003–0,005 $ ([README](../README.md#sorgu-başına-yaklaşık-maliyet)) |
| Ücretsiz katmanda | 0 $ | Gemini Flash ücretsiz katmanı; kota dolunca kural motoru |
| Barındırma | Bugün 0 $ | Vercel Hobby + Supabase Free. Ücretli müşteriyle birlikte iki servisin de ücretli planına geçilecek (aylık sabit ücret) |

Kurulum ziyaretinin asıl maliyeti insan zamanı. Ürünün yazılım tarafı neredeyse sıfır marjinal maliyetle çalışıyor; yük kurulumda.

---

## Pazar

| | | |
|---|---|---|
| **Toplam pazar** | Türkiye'deki 4.016.059 aktif girişim ([TÜİK 2025](https://www.dha.com.tr/gundem/tuik-2025te-aktif-girisim-sayisi-4-milyon-16-bin-59-oldu-2934099)) | Ödeyen birim işletme |
| **İlk satılabilir pazar** | Hizmet sektöründeki 1–9 çalışanlı işletmeler: kafe-restoran, sağlık, kurs, kişisel hizmetler | Sayısı TÜİK sektör kırılımından çıkarılacak; şu an **varsayım** |
| **İlk hedef (12 ay)** | Bir kampüs çevresi: 20 ücretsiz kulüp, 10 ödeyen işletme | **Varsayım**: 10 × 249 TL × 12 ≈ 30 bin TL/yıl abonelik + 10 × 1.500 TL kurulum. Bu tutar geçimi karşılamaz; amaç ürün-pazar uyumunu kanıtlamak |

---

## Rakipler

| Kim | Ne yapıyor | Blank State'in farkı |
|---|---|---|
| Excel / Google Sheets | Ücretsiz, herkes biliyor | Boş ızgara yerine niyet ve şablon; grafik ve özet kendiliğinden bağlanır |
| Airtable | Veritabanı + arayüz; Team planı kullanıcı başına aylık 20 $ ([Jet Admin](https://www.jetadmin.io/blog/airtable-pricing-in-2026-plans-real-costs-and-when-to-upgrade/amp/)) | İşletme başına fiyat; Türkçe; kurulum gerektirmeyen sohbet |
| Softr, Glide | Tablodan uygulama kuran araçlar; Softr sabit aylık planlarla ([Capterra](https://www.capterra.com/p/232331/Softr/pricing/)), Glide kullanıcı başına ek ücretle ([Zite](https://www.zite.com/blog/glide-pricing)) | Önce veri modeli kurmak gerekmiyor; niyetten kutu |
| Claude, ChatGPT gibi asistanların widget'ları | Kişisel, telefonda, niyetten küçük araç | İşletme odaklı, paylaşılabilir, kalıcı bir sayfa; tablolar birbirine bağlı |

Kesin üstünlük iddiamız yok; fark iş akışında: **niyet → önizleme → onay → paylaşım**.

---

## Pazara giriş

1. **Ücretsiz kulüpler (ay 1–3):** Kampüsteki öğrenci kulüplerine kulüp şablonu. Kulüp tuvali paylaşım bağlantısıyla yayılır.
2. **Kulüp sponsorları (ay 3–6):** Kulüplerin etkinlikte çalıştığı kafe ve dükkânlara ücretsiz deneme; kurulum ziyaretini ilk 10 işletmeye ücretsiz yaparız ve ne kadar sürdüğünü ölçeriz.
3. **İlk ödeme (ay 6–12):** Deneme sonrası İşletme planı. Hibe programlarına (ör. TÜBİTAK BİGG) başvuru **plan**.

---

## Ölçtüklerimiz

Ürün, iş modelinin en önemli göstergelerinden ikisini zaten kaydediyor:

| Gösterge | Nerede | Neden önemli |
|---|---|---|
| **Evet oranı** (önizlemelerin kaçı saklandı) | Tercih profili: kabul ve ret sayaçları (`lib/agent/profile.ts`) | Yapay zekâ işletmenin istediğini doğru anlıyor mu |
| **Haftalık aktif tuval** | Tuvalin son güncelleme zamanı | Ürün alışkanlığa dönüşüyor mu |
| **Paylaşım bağlantısı açılan tuval oranı** | Tuval belgesindeki paylaşım alanı | Kanal ve yayılma |

---

## Varsayım kaydı

Doğru çıkması gerekenler. Eşikleri önceden koyuyoruz; pilot sonucuna göre değiştirmiyoruz.

| Kod | Varsayım | Durum | Bugünkü kanıt | Nasıl sınanacak | Geçme eşiği | Tutmazsa |
|---|---|---|---|---|---|---|
| **V1** | İşletme sahibi niyetini yazarak doğru kutuyu alır | Kısmen | Altın sette 10/10 niyet doğru kutuya dönüşüyor (kural motoru, [README](../README.md#testler-ve-sonuçlar)); gerçek kullanıcıyla ölçülmedi | Pilotta Evet oranı | Önizlemelerin ≥ %70'i Evet | Şablon ağırlıklı başlangıca döneriz; sohbet yalnız düzenleme için kalır |
| **V2** | İşletme, işletme başına 249 TL/ay öder | Kanıt yok | Rakipler kullanıcı başına ücret alıyor | 10 işletmeyle fiyat görüşmesi; denemeden sonra ödeme | 10 işletmeden en az 3'ü öder | Fiyatı düşürmeden önce kurulum ziyaretini ana gelire çeviririz |
| **V3** | Kurulum bir ziyarette (≤ 2 saat) biter | Kanıt yok | Şablonlar ilk dakikada 6 kutu kuruyor | İlk 10 ücretsiz kurulumda süre | Ortalama ≤ 2 saat | Ziyaret yerine görüntülü kurulum + daha çok sektör şablonu |
| **V4** | Kulüpler işletmelere ulaşan kanal olur | Kanıt yok | Yok | Kulüp kaynaklı deneme sayısı | 20 kulüpten ≥ 5 işletme denemesi | Doğrudan saha satışı; kulüpler yalnız kullanıcı kalır |
| **V5** | Kullanıcı ilk hafta sonra geri döner | Kanıt yok | Yok | Haftalık aktif tuval | Deneme işletmelerinin ≥ %50'si 4. haftada aktif | Hatırlatma ve günlük özet; yoksa ürün değil danışmanlık işi |

## Projeyi neden durdururduk?

- **V1 ve V5 birlikte tutmazsa:** İnsanlar istediklerini alamıyor ve geri gelmiyor demektir. Ürün değil, yalnız kurulum hizmeti kalır.
- **V2'de hiçbir işletme ödemezse:** Ürün öğrenci ve kulüplerde ücretsiz, açık kaynak bir araç olarak kalır; iş modeli yoktur.

---

## AI Forward Deployed Engineer ile bağlantısı

Bir insan FDE müşterinin yanına gider, gerçek iş akışını anlar, küçük bir çözüm kurar ve geri bildirimle büyütür. Blank State bu döngünün iki yarısını ayırıyor:

- **Ürün (yazılım):** Niyet → önizleme → onay döngüsü her kullanıcının yanında, sıfıra yakın maliyetle çalışır.
- **Kurulum ziyareti (insan):** Yazılımın tek başına yetmediği ilk günü bir kişi yapar. Gelir modelinin yan kalemi tam olarak budur.

İnsan FDE'nin ekonomik olarak hizmet veremediği küçük işletmelere bu döngüyü götürmek, projenin iş fikrinin özü.
