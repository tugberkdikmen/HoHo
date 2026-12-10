const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ADMIN_KEY = 'hoho-admin';

let data = null;     // data.json
let current = null;  // { giver, receiver }
let busy = false;

class UserError extends Error {}

// ================= Başlangıç =================
async function init() {
  makeStars();
  startSnow();
  try {
    const r = await fetch('data.json', { cache: 'no-store' });
    if (r.ok) data = await r.json();
  } catch { /* henüz yayınlanmadı */ }

  if (data?.title) $('#subtitle').textContent = data.title;
  if (data) for (const p of data.participants) $('#names').append(new Option(p));

  const u = new URLSearchParams(location.search).get('u');
  if (u) $('#name').value = u;
}

function setNoteMsg(text) { $('#noteMsg').textContent = text; }

function shakeNote() {
  const n = $('#note');
  n.classList.remove('shake'); void n.offsetWidth; n.classList.add('shake');
}

// ================= Giriş =================
$('#note').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  busy = true;
  const send = $('#send');
  const rawName = $('#name').value;
  const pw = $('#pw').value;
  setNoteMsg('');
  send.disabled = true; send.textContent = 'Bakılıyor…';
  try {
    if (!rawName.trim() || !pw.trim()) throw new UserError('Adını ve şifreni yazmalısın.');

    // Admin girişi
    if (typeof HOHO_ADMIN !== 'undefined' && HOHO.normalizeName(rawName) === HOHO_ADMIN.user) {
      if (!(await HOHO.verifyAdmin(pw.trim(), HOHO_ADMIN))) throw new UserError('Şifre yanlış.');
      sessionStorage.setItem(ADMIN_KEY, pw.trim());
      location.href = 'admin.html';
      return;
    }

    if (!data) throw new UserError('Çekiliş henüz yayınlanmadı, biraz sonra tekrar dene.');
    const name = data.participants.find((p) => HOHO.normalizeName(p) === HOHO.normalizeName(rawName));
    if (!name) throw new UserError('Bu isim listede yok. Yazımı kontrol et.');

    let res;
    try { res = await HOHO.decryptJSON(data.entries[name], HOHO.normalizePersonPassword(pw)); }
    catch { throw new UserError('Şifre yanlış.'); }
    if (res.giver !== name) throw new UserError('Şifre yanlış.');

    current = { giver: name, receiver: res.receiver };
    $('#pw').value = '';
    document.activeElement?.blur();
    await play();
  } catch (err) {
    setNoteMsg(err instanceof UserError ? err.message : 'Bir şeyler ters gitti, tekrar dene.');
    shakeNote();
  } finally {
    busy = false;
    send.disabled = false; send.textContent = 'Gönder ✉️';
  }
});

// ================= Sahne =================
async function play() {
  $('#revealName').textContent = current.receiver;
  document.body.classList.add('away'); // kurabiye ev ve kızak yalnızca ana ekranda

  if (reducedMotion) {
    $('#note').style.visibility = 'hidden';
    showTree();
    return;
  }
  await sendLetter();
  await showTree();
}

const anim = (el, frames, opts) => el.animate(frames, { fill: 'forwards', ...opts }).finished;

// Kağıt üçe katlanır, zarfa girer, zarf mühürlenip kara süzülür, elf gelip alır ve götürür.
// Notun kopyasından üç panelli, 3B katlanabilen bir kağıt kurar.
function buildFold(note) {
  const w = note.offsetWidth, h = note.offsetHeight, third = h / 3;
  const r = note.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const box = document.createElement('div');
  box.className = 'fold';
  box.id = 'fold';
  Object.assign(box.style, { width: `${w}px`, height: `${h}px`, left: `${cx - w / 2}px`, top: `${cy - h / 2}px` });
  const nameVal = $('#name').value;
  const panels = [0, 1, 2].map((i) => {
    const p = document.createElement('div');
    p.className = `fold-panel p${i}`;
    Object.assign(p.style, { top: `${i * third}px`, height: `${third}px` });
    const front = document.createElement('div');
    front.className = 'face front';
    const clone = note.cloneNode(true);
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
    clone.classList.remove('shake', 'folding');
    clone.style.cssText = `position:absolute;left:0;top:${-i * third}px;width:${w}px;transform:none;box-shadow:none;visibility:visible;`;
    const inputs = clone.querySelectorAll('input');
    if (inputs[0]) inputs[0].value = nameVal;
    if (inputs[1]) inputs[1].value = '••••••••';
    const shade = document.createElement('div');
    shade.className = 'shade';
    front.append(clone, shade);
    const back = document.createElement('div');
    back.className = 'face back';
    p.append(front, back);
    box.append(p);
    return p;
  });
  document.body.append(box);
  return { box, panels, w, h, cx, cy };
}

