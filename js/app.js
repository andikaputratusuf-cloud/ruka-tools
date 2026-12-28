import { $, $$, esc, store, toast, sheet, fileToImg, animOn, devBadges, api } from './ui.js';
import { icon } from './icons.js';
import { canvasTools } from './tools-canvas.js';
import { miscTools } from './tools-misc.js';
import { moreTools } from './tools-more.js';
import { games } from './games.js';
import { auth, onAuth, signOut, updateProfile } from './auth.js';
import { openAuth, gateBanner } from './auth-ui.js';
import { uploadImage } from './cloud.js';
import { mountChatRoom } from './chat.js';

const TOOLS = [...canvasTools, ...miscTools, ...moreTools];
const CATS = [['semua', 'Semua', 'grid'], ['generator', 'Generator', 'wand'], ['gambar', 'Gambar', 'image'], ['download', 'Download', 'download'], ['baca', 'Baca & Tonton', 'book'], ['info', 'Info', 'info'], ['utilitas', 'Utilitas', 'wrench']];
const root = document.documentElement;
const cleanups = [];
const onLeave = fn => cleanups.push(fn);

/* ===================== Settings ===================== */
const settings = { anim: store.get('anim', true), theme: store.get('theme', 'light') };
function applySettings() {
  root.dataset.anim = settings.anim ? 'on' : 'off';
  root.dataset.theme = settings.theme;
  $('meta[name="theme-color"]').content = settings.theme === 'dark' ? '#1a1440' : '#8fc3ff';
  store.set('anim', settings.anim); store.set('theme', settings.theme);
}
function setAnim(v) { settings.anim = v; applySettings(); renderTopbar(); toast(v ? 'Animasi dihidupkan' : 'Animasi dimatikan (mode hemat)'); }
function setTheme(v) { settings.theme = v; applySettings(); }

const LOCKED = { search: 'Search', tool: 'Tools', game: 'Game', chat: 'Chat', profile: 'Profile' };
const loggedIn = () => !!auth.user;

/* ===================== Splash ===================== */
function runSplash() {
  const sp = $('#splash'), app = $('#app');
  const cv = $('#splash-sky'), ctx = cv.getContext('2d');
  const fill = $('#splash-fill'), pct = $('#splash-pct'), st = $('#splash-state');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const resize = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; };
  resize();
  const meteors = Array.from({ length: 4 }, (_, i) => ({ x: Math.random() * .6 + .2, y: Math.random() * .25, v: .22 + Math.random() * .2, l: 70 + Math.random() * 90, o: i * .5 }));
  const dur = animOn() ? 2200 : 500; const t0 = performance.now(); let raf;
  const frame = now => {
    const p = Math.min(1, (now - t0) / dur);
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (animOn()) {
      ctx.lineWidth = 1.6 * dpr; ctx.strokeStyle = '#fff';
      for (const m of meteors) {
        const q = ((now / 1000 * m.v + m.o) % 1);
        const x = (m.x + q * .7) * cv.width, y = (m.y + q * .5) * cv.height; ctx.globalAlpha = (1 - q) * .8;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - m.l * dpr * .85, y - m.l * dpr * .5); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    const v = Math.round((p < 1 ? 1 - Math.pow(1 - p, 2) : 1) * 100);
    fill.style.width = v + '%'; pct.textContent = v + '%'; st.textContent = v >= 100 ? 'READY' : 'LOADING..';
    if (p < 1) raf = requestAnimationFrame(frame); else finish();
  };
  const finish = () => { setTimeout(() => { sp.classList.add('hide'); app.hidden = false; cancelAnimationFrame(raf); setTimeout(() => sp.remove(), 700); }, 350); };
  raf = requestAnimationFrame(frame);
  // splash hanya tampil sekali per sesi tab
  if (sessionStorage.getItem('ruka:splash')) { sp.remove(); app.hidden = false; cancelAnimationFrame(raf); } else sessionStorage.setItem('ruka:splash', '1');
}

