# Firebase Bulut Veritabanı Kurulum Rehberi (SiteDefter)

**SiteDefter** varsayılan olarak tarayıcınızın **IndexedDB** veritabanıyla çevrimdışı çalışır. Kendi **Firebase** projenizi bağladığınızda tüm blok, daire, aidat, tahsilat, kasa, gider, sayaç, arıza, duyuru ve karar kayıtlarınız cihazlar arasında **gerçek zamanlı** senkronize edilir.

## 1. Firebase Projesi Oluşturma
1. [Firebase Console](https://console.firebase.google.com/) adresine girin ve **Proje ekle** deyin.
2. Proje ayarları → **Web uygulaması (`</>`)** ekleyip verilen `firebaseConfig` kodunu kopyalayın.

## 2. Authentication (Giriş Yöntemleri)
1. **Build → Authentication → Sign-in method** menüsüne gidin.
2. Kullanmak istediğiniz yöntemleri açın:
   - **Google** (önerilen)
   - **E-posta / Şifre**
   - *(İsteğe bağlı hızlı deneme için)* **Anonim**
3. **Settings → Authorized domains** içine alan adlarınızı ekleyin:
   - GitHub Pages: `trocki59-byte.github.io`
   - Yerel test: `localhost`

## 3. Cloud Firestore Veritabanı & Kurallar
1. **Build → Firestore Database → Create database** adımıyla veritabanını oluşturun (Türkiye için `europe-west3` veya `eur3` önerilir).
2. **Rules** sekmesine bu depodaki [`firestore.rules`](./firestore.rules) dosyasının tamamını yapıştırıp **Publish** butonuna basın.
3. Varsayılan dışı adlandırılmış bir veritabanı (örn. `site-db`) kullanıyorsanız, uygulama içindeki `firestoreDatabaseId` alanına adını girin.

## 4. (İsteğe Bağlı) Firebase Storage
Fatura fişi ve arıza fotoğraflarını bulutta saklamak isterseniz **Build → Storage** servisini açıp [`storage.rules`](./storage.rules) kurallarını yükleyin ve uygulama içinden **"Ek görselleri Storage'a yükle"** kutusunu işaretleyin.

## 5. Uygulamaya Bağlama (Kod Düzenlemeden)
1. **SiteDefter → Ayarlar → Firebase Bulut Veritabanı** kartını açın.
2. Firebase Console'dan kopyaladığınız `firebaseConfig` JSON veya JS kodunu yapıştırın.
3. Aynı hesap altında birden fazla site yönetmek isterseniz **Site Kodu** alanına örn. `gunesli-bahce` veya `palmiye-sitesi` yazın (tek site için `default` bırakın).
4. **Kaydet & Bağlan** butonuna tıklayın ve **Google / E-posta / Anonim** ile giriş yapın.
5. Mevcut yerel verileri buluta göndermek için **Yerel Verileri Firebase'e Yükle**, buluttan almak için **Firebase'den Verileri Çek** butonunu kullanın.
6. **Gerçek Zamanlı Senkronizasyon** açıkken tüm değişiklikler anında diğer bilgisayar ve telefonlarda görünür.

> **Güvenlik Notu:** GitHub deponuza servis hesabı anahtarı (`serviceAccountKey.json`) **asla** yüklemeyin. Tarayıcı `firebaseConfig` değerleri genel istemci bilgisidir; güvenliği Firebase Authentication ve [`firestore.rules`](./firestore.rules) sağlar.