// Kağıt üçe katlanır, zarfa girer, zarf mühürlenip kara süzülür, elf gelip alır ve götürür.
async function sendLetter() {
  const note = $('#note');
  const env = $('#env');
  const elf = $('#elf');

  // 1) Not, kopyasıyla değiştirilir ve gerçekten üçe katlanır
  const { box, panels, w, h, cx, cy } = buildFold(note);
  note.style.visibility = 'hidden';
  const [top, , bottom] = panels;
  const shadeOf = (p) => p.querySelector('.shade');

  // Zarf (kapağı açık) kağıdın altında belirir
  const W = Math.min(250, w * 0.74);
  const H = W / 1.56;
  const envLeft = cx - W / 2;
  const envTop = Math.min(cy + h / 6 + 26, innerHeight - H - 40);
  Object.assign(env.style, { width: `${W}px`, left: `${envLeft}px`, top: `${envTop}px` });
  env.classList.add('on');
  const envIn = env.animate([{ opacity: 0, transform: 'translateY(40px) scale(.9)' }, { opacity: 1, transform: 'none' }],
    { duration: 600, delay: 500, easing: 'cubic-bezier(.3, 1.3, .5, 1)', fill: 'both' });

  box.animate([{ transform: 'rotate(-2deg)' }, { transform: 'rotate(0deg)' }], { duration: 500, fill: 'forwards' });
  // alt üçte bir yukarı katlanır
  shadeOf(bottom).animate([{ opacity: 0 }, { opacity: .55, offset: .5 }, { opacity: .2 }], { duration: 700, fill: 'forwards' });
  await anim(bottom, [{ transform: 'rotateX(0deg)' }, { transform: 'translateZ(1px) rotateX(180deg)' }],
    { duration: 700, easing: 'cubic-bezier(.55, 0, .35, 1)' });
  await sleep(120);
  // üst üçte bir aşağı katlanır
  shadeOf(top).animate([{ opacity: 0 }, { opacity: .55, offset: .5 }, { opacity: .2 }], { duration: 700, fill: 'forwards' });
  await anim(top, [{ transform: 'rotateX(0deg)' }, { transform: 'translateZ(2px) rotateX(-180deg)' }],
    { duration: 700, easing: 'cubic-bezier(.55, 0, .35, 1)' });
  await envIn.finished;
  await sleep(150);

  // 2) Katlanmış mektup kalkar, küçülür ve zarfın ağzına gelir
  const ph = h / 3;
  const scale = (W * 0.84) / w;
  const tx = envLeft + W / 2 - cx;
  const ty = envTop - ph * scale * 0.2 - cy;
  box.getAnimations().forEach((a) => a.cancel());
  await anim(box, [
    { transform: 'translate(0, 0) rotate(0deg) scale(1)' },
    { transform: `translate(${tx * .5}px, ${ty * .5 - 40}px) rotate(5deg) scale(${(1 + scale) / 2})`, offset: .5 },
    { transform: `translate(${tx}px, ${ty}px) rotate(0deg) scale(${scale})` },
  ], { duration: 800, easing: 'cubic-bezier(.4, 0, .3, 1)' });

  // Zarfın içine (arka ile ön yüzün arasına) taşınır
  const committed = `translate(${tx}px, ${ty}px) scale(${scale})`;
  box.getAnimations().forEach((a) => a.cancel());
  Object.assign(box.style, {
    position: 'absolute', left: `${cx - w / 2 - envLeft}px`, top: `${cy - h / 2 - envTop}px`, zIndex: '1', transform: committed,
  });
  envIn.cancel();
  env.insertBefore(box, env.querySelector('.env-front'));

  // 3) Mektup zarfa yumuşakça kayar
  const slide = H * 0.1 + ph * scale * 0.7;
  await anim(box, [
    { transform: committed },
    { transform: `translate(${tx}px, ${ty + slide + 5}px) scale(${scale})`, offset: .8 },
    { transform: `translate(${tx}px, ${ty + slide}px) scale(${scale})` },
  ], { duration: 750, easing: 'cubic-bezier(.45, 0, .25, 1)' });
  await anim(env, [{ transform: 'translateY(0)' }, { transform: 'translateY(4px)' }, { transform: 'translateY(0)' }],
    { duration: 220, easing: 'ease-out' });

  // 4) Kapak kapanır, mühür basılır
  const flap = env.querySelector('.env-flap');
  flap.style.zIndex = '3';
  await anim(flap, [
    { transform: 'rotateX(180deg)', filter: 'brightness(.75)' },
    { transform: 'rotateX(90deg)', filter: 'brightness(.6)', offset: .5 },
    { transform: 'rotateX(0deg)', filter: 'brightness(1)' },
  ], { duration: 650, easing: 'cubic-bezier(.5, 0, .3, 1)' });
  box.remove();
  const seal = env.querySelector('.env-seal');
  await anim(seal, [
    { transform: 'translate(-50%, -50%) scale(2.2) rotate(-30deg)', opacity: 0 },
    { transform: 'translate(-50%, -50%) scale(.9) rotate(4deg)', opacity: 1, offset: .65 },
    { transform: 'translate(-50%, -50%) scale(1) rotate(0)', opacity: 1 },
  ], { duration: 420, easing: 'cubic-bezier(.5, 0, .3, 1)' });
  seal.querySelector('.ring')?.animate([{ transform: 'scale(1)', opacity: .8 }, { transform: 'scale(2.4)', opacity: 0 }],
    { duration: 600, easing: 'ease-out' });
  const sr = seal.getBoundingClientRect();
  sparkle(sr.left + sr.width / 2, sr.top + sr.height / 2);
  await sleep(550);

  // 4) Zarf yaprak gibi sallanarak karlı zemine süzülür
  const groundY = $('.ground').getBoundingClientRect().top + 8;
  const W2 = 96, H2 = W2 / 1.56;
  const landX = innerWidth / 2 - W2 / 2 + 24;
  const landY = groundY - H2;
  const sx = envLeft, sy = envTop;
  await anim(env, [
    { left: `${sx}px`, top: `${sy}px`, width: `${W}px`, transform: 'rotate(0)' },
    { left: `${sx + (landX - sx) * .3 + 40}px`, top: `${sy + (landY - sy) * .35}px`, width: `${W - (W - W2) * .45}px`, transform: 'rotate(-12deg)', offset: .35 },
    { left: `${sx + (landX - sx) * .7 - 30}px`, top: `${sy + (landY - sy) * .72}px`, width: `${W - (W - W2) * .8}px`, transform: 'rotate(10deg)', offset: .72 },
    { left: `${landX}px`, top: `${landY}px`, width: `${W2}px`, transform: 'rotate(0)' },
  ], { duration: 1500, easing: 'ease-in-out' });
  env.getAnimations().forEach((a) => a.cancel());
  Object.assign(env.style, { left: `${landX}px`, top: `${landY}px`, width: `${W2}px` });

  // 5) Elf soldan koşarak gelir
  const EW = 104, EH = EW * 114 / 80;
  elf.style.top = `${groundY - EH + 6}px`;
  elf.classList.add('on', 'walking');
  const stopX = landX - EW + 26;
  await anim(elf, [{ transform: `translateX(${-EW - 20}px)` }, { transform: `translateX(${stopX}px)` }],
    { duration: 2600, easing: 'cubic-bezier(.25, .1, .35, 1)' });
  elf.classList.remove('walking');
  await sleep(150);

  // 6) Zarfı alıp başının üstüne kaldırır
  elf.classList.add('carry');
  const er = env.getBoundingClientRect();
  const elr = elf.getBoundingClientRect();
  Object.assign(env.style, { position: 'absolute', left: `${er.left - elr.left}px`, top: `${er.top - elr.top}px` });
  elf.append(env);
  await anim(env, [
    { left: `${er.left - elr.left}px`, top: `${er.top - elr.top}px`, transform: 'rotate(0)' },
    { left: `${EW / 2 - W2 / 2}px`, top: `${30 - H2}px`, transform: 'rotate(-6deg)' },
  ], { duration: 420, easing: 'cubic-bezier(.3, 1.4, .5, 1)' });
  await anim(elf.querySelector('.elf-svg'), [
    { transform: 'translateY(0)' }, { transform: 'translateY(-16px)', offset: .45 }, { transform: 'translateY(0)' },
  ], { duration: 420, easing: 'ease-out' });
  await sleep(200);

  // 7) Ve koşarak gider
  elf.classList.add('walking');
  await anim(elf, [{ transform: `translateX(${stopX}px)` }, { transform: `translateX(${innerWidth + 40}px)` }],
    { duration: 2800, easing: 'cubic-bezier(.45, 0, .75, .7)' });
  elf.classList.remove('on', 'walking', 'carry');
}

