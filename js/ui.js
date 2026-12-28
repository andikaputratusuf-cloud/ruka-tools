import { icon } from './icons.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const store = {
  get(k, d) { try { const v = localStorage.getItem('ruka:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ruka:' + k, JSON.stringify(v)); } catch { /* storage penuh/diblokir */ } },
};

export const animOn = () => document.documentElement.dataset.anim !== 'off';

let toastT;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 2200);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Tersalin!'); }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select();
    try { document.execCommand('copy'); toast('Tersalin!'); } catch { toast('Gagal menyalin'); }
    ta.remove();
  }
}

export function download(blobOrUrl, name) {
  const a = document.createElement('a');
  const isBlob = blobOrUrl instanceof Blob;
  a.href = isBlob ? URL.createObjectURL(blobOrUrl) : blobOrUrl;
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  if (isBlob) setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const canvasBlob = (c, type = 'image/png', q = .92) => new Promise(r => c.toBlob(r, type, q));

export function fmtBytes(n) {
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1048576).toFixed(2) + ' MB';
}

export function loadImg(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => res(i); i.onerror = () => rej(new Error('Gagal memuat gambar'));
    i.src = src;
  });
}
export const fileToImg = async f => { const u = URL.createObjectURL(f); try { return await loadImg(u); } finally { setTimeout(() => URL.revokeObjectURL(u), 10000); } };
export const fileToDataURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });

/** Dropzone gambar: memanggil onFile(file). Mengembalikan elemen. */
export function dropzone({ accept = 'image/*', hint = 'JPG · JPEG · PNG — atau seret gambar ke sini', label = 'Pilih Gambar', onFile }) {
  const d = document.createElement('div');
  d.className = 'drop';
  d.innerHTML = `${icon('imageplus')}<div><button type="button" class="btn cyan">${esc(label)}</button></div><small>${esc(hint)}</small><input type="file" accept="${accept}" hidden>`;
  const inp = $('input', d);
  const pick = f => { if (f) onFile(f); };
  $('button', d).onclick = () => inp.click();
  inp.onchange = () => { pick(inp.files[0]); inp.value = ''; };
  d.addEventListener('dragover', e => { e.preventDefault(); d.classList.add('over'); });
  d.addEventListener('dragleave', () => d.classList.remove('over'));
  d.addEventListener('drop', e => { e.preventDefault(); d.classList.remove('over'); pick(e.dataTransfer.files[0]); });
  return d;
}

export function status(el, msg, kind = '') {
  el.className = 'status ' + kind;
  el.innerHTML = msg;
  el.hidden = !msg;
}

export function sheet(html, onMount) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="sheet-bg"><div class="sheet" role="dialog" aria-modal="true"><button class="ibtn sq pink x" aria-label="Tutup">${icon('x')}</button>${html}</div></div>`;
  const close = () => { root.innerHTML = ''; };
  $('.sheet-bg', root).addEventListener('click', e => { if (e.target.classList.contains('sheet-bg')) close(); });
  $('.x', root).onclick = close;
  onMount?.(root, close);
  return close;
}

let getToken = async () => null;
export const setTokenGetter = fn => { getToken = fn; };

/** Panggil API serverless Vercel (otomatis menyertakan token login) */
export async function api(path, { method = 'GET', body, query } = {}) {
  const qs = query ? '?' + new URLSearchParams(query) : '';
  const headers = {}; if (body) headers['content-type'] = 'application/json';
  const tok = await getToken(); if (tok) headers.authorization = 'Bearer ' + tok;
  let res; const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 75000);
  try {
    res = await fetch('/api/' + path + qs, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ac.signal });
  } catch (e) { throw new Error(e.name === 'AbortError' ? 'Server terlalu lama merespons (timeout). Coba lagi.' : 'Tidak bisa menghubungi server. Cek koneksi, atau fitur ini butuh dideploy di Vercel (folder /api).'); }
  finally { clearTimeout(tm); }
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json().catch(() => null) : null;
  if (!res.ok || (data && data.ok === false)) {
    if (res.status === 401) throw new Error(data?.error || 'Sesi habis, silakan login ulang.');
    if (res.status === 404 && !data) throw new Error('Endpoint API tidak ditemukan. Pastikan folder api/ (termasuk hub.js) sudah diunggah & dideploy di Vercel.');
    if (!data && (res.status === 504 || res.status === 502)) throw new Error('Server sumber terlalu lama / tidak merespons. Coba lagi sebentar.');
    if (!data && res.status >= 500) throw new Error('Fungsi server error (' + res.status + '). Cek Logs di Vercel atau pakai Profile → Diagnosa.');
    throw new Error(data?.error || `Server error ${res.status}`);
  }
  if (!data) throw new Error('Respons server tidak valid. Pastikan sudah dideploy di Vercel.');
  return data;
}

/** Lencana developer: centang ungu berkilau + tag DEV */
export const devBadges = on => on ? `<span class="devchk" title="Developer" aria-label="Developer terverifikasi">${icon('verified')}</span><span class="devtag">DEV</span>` : '';