/* ===================== Topbar & nav ===================== */
const NEWS = [
  ['Ruka Tools rilis!', 'Kumpulan tools neo brutalism pertama kamu.', '#ffe566'],
  ['Mode hemat animasi', 'Matikan animasi lewat ikon ✨ di pojok kanan atas.', '#7dff9b'],
  ['Brat Video', 'Buat video brat kata-demi-kata langsung di browser.', '#ff8fb1'],
  ['Tools berbasis server', 'Downloader & hapus background aktif setelah deploy di Vercel.', '#7fe3ff'],
];
const unread = () => NEWS.filter((_, i) => !store.get('read', []).includes(i)).length;

function renderTopbar() {
  const n = unread();
  $('#topbar').innerHTML = `<a class="logo" href="#/">Ruka</a>
  <div class="pill">
    <button class="ibtn green" id="b-anim" aria-label="Animasi ${settings.anim ? 'hidup' : 'mati'}" aria-pressed="${settings.anim}" title="Animasi">${icon(settings.anim ? 'spark' : 'sparkoff')}</button>
    <button class="ibtn cyan" id="b-menu" aria-label="Menu cepat" style="width:36px;height:36px">${icon('chevd')}</button>
    <button class="ibtn cyan" id="b-bell" aria-label="Notifikasi">${icon('bell')}${n ? `<span class="badge">${n > 9 ? '9+' : n}</span>` : ''}</button>
    ${loggedIn() ? '' : `<button class="ibtn purple" id="b-login" aria-label="Masuk" title="Masuk">${icon('login')}</button>`}
  </div>`;
  $('#b-login')?.addEventListener('click', () => openAuth({ onSuccess: () => route() }));
  $('#b-anim').onclick = () => setAnim(!settings.anim);
  $('#b-menu').onclick = openQuickMenu;
  $('#b-bell').onclick = openNotifs;
}
function openNotifs() {
  sheet(`<h3>Notifikasi</h3>${NEWS.map(([t, d, c]) => `<div class="notif" style="background:${c}"><b>${esc(t)}</b><small>${esc(d)}</small></div>`).join('')}`);
  store.set('read', NEWS.map((_, i) => i)); renderTopbar();
}
function settingsHTML() {
  return `<div class="sw-row"><div><b>Animasi</b><small>Matikan agar lebih ringan &amp; hemat baterai</small></div><button class="switch" id="s-anim" role="switch" aria-checked="${settings.anim}" aria-label="Animasi"></button></div>
  <div class="sw-row"><div><b>Mode gelap</b><small>Tema neo brutalism gelap</small></div><button class="switch" id="s-theme" role="switch" aria-checked="${settings.theme === 'dark'}" aria-label="Mode gelap"></button></div>`;
}
function bindSettings(r) {
  $('#s-anim', r).onclick = e => { setAnim(!settings.anim); e.currentTarget.setAttribute('aria-checked', settings.anim); };
  $('#s-theme', r).onclick = e => { setTheme(settings.theme === 'dark' ? 'light' : 'dark'); e.currentTarget.setAttribute('aria-checked', settings.theme === 'dark'); };
}
function openQuickMenu() { sheet(`<h3>Pengaturan Cepat</h3>${settingsHTML()}`, r => bindSettings(r)); }

function renderNav(route) {
  const items = [['/', 'Home', 'home'], ['/search', 'Search', 'search'], ['/game', 'Game', 'game'], ['/chat', 'Chat', 'chat'], ['/profile', 'Profile', 'user']];
  const cur = '/' + (route[0] || '');
  $('#nav').innerHTML = items.map(([h, l, i]) => `<a href="#${h}" class="${cur === h ? 'on' : ''} ${!loggedIn() && h !== '/' ? 'locked' : ''}" ${cur === h ? 'aria-current="page"' : ''}>${icon(i)}<span>${l.toUpperCase()}</span></a>`).join('');
}

/* ===================== Views ===================== */
const view = () => $('#view');
const FOOT = `<p class="foot">© 2026 Ruka Tools — menyediakan berbagai macam tools seperti generator, downloader dan lain-lain.</p>`;

function typeInto(el, text) {
  if (!animOn()) { el.innerHTML = esc(text).replace('\n', '<br>'); return; }
  let i = 0; const caret = '<span class="caret"></span>';
  const tick = () => { el.innerHTML = esc(text.slice(0, i)).replace('\n', '<br>') + caret; if (i++ < text.length) t = setTimeout(tick, 55); else { t = setTimeout(() => { i = 0; tick(); }, 6000); } };
  let t = setTimeout(tick, 200); onLeave(() => clearTimeout(t));
}