function resetLetter() {
  const env = $('#env');
  const elf = $('#elf');
  document.body.append(env);
  env.removeAttribute('style');
  env.classList.remove('on');
  for (const el of [env, elf, ...env.querySelectorAll('*'), ...elf.querySelectorAll('*')]) {
    el.getAnimations().forEach((a) => a.cancel());
  }
  env.querySelector('.env-flap').style.zIndex = '';
  document.getElementById('fold')?.remove();
  elf.classList.remove('on', 'walking', 'carry');
}

async function showTree() {
  const scene = $('#treeScene');
  scene.setAttribute('aria-hidden', 'false');
  scene.classList.add('on', 'play');
  for (const g of $$('.gift')) g.disabled = true;
  await sleep(reducedMotion ? 50 : 2900);
  scene.classList.add('ready');
  for (const g of $$('.gift')) g.disabled = false;
}

for (const gift of $$('.gift')) gift.addEventListener('click', () => openGift(gift));

async function openGift(gift) {
  const gifts = $$('.gift');
  for (const g of gifts) { g.disabled = true; if (g !== gift) g.classList.add('dim'); }

  if (!reducedMotion) {
    await gift.animate([
      { transform: 'none' }, { transform: 'rotate(-8deg) scale(1.05)' }, { transform: 'rotate(8deg) scale(1.08)' },
      { transform: 'rotate(-6deg) scale(1.1)' }, { transform: 'rotate(5deg) scale(1.1)' }, { transform: 'scale(1.12)' },
    ], { duration: 650, easing: 'ease-in-out', fill: 'forwards' }).finished;

    gift.querySelector('.lid').animate([
      { transform: 'none', opacity: 1 },
      { transform: 'translate(-26px, -130px) rotate(-50deg)', opacity: 1, offset: .7 },
      { transform: 'translate(-40px, -110px) rotate(-70deg)', opacity: 0 },
    ], { duration: 900, easing: 'cubic-bezier(.2, .8, .3, 1)', fill: 'forwards' });
    gift.querySelector('.burst').animate([
      { transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(3)', opacity: 1, offset: .4 }, { transform: 'scale(6)', opacity: 0 },
    ], { duration: 1100, easing: 'ease-out', fill: 'forwards' });

    const r = gift.getBoundingClientRect();
    confettiBurst(r.left + r.width / 2, r.top + r.height * 0.2);
    await sleep(300);
  }
  showReveal(gift);
}

// Sonucu daha önce görmüş olanlara (bu cihazda) farklı, şakacı bir mesaj gösterilir.
const SEEN_KEY = 'hoho-seen';
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function getSeen() { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || []; } catch { return []; } }
function markSeen(name) {
  const seen = getSeen();
  if (!seen.includes(name)) { seen.push(name); localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); }
}
function setRevealText(giver) {
  const top = $('#revealTop');
  const again = getSeen().includes(giver);
  const [before, after] = again
    ? pick([['Evet ', ', hâlâ aynı kişiye alıyorsun:'], ['', ', tekrar baktın ama sonuç aynı:'], ['Hiçbir şey değişmedi ', ', yine:']])
    : ['Merhaba ', '! Hediyeni alacağın kişi:'];
  const b = document.createElement('strong');
  b.textContent = giver;
  top.replaceChildren(before, b, after);
  $('#revealNote').textContent = again
    ? pick(['Maalesef değiştiremezsin! 😄', 'Noel Baba kararını verdi, itiraz kabul edilmez 🎅', 'Kaç kere bakarsan bak, değişmeyecek 😅'])
    : 'Kimseye söyleme! 🤫';
}

