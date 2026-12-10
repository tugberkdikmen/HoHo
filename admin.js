const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DRAFT_KEY = 'hoho-admin-draft';
const ADMIN_PW = sessionStorage.getItem('hoho-admin') || '';

const emptyState = () => ({
  title: 'Yılbaşı Çekilişi',
  participants: [],
  exclusions: [], // { from, to, both }
  noMutual: false,
  assignments: {}, // veren -> alan
  passwords: {},   // isim -> şifre
});
let state = emptyState();
let showResults = false;

function setMsg(sel, text, kind = 'ok') {
  const el = $(sel);
  el.className = 'msg ' + kind;
  el.textContent = text;
}

// ---------- Taslak (bu tarayıcıda) ----------
function saveDraft() { localStorage.setItem(DRAFT_KEY, JSON.stringify(state)); }
function loadDraft() {
  try {
    const s = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (s && Array.isArray(s.participants)) state = { ...emptyState(), ...s };
  } catch { /* yoksay */ }
}

// ---------- Şifre üretimi ----------
// Kelime+sayı; başkasının şifresiyle ve kişi isimleriyle çakışmaz.
function newPassword(forName) {
  const used = new Set(Object.entries(state.passwords).filter(([n]) => n !== forName).map(([, p]) => p));
  return HOHO.friendlyPassword(used, state.participants);
}
function regenerateAllPasswords() {
  if (!state.participants.length) return;
  if (!confirm('Herkese yeni şifre verilecek. Eski şifreler, yeniden yayınladıktan sonra çalışmaz. Devam edilsin mi?')) return;
  state.passwords = {};
  for (const p of state.participants) state.passwords[p] = newPassword(p);
  saveDraft();
  renderPasswords();
}

// ---------- Katılımcılar ----------
function applyParticipants(list) {
  state.participants = list;
  const set = new Set(list);
  state.exclusions = state.exclusions.filter((e) => set.has(e.from) && set.has(e.to));
  for (const k of Object.keys(state.assignments)) {
    if (!set.has(k) || !set.has(state.assignments[k])) delete state.assignments[k];
  }
  for (const k of Object.keys(state.passwords)) if (!set.has(k)) delete state.passwords[k];
  for (const p of list) if (!state.passwords[p]) state.passwords[p] = newPassword(p);
  saveDraft();
  renderAll();
}

function addPerson() {
  const input = $('#personInput');
  const name = input.value.trim().replace(/\s+/g, ' ');
  if (!name) return;
  const key = HOHO.normalizeName(name);
  if (typeof HOHO_ADMIN !== 'undefined' && key === HOHO_ADMIN.user) {
    setMsg('#peopleMsg', 'Bu isim admin girişi için ayrılmış, başka bir isim yaz.', 'err'); return;
  }
  const existing = state.participants.find((p) => HOHO.normalizeName(p) === key);
  if (existing) { setMsg('#peopleMsg', `"${existing}" zaten listede.`, 'warn'); input.select(); return; }
  const hadDraw = Object.keys(state.assignments).length > 0;
  applyParticipants([...state.participants, name]);
  input.value = '';
  input.focus();
  setMsg('#peopleMsg', hadDraw ? `${name} eklendi. Çekilişi yeniden yapmayı unutma.` : `${name} eklendi.`, hadDraw ? 'warn' : 'ok');
}

function removePerson(name) {
  if (Object.keys(state.assignments).length
    && !confirm(`${name} silinirse çekilişi yeniden yapman gerekecek. Silinsin mi?`)) return;
  applyParticipants(state.participants.filter((p) => p !== name));
  setMsg('#peopleMsg', `${name} silindi.`, 'warn');
}