const QUOTES = ['Suatu hari, kamu akan berterima kasih pada dirimu sendiri.', 'Kecil tapi konsisten, itu kuncinya.', 'Kode yang jalan lebih baik daripada rencana sempurna.', 'Istirahat juga bagian dari produktif.'];

function viewHome() {
  const feat = TOOLS.filter(t => t.hot).slice(0, 5);
  const colors = ['#ffe566', '#ffc99b', '#7fe3ff', '#ff8fb1', '#7dff9b'];
  view().innerHTML = `<div class="page">
  <div class="welcome"><h1 id="wl"></h1></div>
  <div class="section-tag"><span class="tag">Informasi</span></div>
  <div class="info-card"><small>${icon('clock')} Waktu</small><span class="v" id="clock">--</span></div>
  <div class="grid2"><div class="info-card"><small>${icon('battery')} Baterai</small><span class="v" id="bat">—</span></div>
  <div class="info-card" style="position:relative"><small>${icon('wifi')} IP</small><span class="v" id="ip">••••••••</span><button class="eye" id="eye" aria-label="Tampilkan IP">${icon('eye')}</button></div></div>
  <div class="section-tag"><span class="tag">Tools Terbaru</span></div>
  <div class="card car"><h3 style="margin-bottom:14px">Tools Populer</h3><div class="car-track" id="car">${feat.map((t, i) => `<div class="car-slide"><a class="feat" style="background:${colors[i % 5]}" href="#/tool/${t.id}"><div class="fi">${icon(t.icon)}</div><div class="ft"><div><span class="chip">${esc(t.tag || t.cat)}</span><b>${esc(t.name)}</b></div><span>${esc(t.desc)}</span></div></a></div>`).join('')}</div><div class="dots" id="dots">${feat.map((_, i) => `<i class="${i ? '' : 'on'}" data-i="${i}"></i>`).join('')}</div></div>
  <div class="section-tag"><span class="tag purple">Tentang</span></div>
  <div class="card"><div class="who"><div class="avatar">R</div><b>Ruka ${devBadges(true)}</b></div><div class="quote" id="qt"></div><hr class="dash">
  <div class="grid2"><div class="info-card"><small>${icon('wrench')} Tools</small><span class="v">${TOOLS.length}</span></div><div class="info-card"><small>${icon('gamepad')} Game</small><span class="v">${games.length}</span></div></div></div>
  ${FOOT}</div>`;
  typeInto($('#wl'), 'Selamat Datang\nDi Ruka Tools');
  $('#qt').textContent = QUOTES[new Date().getDate() % QUOTES.length];
  // jam
  const pad = n => String(n).padStart(2, '0');
  const tick = () => { const d = new Date(); $('#clock').textContent = `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()} [${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}]`; };
  tick(); const ci = setInterval(tick, 1000); onLeave(() => clearInterval(ci));
  // baterai
  navigator.getBattery?.().then(b => { const u = () => $('#bat') && ($('#bat').textContent = Math.round(b.level * 100) + '%' + (b.charging ? ' ⚡' : '')); u(); b.addEventListener('levelchange', u); b.addEventListener('chargingchange', u); }).catch(() => {});
  if (!navigator.getBattery) $('#bat').textContent = 'N/A';
  // IP (hanya diambil saat diminta)
  let ip = null, shown = false;
  $('#eye').onclick = async () => {
    shown = !shown; $('#eye').innerHTML = icon(shown ? 'eyeoff' : 'eye');
    if (!shown) { $('#ip').textContent = '••••••••'; return; }
    if (!ip) { $('#ip').textContent = 'memuat…'; try { ip = (await (await fetch('https://api.ipify.org?format=json')).json()).ip; } catch { ip = 'gagal memuat'; } }
    if (shown) $('#ip').textContent = ip;
  };
  // carousel
  const track = $('#car'), dots = $$('#dots i'); let idx = 0;
  const go = i => { idx = (i + feat.length) % feat.length; track.style.transform = `translateX(-${idx * 100}%)`; dots.forEach((d, k) => d.classList.toggle('on', k === idx)); };
  dots.forEach(d => d.onclick = () => go(+d.dataset.i));
  let sx = null; track.addEventListener('pointerdown', e => sx = e.clientX); track.addEventListener('pointerup', e => { if (sx != null && Math.abs(e.clientX - sx) > 40) go(idx + (e.clientX < sx ? 1 : -1)); sx = null; });
  if (animOn()) { const t = setInterval(() => animOn() && go(idx + 1), 4500); onLeave(() => clearInterval(t)); }
}