function showReveal(fromEl) {
  const reveal = $('#reveal');
  setRevealText(current.giver);
  markSeen(current.giver);
  reveal.classList.add('on');
  const frame = reveal.querySelector('.card-frame');
  $('#close').focus({ preventScroll: true });
  if (reducedMotion || !fromEl) return;
  const fr = fromEl.getBoundingClientRect();
  const cr = frame.getBoundingClientRect();
  const dx = fr.left + fr.width / 2 - (cr.left + cr.width / 2);
  const dy = fr.top + fr.height * 0.2 - (cr.top + cr.height / 2);
  reveal.animate([{ background: 'rgba(4,12,28,0)' }, { background: 'rgba(4,12,28,.5)' }], { duration: 600, fill: 'forwards' });
  frame.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(.12) rotate(-12deg)`, opacity: 0 },
    { transform: `translate(${dx * .4}px, ${dy * .4 - 60}px) scale(.6) rotate(6deg)`, opacity: 1, offset: .55 },
    { transform: 'none', opacity: 1 },
  ], { duration: 800, easing: 'cubic-bezier(.25, .9, .35, 1.1)' });
}

function resetScene() {
  document.body.classList.remove('away');
  const reveal = $('#reveal');
  reveal.classList.remove('on');
  reveal.getAnimations({ subtree: true }).forEach((a) => a.cancel());

  const scene = $('#treeScene');
  scene.classList.remove('on', 'play', 'ready');
  scene.setAttribute('aria-hidden', 'true');
  for (const g of $$('.gift')) {
    g.classList.remove('dim');
    g.disabled = true;
    g.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  }

  const note = $('#note');
  note.getAnimations().forEach((a) => a.cancel());
  note.classList.remove('folding', 'shake');
  note.style.visibility = '';
  resetLetter();
}

$('#replay').addEventListener('click', async () => {
  if (!current) return;
  resetScene();
  await sleep(50);
  await play();
});

$('#close').addEventListener('click', () => {
  resetScene();
  current = null;
  $('#revealName').textContent = '';
  $('#pw').focus();
});

// ================= Renkli yıldızlar =================
function makeStars() {
  const box = $('#stars');
  const colors = ['#ffd54f', '#ffffff', '#ff6b6b', '#69f0ae', '#ffd54f', '#ffffff'];
  const n = Math.round(Math.min(70, Math.max(30, innerWidth * innerHeight / 7000)));
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    const size = 5 + Math.random() * 8;
    s.className = 'star-dot';
    s.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 78}%;`
      + `--s:${size.toFixed(1)}px;--c:${colors[(Math.random() * colors.length) | 0]};`
      + `--t:${(1.6 + Math.random() * 2.4).toFixed(2)}s;--d:${(-Math.random() * 4).toFixed(2)}s;`
      + `--r:${Math.round(Math.random() * 72)}deg`;
    box.append(s);
  }
}

