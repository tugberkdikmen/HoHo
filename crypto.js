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
  const normalizePersonPassword = (pw) => pw.trim().toLowerCase();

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

  return { encryptJSON, decryptJSON, randomPassword, normalizePersonPassword, verifyAdmin, normalizeName };
})();