function toolCard(t) {
  return `<a class="tcard" href="#/tool/${t.id}" aria-label="${esc(t.name)}"><span class="arr">&gt;&gt;&gt;</span><span class="bar"></span>
  <div class="ti">${icon(t.icon)}</div><div class="tx"><b>${esc(t.name)}</b><small>${esc(t.desc)}</small></div><div class="aim">${icon('aim')}</div>${t.hot ? `<span class="hot">${icon('flame')} HOT</span>` : ''}</a>`;
}

let searchState = { q: '', cat: 'semua' };
function viewSearch() {
  const counts = c => c === 'semua' ? TOOLS.length : TOOLS.filter(t => t.cat === c).length;
  view().innerHTML = `<div class="page"><h1 class="title-btn">${icon('star')} Cari Fitur</h1>
  <label class="search">${icon('search')}<input id="q" type="search" placeholder="Ketik nama fitur…" aria-label="Cari fitur" autocomplete="off" value="${esc(searchState.q)}"></label>
  <p class="count"><b id="cnt">0</b> fitur tersedia</p>
  <div class="chips" role="tablist">${CATS.map(([c, l, i]) => `<button class="chipb ${searchState.cat === c ? 'on' : ''}" data-c="${c}" role="tab">${icon(i)}${l}<em>${counts(c)}</em></button>`).join('')}</div>
  <div id="list"></div>${FOOT}</div>`;
  const list = () => {
    const q = searchState.q.trim().toLowerCase();
    const r = TOOLS.filter(t => (searchState.cat === 'semua' || t.cat === searchState.cat) && (!q || (t.name + ' ' + t.desc + ' ' + t.cat + ' ' + (t.tag || '')).toLowerCase().includes(q)));
    $('#cnt').textContent = r.length;
    $('#list').innerHTML = r.length ? r.map(toolCard).join('') : '<p class="empty">Tidak ada fitur yang cocok 🤷</p>';
  };
  $('#q').oninput = e => { searchState.q = e.target.value; list(); };
  $$('.chipb').forEach(b => b.onclick = () => { searchState.cat = b.dataset.c; $$('.chipb').forEach(x => x.classList.toggle('on', x === b)); list(); });
  list();
}

function viewTool(id) {
  const t = TOOLS.find(x => x.id === id);
  if (!t) { view().innerHTML = `<div class="page card"><h2>Tool tidak ditemukan</h2><a class="btn" href="#/search">Kembali</a></div>`; return; }
  view().innerHTML = `<div class="page"><a class="back" href="#/search" aria-label="Kembali">${icon('back')}</a>
  <div class="card tool-card"><span class="tag">${esc(t.tag || t.cat)}</span><h1>${esc(t.name)}</h1><p class="desc">${esc(t.desc)}</p><div id="tool-body"></div></div>
  <p class="foot">© 2026 Ruka Tools — menyediakan berbagai macam tools seperti generator, downloader dan lain-lain.</p></div>`;
  document.title = t.name + ' — Ruka Tools';
  try { t.mount($('#tool-body')); } catch (e) { console.error(e); $('#tool-body').innerHTML = `<div class="status err">Terjadi kesalahan: ${esc(e.message)}</div>`; }
}