// ================= Kar =================
function startSnow() {
  const c = $('#snow');
  const ctx = c.getContext('2d');
  let w, h, flakes;
  const resize = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    c.width = w * dpr; c.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(160, w * h / 9000));
    flakes = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.6,
      vy: 0.4 + Math.random() * 1.1, sway: Math.random() * Math.PI * 2, a: 0.4 + Math.random() * 0.6,
    }));
  };
  resize();
  addEventListener('resize', resize);
  const draw = () => {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      if (!reducedMotion) {
        f.y += f.vy; f.sway += 0.01; f.x += Math.sin(f.sway) * 0.4;
        if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
      }
      ctx.globalAlpha = f.a;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    }
    if (!reducedMotion) requestAnimationFrame(draw);
  };
  draw();
}

// Mühür basılınca küçük parıltı
function sparkle(x, y) {
  for (let i = 0; i < 10; i++) {
    const d = document.createElement('span');
    d.className = 'spark';
    const a = (i / 10) * Math.PI * 2;
    const dist = 26 + Math.random() * 18;
    d.style.left = `${x}px`; d.style.top = `${y}px`;
    document.body.append(d);
    d.animate([
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(a) * dist}px), calc(-50% + ${Math.sin(a) * dist}px)) scale(.2)`, opacity: 0 },
    ], { duration: 650, easing: 'cubic-bezier(.2, .8, .3, 1)' }).finished.then(() => d.remove());
  }
}

// ================= Konfeti =================
function confettiBurst(x, y) {
  const c = $('#confetti');
  const ctx = c.getContext('2d');
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const colors = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#e040fb', '#ffffff'];
  const parts = Array.from({ length: 160 }, () => {
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1;
    const sp = 6 + Math.random() * 9;
    return {
      x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
      w: 5 + Math.random() * 6, h: 3 + Math.random() * 4,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
      color: colors[(Math.random() * colors.length) | 0],
    };
  });
  const start = performance.now();
  const tick = (now) => {
    const t = now - start;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.28; p.vx *= 0.985; p.vy *= 0.985;
      p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t / 2800);
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 2)));
      ctx.restore();
    }
    if (t < 2800) requestAnimationFrame(tick); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(tick);
}

init();