function renderPeople() {
  const ol = $('#peopleList');
  ol.innerHTML = '';
  if (!state.participants.length) {
    ol.innerHTML = '<li class="empty">Henüz kimse yok. Yukarıya bir isim yazıp Enter\'a bas.</li>';
    return;
  }
  state.participants.forEach((p, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="num">${i + 1}</span><span class="pname">${esc(p)}</span>`;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'icon'; b.title = 'Sil'; b.setAttribute('aria-label', `${p} kişisini sil`);
    b.textContent = '✕';
    b.onclick = () => removePerson(p);
    li.append(b);
    ol.append(li);
  });
  const c = document.createElement('li');
  c.className = 'count';
  c.textContent = `Toplam ${state.participants.length} kişi`;
  ol.append(c);
}

$('#personForm').addEventListener('submit', (e) => { e.preventDefault(); addPerson(); });

// ---------- Kısıtlar ----------
function isForbidden(giver, receiver) {
  if (giver === receiver) return true;
  return state.exclusions.some((e) =>
    (e.from === giver && e.to === receiver) || (e.both && e.from === receiver && e.to === giver));
}

function renderSelects() {
  for (const id of ['#exFrom', '#exTo']) {
    const sel = $(id);
    const prev = sel.value;
    sel.innerHTML = '';
    for (const p of state.participants) sel.append(new Option(p, p));
    if (state.participants.includes(prev)) sel.value = prev;
  }
}

function renderRules() {
  const ul = $('#rules');
  ul.innerHTML = '';
  if (!state.exclusions.length) { ul.innerHTML = '<li class="muted">Henüz kısıt yok.</li>'; return; }
  state.exclusions.forEach((e, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<span><strong>${esc(e.from)}</strong> ${e.both ? '⇄' : '→'} <strong>${esc(e.to)}</strong>
      <span class="muted">${e.both ? '(birbirlerine çıkmasın)' : `(${esc(e.from)} kişisine ${esc(e.to)} çıkmasın)`}</span></span>`;
    const b = document.createElement('button');
    b.className = 'danger small'; b.type = 'button'; b.textContent = 'Sil';
    b.onclick = () => { state.exclusions.splice(i, 1); saveDraft(); renderAll(); };
    li.append(b);
    ul.append(li);
  });
}

// Not: Kısıt "A'ya B çıkmasın" = A, B'ye hediye almasın (A → B olmasın).
$('#exAdd').onclick = () => {
  const from = $('#exFrom').value, to = $('#exTo').value, both = $('#exBoth').checked;
  if (!from || !to || from === to) return;
  const exists = state.exclusions.some((e) => e.from === from && e.to === to)
    || (both && state.exclusions.some((e) => e.from === to && e.to === from && e.both));
  if (!exists) state.exclusions.push({ from, to, both });
  saveDraft(); renderAll();
};
$('#noMutual').onchange = (e) => { state.noMutual = e.target.checked; saveDraft(); renderAssignments(); };

// ---------- Çekiliş ----------
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function isValidFull(res) {
  return state.participants.every((g) => {
    const r = res[g];
    if (!r || isForbidden(g, r)) return false;
    if (state.noMutual && res[r] === g) return false;
    return true;
  });
}

function draw() {
  const P = state.participants;
  if (P.length < 2) return null;
  // 1) Rastgele permütasyon dene (geçerli sonuçlar arasında eşit olasılık).
  for (let t = 0; t < 20000; t++) {
    const perm = shuffle([...P]);
    const res = {};
    P.forEach((g, i) => { res[g] = perm[i]; });
    if (isValidFull(res)) return res;
  }
  // 2) Çok kısıt varsa geri izlemeli arama.
  const opts = (g) => P.filter((r) => !isForbidden(g, r));
  const givers = shuffle([...P]).sort((a, b) => opts(a).length - opts(b).length);
  const used = new Set();
  const res = {};
  let steps = 0;
  const bt = (i) => {
    if (++steps > 500000) return false;
    if (i === givers.length) return true;
    const g = givers[i];
    for (const r of shuffle(opts(g))) {
      if (used.has(r) || (state.noMutual && res[r] === g)) continue;
      used.add(r); res[g] = r;
      if (bt(i + 1)) return true;
      used.delete(r); delete res[g];
    }
    return false;
  };
  return bt(0) ? res : null;
}

$('#draw').onclick = () => {
  if (state.participants.length < 2) { setMsg('#drawMsg', 'En az 2 kişi gerekli.', 'err'); return; }
  if (Object.keys(state.assignments).length && !confirm('Mevcut sonuçlar silinip yeniden çekilecek. Emin misin?')) return;
  const res = draw();
  if (!res) {
    setMsg('#drawMsg', 'Bu kısıtlarla geçerli bir çekiliş bulunamadı. Bazı kısıtları kaldır.', 'err');
    return;
  }
  state.assignments = res;
  saveDraft();
  renderAssignments();
};

$('#toggleShow').onclick = () => { showResults = !showResults; renderAssignments(); };

