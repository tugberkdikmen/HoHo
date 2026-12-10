# 🎄 Yılbaşı Çekilişi

Sunucusuz, GitHub Pages'te çalışan gizli çekiliş sitesi.

- `index.html` + `home.css` + `home.js`: Katılımcı sayfası. Kişi adını ve şifresini not kağıdına yazar,
  kağıt buruşup çöpe atılır, ağaç çıkar, bir hediye kutusunu açınca kime hediye alacağını görür.
- `admin.html` + `admin.js`: Yönetim paneli. Katılımcılar, kısıtlar, çekiliş, elle düzenleme, şifreler.
- `admin-config.js`: Admin kullanıcı adı ve şifrenin **özeti** (şifrenin kendisi değil).
- `data.json`: Şifrelenmiş sonuçlar (admin panelinden indirilir, repoya yüklenir).

## Nasıl güvenli?

GitHub Pages'te sunucu yok, yani gerçek bir "login" de yok. Onun yerine her kişinin sonucu
**kendi şifresiyle şifrelenir** (AES-256-GCM, PBKDF2 ile 250.000 tur). `data.json` herkese açık
olsa da şifresi olmayan biri içini okuyamaz. Admin kopyası da ayrıca admin şifresiyle şifrelenir.

## Admin girişi

Ana sayfadaki not kağıdına ad olarak **Noel Baba** ve admin şifresini yaz → admin paneli açılır.
Şifre yerelde `admin-giris.txt` dosyasında (repoya gitmez). Değiştirmek için:

```bash
node set-admin.mjs "Noel Baba" "yeni-uzun-şifre"
```

Şifreyi yayından sonra değiştirirsen sitedeki data.json eski şifreyle kilitli kalır; panelde
tarayıcıdaki taslakla yeniden yayınla.

## Yerelde deneme

```bash
python3 -m http.server 8000
```
ve http://localhost:8000 adresini aç (dosyayı çift tıklayıp açınca data.json okunamaz).

## Kullanım

1. Admin olarak giriş yap, katılımcıları ve kısıtları gir, **Çekilişi yap**.
2. Gerekirse sonuçları elle değiştir.
3. **data.json oluştur ve indir**.
4. `data.json`'u repoya koy, commit + push et.
5. 4. adımdaki "Mesajı kopyala" ile herkese linkini ve şifresini özelden gönder.

Sonradan değişiklik: admin girişi → **Sitedeki data.json'u aç** → düzenle → yeniden indir → commit.
Kişi şifreleri değişmez, yani tekrar göndermene gerek yok.

## GitHub Pages

1. GitHub'da yeni bir repo aç, bu klasördeki dosyaları yükle.
2. Settings → Pages → *Deploy from a branch* → `main` / root.
3. Site `https://<kullanıcı>.github.io/<repo>/` adresinde yayınlanır.

`sifreler.txt` dosyasını **asla** repoya koyma (`.gitignore`'da zaten var).
