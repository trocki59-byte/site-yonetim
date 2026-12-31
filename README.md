# SiteDefter — Apartman & Site Yönetim Sistemi (Web + Firebase)

**SiteDefter**, 634 sayılı **Kat Mülkiyeti Kanunu (KMK)** pratiklerine uygun; aidat & tahakkuk, arsa payı/m² dağıtım, tahsilat & resmi makbuz, kasa/banka/fon yönetimi, gider & tedarikçi takibi, ısı/su sayaç paylaşımı (%30 ortak + %70 tüketim), arıza/bakım takibi, sakin/personel/araç-plaka sorgulama, duyuru & karar defteri, anket, ortak alan rezervasyonu, yıllık işletme bütçesi ve **Firebase Bulut Veritabanı (Firestore + Auth + Storage)** senkronizasyonunu bir arada sunan modern Türkçe web uygulamasıdır.

> **Canlı Demo (GitHub Pages):** `https://trocki59-byte.github.io/site-yonetim/`

## Öne Çıkan Modüller (15 Ekran)

1. **Genel Bakış (Dashboard):** Kasa/banka likiditesi, aylık tahsilat oranı, toplam alacak & vadesi geçenler, 6 aylık tahakkuk/tahsilat/gider grafiği, gider dağılım donut grafiği, blok başarı barları, en yüksek borçlu daireler, açık arızalar ve yaklaşan bakım uyarıları.
2. **Bloklar & Daireler:** Kat/blok kart görünümü ve tablo görünümü, malik/kiracı/boş durumu renk kodları, taşınma/devir geçmişi, yürüyen bakiyeli **Daire Cari Ekstresi**, WhatsApp borç bildirimi ve A4 ekstre yazdırma.
3. **Aidat & Tahakkuk Yönetimi:** Toplu aidat sihirbazı (**Standart Aidat / Eşit / Arsa Payı / Brüt m²** dağıtım), dükkan/yakıt muafiyetleri, mükerrer atlama ve **KMK Md. 20 gecikme tazminatı (%5/ay)** hesaplayıcı.
4. **Tahsilat & Resmi Makbuz:** En eski borçtan otomatik FIFO mahsup, kısmi/seçili ödeme, Nakit/EFT/Kart/Otomatik Ödeme, yazı ile tutar ("Yalnız ...") ve yazdırılabilir resmi **Tahsilat Makbuzu** + WhatsApp özeti + ters kayıt/iptal.
5. **Giderler, Faturalar & Tedarikçiler:** İşletme / Demirbaş fon ayrımı, fatura görseli/PDF yükleme (Firebase Storage uyumlu), tedarikçi/usta rehberi, IBAN ve sözleşme bitiş takibi.
6. **Kasa, Banka, Fonlar & İşletme Defteri:** Çoklu hesap, hesaplar arası virman/transfer, kronolojik hareket defteri, IBAN kopyalama ve yazdırılabilir A4 mizan.
7. **Sayaç Okuma & Paylaşım:** Kalorimetre / sıcak su / soğuk su / elektrik okuma, **%30 ortak alan (m²) + %70 tüketim** paylaşımı ve tek tıkla tahakkuk tablosuna aktarım.
8. **Arıza, Talep & Periyodik Bakım:** Kanban + tablo arıza takibi, fotoğraf ekleme, firma atama, maliyet kaydı ve asansör/hidrofor/yangın tüpü/ilaçlama periyodik bakım takvimi.
9. **Sakin Rehberi, Personel & Araç Plakaları:** İletişim rehberi, personel maaş/izin + tek tıkla maaş bordro gideri ve hızlı **Plaka Sorgulama**.
10. **Duyurular, Karar Defteri & Anketler:** Sabitlenebilir/acil duyurular, WhatsApp kopyalama, **A4 İlan Panosu**, Genel Kurul karar defteri ve site oylamaları.
11. **Ortak Alan Rezervasyonları:** Kamelya, toplantı salonu, misafir otopark ve spor salonu için çakışma kontrollü rezervasyon takvimi.
12. **İşletme Projesi (Yıllık Bütçe):** KMK Md. 37 planlanan vs gerçekleşen harcama karşılaştırması ve otomatik aylık aidat önerisi.
13. **Raporlar & İhtarname Merkezi:** **12 Ay × Tüm Daireler Aidat Takip Çizelgesi**, **Borç Yaşlandırma** (0–30 / 31–60 / 61–90 / 90+ gün), A4 **Ödeme Hatırlatma / İhtarname**, yıllık gelir–gider özeti ve UTF-8 BOM Excel CSV çıktıları.
14. **Sakin Portalı Önizleme:** Herhangi bir daireyi sakin gözünden önizleme, IBAN kopyalama ve hızlı talep gönderimi.
15. **Ayarlar, Yedekleme & Firebase Bulut:** Site bilgileri, açık/koyu tema, tam JSON yedekleme/geri yükleme, işlem günlüğü (Audit Log) ve kod düzenlemeden **Firebase Bulut Bağlantısı**.

## Firebase Bulut Veritabanı

Uygulama varsayılan olarak tarayıcınızın **IndexedDB** veritabanında çevrimdışı çalışır. Kendi Firebase projenizi bağlamak için:

- Kurulum rehberi: [`FIREBASE_KURULUM.md`](./FIREBASE_KURULUM.md)
- Firestore kuralları: [`firestore.rules`](./firestore.rules)
- Storage kuralları: [`storage.rules`](./storage.rules)
- Örnek yapılandırma: [`firebase-config.example.json`](./firebase-config.example.json)

Tek kullanıcı altında birden fazla site yönetmek için `siteCode` alanını kullanabilirsiniz (`sites/{uid}/workspaces/{siteCode}/...`).

## Klavye Kısayolları

| Kısayol | İşlev |
| --- | --- |
| `Ctrl + K` | Hızlı arama (daire, sakin, plaka, makbuz, arıza, gider) |
| `F2` | Hızlı Tahsilat & Makbuz |
| `F4` | Toplu Aidat Tahakkuk Sihirbazı |
| `F6` | Yeni Gider / Fatura Ekle |
| `Esc` | Açık pencere / çekmeceyi kapat |

## Yerel Çalıştırma

Sıfır derleme (zero-build) HTML5 / CSS3 / ES Modules PWA yapısı sayesinde hiçbir paket kurulumu gerekmez. Windows'ta [`BASLAT.bat`](./BASLAT.bat) dosyasına çift tıklayın veya:

```bash
python -m http.server 8080
```

Ardından tarayıcıda `http://localhost:8080` adresini açın.