function validate() {
  const errors = [], warnings = [];
  const counts = {};
  for (const g of state.participants) {
    const r = state.assignments[g];
    if (!r) { errors.push(`${g} için kimse seçilmedi.`); continue; }
    if (r === g) errors.push(`${g} kendine çıkmış.`);
    counts[r] = (counts[r] || 0) + 1;
    if (r !== g && isForbidden(g, r)) warnings.push(`${g} → ${r} bir kısıtı ihlal ediyor.`);
    if (state.noMutual && state.assignments[r] === g && g < r) warnings.push(`${g} ve ${r} karşılıklı çıkmış.`);
  }
  for (const [r, n] of Object.entries(counts)) if (n > 1) errors.push(`${r} birden fazla kişiye çıkmış (${n}).`);
  for (const p of state.participants) if (!counts[p] && Object.keys(state.assignments).length) errors.push(`${p} kimseye çıkmamış.`);
  return { errors: [...new Set(errors)], warnings };
}

function renderAssignments() {
  const table = $('#assignTable');
  const tbody = table.querySelector('tbody');
  const has = Object.keys(state.assignments).length > 0;
  $('#toggleShow').classList.toggle('hidden', !has);
  $('#toggleShow').textContent = showResults ? 'Sonuçları gizle' : 'Sonuçları göster / düzenle';
  table.classList.toggle('hidden', !has || !showResults);
  if (!has) { setMsg('#drawMsg', '', 'ok'); return; }

  tbody.innerHTML = '';
  for (const g of state.participants) {
    const tr = document.createElement('tr');
    const td1 = document.createElement('td'); td1.textContent = g;
    const td2 = document.createElement('td');
    const sel = document.createElement('select');
    sel.append(new Option('—', ''));
    for (const p of state.participants) if (p !== g) sel.append(new Option(p, p));
    sel.value = state.assignments[g] || '';
    sel.onchange = () => {
      if (sel.value) state.assignments[g] = sel.value; else delete state.assignments[g];
      saveDraft(); renderAssignments();
    };
    td2.append(sel);
    const td3 = document.createElement('td');
    const r = state.assignments[g];
    td3.textContent = !r ? '⚠️' : isForbidden(g, r) ? '⛔' : '';
    td3.title = !r ? 'Seçilmedi' : isForbidden(g, r) ? 'Kısıt ihlali' : '';
    tr.append(td1, td2, td3);
    tbody.append(tr);
  }

  const { errors, warnings } = validate();
  if (errors.length) setMsg('#drawMsg', errors.join(' '), 'err');
  else if (warnings.length) setMsg('#drawMsg', 'Uyarı: ' + warnings.join(' '), 'warn');
  else setMsg('#drawMsg', `Çekiliş hazır ✓ (${state.participants.length} kişi)` + (showResults ? '' : ' — sonuçlar gizli.'), 'ok');
}

