// Admin kullanıcı adı/şifresini değiştirir ve admin-config.js'i yeniden yazar.
// Kullanım:  node set-admin.mjs "Noel Baba" "yeni-güçlü-şifre"
// Not: Sitede yayınlanmış data.json eski şifreyle kilitlidir. Şifreyi değiştirdikten sonra
// admin panelinden (tarayıcıdaki taslakla) yeniden yayınla.
import { webcrypto as wc } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const [user, pass] = process.argv.slice(2);
if (!user || !pass) {
  console.error('Kullanım: node set-admin.mjs "Kullanıcı adı" "şifre"');
  process.exit(1);
}
if (pass.trim().length < 10) {
  console.error('Şifre en az 10 karakter olmalı (özeti herkese açık sitede duruyor).');
  process.exit(1);
}

const salt = wc.getRandomValues(new Uint8Array(16));
const base = await wc.subtle.importKey(
  'raw', new TextEncoder().encode(pass.trim().normalize('NFC')), 'PBKDF2', false, ['deriveBits']
);
const bits = await wc.subtle.deriveBits(
  { name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, 256
);
const cfg = {
  user: user.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr'),
  salt: Buffer.from(salt).toString('base64'),
  hash: Buffer.from(bits).toString('base64'),
};
writeFileSync(
  new URL('./admin-config.js', import.meta.url),
  `// set-admin.mjs ile üretildi. Şifrenin kendisi burada yok, yalnızca özeti var.\nconst HOHO_ADMIN = ${JSON.stringify(cfg, null, 2)};\n`
);
console.log(`admin-config.js güncellendi. Kullanıcı: "${cfg.user}"`);