function viewGame(id) {
  if (!id) {
    view().innerHTML = `<div class="page"><h1 class="title-btn" style="background:var(--yellow)">${icon('gamepad')} Game</h1><div class="game-grid">${games.map(g => `<a class="gcard" href="#/game/${g.id}" style="background:${g.color}"><div class="ti">${icon(g.icon)}</div><div><b>${esc(g.name)}</b><small>${esc(g.desc)}</small></div></a>`).join('')}</div>${FOOT}</div>`;
    return;
  }
  const g = games.find(x => x.id === id); if (!g) return location.hash = '#/game';
  view().innerHTML = `<div class="page"><a class="back" href="#/game" aria-label="Kembali">${icon('back')}</a><div class="card"><span class="tag yellow">Game</span><h1 style="margin:12px 0 14px;font-size:30px">${esc(g.name)}</h1><div id="gm"></div></div></div>`;
  g.mount($('#gm'));
}

/* ---------- Chat (Supabase Realtime) ---------- */
function viewChat(sub) {
  if (sub !== 'global') {
    view().innerHTML = `<div class="page"><div class="chat-head"><h2>Chat</h2><div style="display:flex;gap:10px"><button class="ibtn sq" id="th" aria-label="Ganti tema">${icon(settings.theme === 'dark' ? 'sun' : 'moon')}</button></div></div>
    <a class="room" href="#/chat/global"><div class="gl">${icon('globe')}</div><div><b>GLOBAL CHAT</b><small>Obrolan publik semua pengguna</small></div></a>${FOOT}</div>`;
    $('#th').onclick = () => { setTheme(settings.theme === 'dark' ? 'light' : 'dark'); viewChat(); };
    return;
  }
  mountChatRoom(onLeave);
}

/* ---------- Diagnosa: cek konfigurasi server & situs sumber tools ---------- */
async function diagnose() {
  sheet('<h3>Diagnosa</h3><div id="dxbody"><p class="status"><span class="spin"></span> Memeriksa server &amp; situs sumber…</p></div>');
  const box = $('#dxbody');
  try {
    const j = await api('health');
    const row = (ok, name, note) => `<div class="dx ${ok ? 'ok' : 'bad'}"><b>${ok ? '✅' : '❌'} ${esc(name)}</b><small>${esc(note || '')}</small></div>`;
    const e = j.env;
    box.innerHTML = `<p class="count" style="margin:0 0 8px">Pengaturan server</p>
    ${row(e.supabase, 'Supabase (login & API)', e.supabase ? 'OK' : 'SUPABASE_URL / SUPABASE_ANON_KEY belum ada')}
    ${row(e.cloudinary, 'Cloudinary (upload)', e.cloudinary ? 'OK' : 'Isi CLOUDINARY_CLOUD_NAME, _API_KEY, _API_SECRET')}
    ${row(e.turnstile, 'Turnstile (anti-bot)', e.turnstile ? 'OK' : 'TURNSTILE_SITE_KEY belum ada (opsional)')}
    ${row(e.firebase, 'Firebase / Google', e.firebase ? 'OK' : 'FIREBASE_CONFIG belum ada (opsional)')}
    <p class="count" style="margin:14px 0 8px">Situs sumber tools (dilihat dari server Vercel)</p>
    ${j.upstream.map(u => row(u.ok, u.label, u.note + (u.ms ? ` · ${u.ms} ms` : ''))).join('')}
    <p class="status" style="margin-top:12px">❌ pada situs sumber berarti situs itu sedang down atau memblokir server Vercel — di luar kendali kode ini.</p>`;
  } catch (err) { box.innerHTML = `<div class="status err">${esc(err.message)}</div>`; }
}

