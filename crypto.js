// Ortak şifreleme yardımcıları (tarayıcının kendi WebCrypto API'si, harici kütüphane yok).
// Her kişinin sonucu kendi şifresiyle AES-GCM ile şifrelenir; anahtar PBKDF2 ile türetilir.
const HOHO = (() => {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const ITERATIONS = 250000;

  const b64 = (buf) => {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function deriveKey(password, salt) {
    const base = await crypto.subtle.importKey(
      'raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptJSON(obj, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    const ct = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))
    );
    return { salt: b64(salt), iv: b64(iv), ct: b64(ct) };
  }

  // Şifre yanlışsa hata fırlatır (AES-GCM doğrulaması başarısız olur).
  async function decryptJSON(box, password) {
    const key = await deriveKey(password, unb64(box.salt));
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct)
    );
    return JSON.parse(dec.decode(pt));
  }

  // Karıştırılması zor karakterler (0/o, 1/l/i) çıkarıldı.
  const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
  function randomPassword(length = 10) {
    const out = [];
    const buf = new Uint32Array(length);
    crypto.getRandomValues(buf);
    for (let i = 0; i < length; i++) out.push(ALPHABET[buf[i] % ALPHABET.length]);
    return out.join('');
  }

  // Kişi şifreleri her iki tarafta da aynı şekilde normalize edilir.
  // Kişi şifreleri her iki tarafta da aynı şekilde normalize edilir:
  // boşluklar atılır, küçük harfe çevrilir, Türkçe harfler sadeleşir (kızak = kizak = KIZAK).
  const TR_MAP = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
  const normalizePersonPassword = (pw) => pw.toLocaleLowerCase('tr').replace(/\s+/g, '')
    .replace(/[çğıöşüâîû]/g, (c) => TR_MAP[c]);

  // Yılbaşı temalı kelime + iki basamaklı sayı (ör. "geyik42").
  // İsim olarak da kullanılan kelimeler (Can, Yıldız, Melek...) bilerek listede yok.
  const WORDS = [
    'geyik', 'kızak', 'çorap', 'hediye', 'kurabiye', 'zencefil', 'kardanadam', 'kartopu',
    'mandalina', 'kestane', 'şömine', 'baca', 'fener', 'atkı', 'eldiven', 'bere', 'kakao',
    'tarçın', 'kozalak', 'çam', 'penguen', 'kutupayısı', 'buzpateni', 'rengeyiği', 'çıngırak',
    'mum', 'çikolata', 'kayak', 'buzul', 'süsleme', 'lapa', 'yılbaşı', 'kartanesi', 'boncuk',
  ];
  // used: zaten verilmiş şifreler; avoid: kelimeye benzememesi gereken kişi isimleri
  function friendlyPassword(used = new Set(), avoid = []) {
    const avoidN = avoid.map(normalizePersonPassword);
    const usedWords = new Set([...used].map((p) => normalizePersonPassword(p).replace(/\d+$/, '')));
    const ok = WORDS.filter((w) => {
      const n = normalizePersonPassword(w);
      return !avoidN.some((a) => a && (n.includes(a) || a.includes(n)));
    });
    const fresh = ok.filter((w) => !usedWords.has(normalizePersonPassword(w)));
    const pool = fresh.length ? fresh : ok.length ? ok : WORDS;
    const usedN = new Set([...used].map(normalizePersonPassword));
    for (let i = 0; i < 200; i++) {
      const r = crypto.getRandomValues(new Uint32Array(2));
      const pw = pool[r[0] % pool.length] + String(10 + (r[1] % 90));
      if (!usedN.has(normalizePersonPassword(pw))) return pw;
    }
    return pool[0] + String(Date.now() % 1000);
  }

  // Admin girişi: şifrenin kendisi değil, PBKDF2 özeti saklanır (admin-config.js).
  async function hashPassword(password, saltB64) {
    const base = await crypto.subtle.importKey(
      'raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: unb64(saltB64), iterations: ITERATIONS, hash: 'SHA-256' }, base, 256
    );
    return b64(bits);
  }
  async function verifyAdmin(password, cfg) {
    return (await hashPassword(password, cfg.salt)) === cfg.hash;
  }

  // Türkçe büyük/küçük harf (İ/ı) doğru eşleşsin diye.
  const normalizeName = (s) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');

  return { encryptJSON, decryptJSON, randomPassword, friendlyPassword, normalizePersonPassword, verifyAdmin, normalizeName };
})();