// ---------- Şifreler ----------
function personLink(name) {
  const base = location.href.replace(/admin\.html.*$/, '').replace(/[?#].*$/, '');
  return base + '?u=' + encodeURIComponent(name);
}
function pwText() {
  return state.participants
    .map((p) => `${p}\nLink: ${personLink(p)}\nŞifre: ${state.passwords[p]}\n`)
    .join('\n');
}
function renderPasswords() {
  const tbody = $('#pwTable tbody');
  tbody.innerHTML = '';
  if (!state.participants.length) { tbody.innerHTML = '<tr><td colspan="3" class="muted">Önce katılımcı ekle.</td></tr>'; return; }
  for (const p of state.participants) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${esc(p)}</td><td class="mono">${esc(state.passwords[p])}</td>`;
    const td = document.createElement('td');
    td.style.whiteSpace = 'nowrap';
    const copy = document.createElement('button');
    copy.className = 'secondary small'; copy.type = 'button'; copy.textContent = 'Mesajı kopyala';
    copy.onclick = async () => {
      await navigator.clipboard.writeText(
        `🎄 ${state.title}\nSonucunu buradan görebilirsin: ${personLink(p)}\nŞifren: ${state.passwords[p]}`);
      copy.textContent = 'Kopyalandı ✓'; setTimeout(() => { copy.textContent = 'Mesajı kopyala'; }, 1500);
    };
    const regen = document.createElement('button');
    regen.className = 'danger small'; regen.type = 'button'; regen.textContent = 'Yenile';
    regen.style.marginLeft = '6px';
    regen.onclick = () => {
      if (!confirm(`${p} için yeni şifre üretilsin mi? Eski şifre yeniden yayınladıktan sonra çalışmaz.`)) return;
      state.passwords[p] = newPassword(p); saveDraft(); renderPasswords();
    };
    td.append(copy, regen);
    tr.append(td);
    tbody.append(tr);
  }
}
$('#copyAll').onclick = async () => { await navigator.clipboard.writeText(pwText()); $('#copyAll').textContent = 'Kopyalandı ✓'; setTimeout(() => { $('#copyAll').textContent = 'Tümünü kopyala'; }, 1500); };
$('#regenAll').onclick = regenerateAllPasswords;
$('#dlPw').onclick = () => download('sifreler.txt', pwText(), 'text/plain');

// ---------- Yayınla ----------
function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('#publish').onclick = async () => {
  const P = state.participants;
  if (P.length < 2) { setMsg('#pubMsg', 'En az 2 kişi gerekli.', 'err'); return; }
  const { errors, warnings } = validate();
  if (!Object.keys(state.assignments).length) { setMsg('#pubMsg', 'Önce çekilişi yap.', 'err'); return; }
  if (errors.length) { setMsg('#pubMsg', 'Çekilişte hata var: ' + errors.join(' '), 'err'); return; }
  if (warnings.length && !confirm('Uyarılar var:\n' + warnings.join('\n') + '\n\nYine de yayınlansın mı?')) return;
  if (!ADMIN_PW) { location.replace('index.html'); return; }
  const btn = $('#publish');
  btn.disabled = true;
  try {
    const entries = {};
    let i = 0;
    for (const g of P) {
      btn.textContent = `Şifreleniyor… ${++i}/${P.length}`;
      entries[g] = await HOHO.encryptJSON({ giver: g, receiver: state.assignments[g] },
        HOHO.normalizePersonPassword(state.passwords[g]));
    }
    const admin = await HOHO.encryptJSON(state, ADMIN_PW);
    const data = { version: 1, title: state.title, updatedAt: new Date().toISOString(), participants: P, entries, admin };
    download('data.json', JSON.stringify(data, null, 2));
    setMsg('#pubMsg', 'data.json indirildi. Bunu GitHub deposundaki data.json ile değiştirip commit et; birkaç dakika içinde sitede olur.', 'ok');
  } catch (err) {
    setMsg('#pubMsg', 'Hata: ' + err.message, 'err');
  } finally {
    btn.disabled = false; btn.textContent = '🔒 data.json oluştur ve indir';
  }
};

// ---------- Mevcut çekilişi aç ----------
async function openData(data) {
  if (!data || !data.admin) throw new Error('Geçerli bir data.json değil.');
  let s;
  try { s = await HOHO.decryptJSON(data.admin, ADMIN_PW); }
  catch { throw new Error('Bu data.json başka bir admin şifresiyle kilitlenmiş.'); }
  state = { ...emptyState(), ...s };
  showResults = false;
  saveDraft();
  fillInputs();
  renderAll();
  setMsg('#loadMsg', `Açıldı: ${state.participants.length} kişi. Değişiklik yaptıktan sonra 5. adımdan yeniden yayınla.`, 'ok');
}
$('#logout').onclick = () => { sessionStorage.removeItem('hoho-admin'); location.href = 'index.html'; };

$('#loadSite').onclick = async () => {
  if (Object.keys(state.assignments).length && !confirm('Bu tarayıcıdaki taslağın yerine sitedeki yayın açılsın mı?')) return;
  try {
    const r = await fetch('data.json', { cache: 'no-store' });
    if (!r.ok) throw new Error('Sitede data.json bulunamadı.');
    await openData(await r.json());
  } catch (e) { setMsg('#loadMsg', e.message, 'err'); }
};
$('#loadFileBtn').onclick = () => $('#loadFile').click();
$('#loadFile').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try { await openData(JSON.parse(await f.text())); } catch (err) { setMsg('#loadMsg', err.message, 'err'); }
};

$('#reset').onclick = () => {
  if (!confirm('Bu tarayıcıdaki taslak tamamen silinecek. Emin misin?')) return;
  localStorage.removeItem(DRAFT_KEY);
  state = emptyState(); showResults = false;
  fillInputs(); renderAll();
};

// ---------- Başlat ----------
function fillInputs() {
  $('#title').value = state.title;
  $('#noMutual').checked = state.noMutual;
}
function renderAll() { renderPeople(); renderSelects(); renderRules(); renderAssignments(); renderPasswords(); }

$('#title').addEventListener('input', (e) => { state.title = e.target.value.trim() || 'Yılbaşı Çekilişi'; saveDraft(); });

const hadDraft = !!localStorage.getItem(DRAFT_KEY);
loadDraft();
fillInputs();
renderAll();
// Taslak yoksa sitedeki son yayını otomatik aç.
if (!hadDraft && ADMIN_PW) {
  fetch('data.json', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => d && openData(d))
    .catch((e) => setMsg('#loadMsg', e.message, 'err'));
}