/* ---------- Profile ---------- */
function viewProfile() {
  const u = auth.user;
  const av = () => auth.user.avatar ? `<img src="${esc(auth.user.avatar)}" alt="foto profil">` : esc((auth.user.username || 'R')[0].toUpperCase());
  view().innerHTML = `<div class="page"><div class="card"><h2>Profil</h2><button class="gear" id="gear" aria-label="Pengaturan">${icon('gear')}</button>
  <div class="big-avatar" id="bav">${av()}</div><p class="pname">${esc(u.username)}${devBadges(u.isDev)}</p><input type="file" id="pf" accept="image/*" hidden><button class="btn white block" id="up">Upload Foto</button></div>
  <div class="card"><h2>Informasi Akun</h2><label class="lbl" for="un">Username</label><input class="in" id="un" value="${esc(u.username)}" readonly>
  <label class="lbl" for="em">Email (opsional)</label><input class="in" id="em" type="email" maxlength="120" placeholder="email@kamu.com" value="${esc(u.email)}">
  <div class="actions"><button class="btn" id="sv">${icon('check')} Simpan</button><button class="btn logout" id="lo">${icon('logout')} Keluar</button><button class="btn cyan" id="dx">${icon('wrench')} Diagnosa</button></div>
  <p class="status" style="margin-top:16px">Masuk dengan: ${esc(u.provider === 'google' ? 'Google' : 'Username')} · Foto disimpan di Cloudinary.</p></div>${FOOT}</div>`;
  $('#up').onclick = () => $('#pf').click();
  $('#pf').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const btn = $('#up'); btn.disabled = true; btn.textContent = 'Mengunggah…';
    try {
      const img = await fileToImg(f); const s = 512 / Math.min(img.naturalWidth, img.naturalHeight, 512 * 4); const sz = Math.min(512, Math.min(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = c.height = sz; const x = c.getContext('2d'); const k = sz / Math.min(img.naturalWidth, img.naturalHeight);
      x.drawImage(img, (sz - img.naturalWidth * k) / 2, (sz - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .88));
      const url = await uploadImage(new File([blob], 'avatar.jpg', { type: 'image/jpeg' }));
      await updateProfile({ avatar_url: url }); $('#bav').innerHTML = av(); toast('Foto diperbarui');
    } catch (x) { toast(x.message); } finally { btn.disabled = false; btn.textContent = 'Upload Foto'; }
  };
  $('#sv').onclick = async () => {
    const em = $('#em').value.trim(); if (em && !/^\S+@\S+\.\S+$/.test(em)) return toast('Format email tidak valid');
    try { await updateProfile({ email: em || null }); toast('Profil disimpan'); } catch (x) { toast(x.message); }
  };
  $('#lo').onclick = async () => { await signOut(); toast('Kamu sudah keluar'); };
  $('#dx').onclick = diagnose;
  $('#gear').onclick = () => sheet(`<h3>Pengaturan</h3>${settingsHTML()}<p class="status">Animasi aktif secara bawaan. Matikan jika perangkat terasa berat.</p>`, r => bindSettings(r));
}

/* ===================== Router ===================== */
let firstRoute = true;
async function route() {
  if (firstRoute) { firstRoute = false; await auth.ready; }
  cleanups.splice(0).forEach(f => { try { f(); } catch { /* abaikan */ } });
  const parts = (location.hash.replace(/^#\/?/, '') || '').split('/').filter(Boolean);
  let [a, b] = parts;
  // kunci: fitur butuh login
  if (a && LOCKED[a] && !loggedIn()) {
    const wanted = location.hash;
    history.replaceState(null, '', '#/');
    parts.length = 0; a = b = undefined;
    openAuth({ reason: `Login dulu untuk membuka ${LOCKED[wanted.replace(/^#\/?/, '').split('/')[0]]}.`, onSuccess: () => { location.hash = wanted; route(); } });
  }
  document.title = 'Ruka Tools';
  renderNav(parts);
  const chatRoom = a === 'chat' && b === 'global';
  $('#topbar').hidden = chatRoom; $('#nav').hidden = chatRoom;
  if (!a) viewHome(); else if (a === 'search') viewSearch(); else if (a === 'tool') viewTool(b); else if (a === 'game') viewGame(b);
  else if (a === 'chat') viewChat(b); else if (a === 'profile') viewProfile(); else viewHome();
  if (!chatRoom) window.scrollTo(0, 0);
}

applySettings();
renderTopbar();
addEventListener('hashchange', route);
addEventListener('storage', e => { if (e.key === 'ruka:read') renderTopbar(); });
let lastId = null;
onAuth(u => { renderTopbar(); const id = u?.id || null; if (id === lastId) return; lastId = id; if (!u && LOCKED[(location.hash.replace(/^#\/?/, '') || '').split('/')[0]]) { history.replaceState(null, '', '#/'); } route(); });
route();
runSplash();
if ('serviceWorker' in navigator && location.protocol === 'https:') { /* sengaja tanpa SW agar update selalu segar */ }
