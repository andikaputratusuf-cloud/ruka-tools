// Tools generator berbasis canvas — semuanya jalan 100% di browser.
import { $, $$, esc, toast, download, canvasBlob, loadImg, fileToImg, dropzone, status, fmtBytes } from './ui.js';
import { icon } from './icons.js';
import { cloudButton } from './cloud.js';

/* ---------- util font + teks ---------- */
let fontP;
export function ensureBratFont() {
  if (!fontP) {
    fontP = (async () => {
      try {
        const f = new FontFace('BratNarrow', 'url(https://raw.githubusercontent.com/Ditzzx-vibecoder/Assets/main/Font/ARIALN.ttf)');
        await f.load(); document.fonts.add(f);
      } catch { /* pakai font cadangan */ }
    })();
  }
  return fontP;
}
const BRAT = s => `${s}px BratNarrow,"Arial Narrow","Liberation Sans Narrow","Helvetica Neue",Arial,sans-serif`;

function wrap(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let cur = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t;
    }
    out.push(cur);
  }
  return out;
}
function longest(ctx, text) { return Math.max(0, ...String(text).split(/\s+/).map(w => ctx.measureText(w).width)); }

function fitBrat(ctx, text, maxW, maxH, { lo = 10, hi = 700, gap = 0.12, font = BRAT } = {}) {
  let best = lo;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    ctx.font = font(mid);
    const lines = wrap(ctx, text, maxW);
    const h = lines.length * mid * (1 + gap);
    if (longest(ctx, text) <= maxW && h <= maxH) { best = mid; lo = mid + 1; } else hi = mid - 1;
  }
  ctx.font = font(best);
  return { size: best, lines: wrap(ctx, text, maxW) };
}

const THEMES = { hijau: { bg: '#8ace00', fg: '#000' }, putih: { bg: '#fff', fg: '#000' }, hitam: { bg: '#000', fg: '#fff' } };

function drawBrat(canvas, text, theme, blur, align, size = 800) {
  const ctx = canvas.getContext('2d');
  if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size; // jangan reset kanvas tiap frame (merusak rekaman video)
  const t = THEMES[theme] || THEMES.hijau;
  ctx.fillStyle = t.bg; ctx.fillRect(0, 0, size, size);
  const pad = size * .05;
  const { size: fs, lines } = fitBrat(ctx, text || ' ', size - pad * 2, size - pad * 2);
  ctx.fillStyle = t.fg; ctx.textBaseline = 'top';
  if (blur) ctx.filter = `blur(${blur}px)`;
  const lh = fs * 1.12;
  lines.forEach((ln, i) => {
    const y = pad + i * lh;
    const words = ln.split(' ');
    const last = i === lines.length - 1;
    if (align === 'rata' && !last && words.length > 1) {
      const total = words.reduce((a, w) => a + ctx.measureText(w).width, 0);
      const gap = (size - pad * 2 - total) / (words.length - 1);
      let x = pad; for (const w of words) { ctx.fillText(w, x, y); x += ctx.measureText(w).width + gap; }
    } else if (align === 'tengah') { ctx.textAlign = 'center'; ctx.fillText(ln, size / 2, y); ctx.textAlign = 'left'; }
    else ctx.fillText(ln, pad, y);
  });
  ctx.filter = 'none';
}

/* ---------- bantu UI tool ---------- */
function seg(options, value, onChange) {
  const d = document.createElement('div'); d.className = 'seg';
  d.innerHTML = options.map(([v, l]) => `<button type="button" data-v="${v}" class="${v == value ? 'on' : ''}">${esc(l)}</button>`).join('');
  d.onclick = e => { const b = e.target.closest('button'); if (!b) return; $$('button', d).forEach(x => x.classList.toggle('on', x === b)); onChange(b.dataset.v); };
  return d;
}
const outBlock = () => `<div class="out" hidden><canvas class="preview"></canvas><div class="actions"><button class="btn purple" data-dl>${icon('download')} Unduh PNG</button><button class="btn white" data-share>${icon('send')} Bagikan</button></div></div>`;
function bindOut(root, name) {
  const cv = $('canvas.preview', root);
  $('[data-dl]', root).onclick = async () => download(await canvasBlob(cv), `${name}-${Date.now()}.png`);
  cloudButton($('.actions', root), () => canvasBlob(cv), name);
  $('[data-share]', root).onclick = async () => {
    const b = await canvasBlob(cv); const f = new File([b], name + '.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { /* batal */ } } else toast('Perangkat tidak mendukung share, gunakan Unduh');
  };
  return cv;
}
function debounce(fn, ms = 120) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

/* ================= BRAT ================= */
function mountBrat(el) {
  const st = { theme: 'hijau', blur: 1, align: 'rata' };
  el.innerHTML = `<label class="lbl" for="bt">Teks</label><textarea id="bt" class="ta" maxlength="300" placeholder="ketik teks brat kamu...">brat summer 🍏</textarea>
  <span class="lbl">Tema</span><div data-t></div><span class="lbl">Blur</span><div data-b></div><span class="lbl">Perataan</span><div data-a></div>
  ${outBlock()}`;
  const out = $('.out', el); out.hidden = false;
  const cv = bindOut(el, 'brat');
  const draw = debounce(async () => { await ensureBratFont(); drawBrat(cv, $('#bt', el).value.toLowerCase(), st.theme, st.blur, st.align); });
  $('[data-t]', el).append(seg([['hijau', 'Hijau'], ['putih', 'Putih'], ['hitam', 'Hitam']], st.theme, v => { st.theme = v; draw(); }));
  $('[data-b]', el).append(seg([[0, '0'], [1, '1'], [2, '2'], [3, '3']], st.blur, v => { st.blur = +v; draw(); }));
  $('[data-a]', el).append(seg([['rata', 'Rata'], ['kiri', 'Kiri'], ['tengah', 'Tengah']], st.align, v => { st.align = v; draw(); }));
  $('#bt', el).oninput = draw; draw();
}

/* ================= BRAT 3 ================= */
function mountBrat3(el) {
  el.innerHTML = `<label class="lbl">Teks atas</label><input class="in" id="b3a" value="bego tolol">
  <label class="lbl">Teks tengah (besar)</label><input class="in" id="b3b" value="anak hebat">
  <label class="lbl">Teks bawah</label><input class="in" id="b3c" value="goblok banget">
  <span class="lbl">Blur</span><div data-b></div>${outBlock()}`;
  $('.out', el).hidden = false;
  let blur = 0; const cv = bindOut(el, 'brat3');
  const draw = debounce(async () => {
    await ensureBratFont();
    const S = 1000, pad = 40, ctx = cv.getContext('2d'); cv.width = cv.height = S;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S, S);
    const top = $('#b3a', el).value, mid = $('#b3b', el).value, bot = $('#b3c', el).value;
    const maxW = S - pad * 2, gap = 6;
    let o = 200, m = 340, L;
    const layout = () => {
      ctx.font = BRAT(o); const tl = wrap(ctx, top, maxW), bl = wrap(ctx, bot, maxW);
      const lw = Math.max(longest(ctx, top), longest(ctx, bot));
      ctx.font = BRAT(m); const ml = wrap(ctx, mid, maxW), mw = longest(ctx, mid);
      const th = tl.length * (o + gap), mh = ml.length * (m + gap), bh = bl.length * (o + gap);
      return { tl, ml, bl, th, mh, bh, tot: th + 4 + mh + 40 + bh, fits: lw <= maxW && mw <= maxW && th + 4 + mh + 40 + bh <= S - pad * 2 };
    };
    L = layout();
    while (!L.fits && o > 6) { o -= 2; m -= 3; L = layout(); }
    if (blur) ctx.filter = `blur(${blur}px)`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    let y = (S - L.tot) / 2;
    ctx.fillStyle = '#dadada'; ctx.font = BRAT(o); for (const l of L.tl) { ctx.fillText(l, S / 2, y); y += o + gap; } y += 4;
    ctx.fillStyle = '#000'; ctx.font = BRAT(m); for (const l of L.ml) { ctx.fillText(l, S / 2, y); y += m + gap; } y += 40;
    ctx.fillStyle = '#dadada'; ctx.font = BRAT(o); for (const l of L.bl) { ctx.fillText(l, S / 2, y); y += o + gap; }
    ctx.filter = 'none';
  });
  $('[data-b]', el).append(seg([[0, '0'], [1, '1'], [2, '2'], [3, '3']], 0, v => { blur = +v; draw(); }));
  $$('input', el).forEach(i => i.oninput = draw); draw();
}

/* ================= BRAT VIDEO ================= */
function mountBratVid(el) {
  const st = { theme: 'putih' };
  el.innerHTML = `<label class="lbl">Teks</label><textarea class="ta" id="bv" maxlength="200">brat vid kata demi kata 🎥</textarea>
  <span class="lbl">Tema</span><div data-t></div>
  <div class="row"><div><label class="lbl">Detik / kata</label><input class="in" id="bvd" type="number" min="0.1" max="2" step="0.1" value="0.4"></div>
  <div><label class="lbl">Tahan akhir (dtk)</label><input class="in" id="bvh" type="number" min="0" max="5" step="0.1" value="1.2"></div></div>
  <div class="actions"><button class="btn" id="bvgo">${icon('film')} Buat Video</button></div>
  <div class="status" hidden></div>
  <div class="out" hidden><canvas class="preview" width="540" height="540"></canvas><video class="preview" controls playsinline hidden style="width:100%;max-width:420px"></video><div class="actions"><button class="btn purple" data-dl>${icon('download')} Unduh Video</button></div></div>`;
  $('[data-t]', el).append(seg([['putih', 'Putih'], ['hitam', 'Hitam'], ['hijau', 'Hijau']], st.theme, v => st.theme = v));
  const stt = $('.status', el), out = $('.out', el), cv = $('canvas', el), vid = $('video', el);
  let blob, ext = 'webm';
  $('#bvgo', el).onclick = async () => {
    const text = $('#bv', el).value.trim().toLowerCase(); if (!text) return toast('Isi teks dulu');
    if (!cv.captureStream || !window.MediaRecorder) return status(stt, 'Browser ini belum mendukung perekaman video.', 'err');
    const btn = $('#bvgo', el); btn.disabled = true; status(stt, '<span class="spin"></span> Merender video...');
    try {
      await ensureBratFont();
      const words = text.split(/\s+/); const per = Math.max(.1, +$('#bvd', el).value || .4); const hold = Math.max(0, +$('#bvh', el).value || 1.2);
      const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
      ext = mime?.startsWith('video/mp4') ? 'mp4' : 'webm';
      const stream = cv.captureStream(30); const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_000_000 });
      const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
      const done = new Promise(r => rec.onstop = r);
      const t = THEMES[st.theme]; const S = 540;
      // reset layer tiap 7-8 kata seperti versi asli
      const batches = []; let i = 0, flip = 0; while (i < words.length) { const n = [7, 8][flip++ % 2]; batches.push(words.slice(i, i + n)); i += n; }
      const frames = [];
      for (const b of batches) for (let k = 1; k <= b.length; k++) frames.push(b.slice(0, k).join(' '));
      rec.start();
      const render = s => { drawBrat(cv, s, st.theme, 0, 'kiri', S); };
      for (const f of frames) { render(f); await new Promise(r => setTimeout(r, per * 1000)); }
      await new Promise(r => setTimeout(r, hold * 1000));
      rec.stop(); await done;
      blob = new Blob(chunks, { type: mime || 'video/webm' });
      vid.src = URL.createObjectURL(blob); vid.hidden = false; cv.hidden = true; out.hidden = false;
      status(stt, `Selesai (${fmtBytes(blob.size)}, .${ext})`, 'ok');
    } catch (e) { status(stt, 'Gagal: ' + esc(e.message), 'err'); } finally { btn.disabled = false; }
  };
  $('[data-dl]', el).onclick = () => blob && download(blob, `bratvid-${Date.now()}.${ext}`);
}

/* ================= QUOTE CHAT ================= */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const SANS = s => `${s}px "Space Grotesk",system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif`;

function mountQuoteChat(el) {
  const st = { style: 'wa-dark', avatar: null };
  el.innerHTML = `<div class="row"><div><label class="lbl">Nama</label><input class="in" id="qn" value="Ruka" maxlength="30"></div><div><label class="lbl">Jam</label><input class="in" id="qt" value="23:42" maxlength="8"></div></div>
  <label class="lbl">Pesan</label><textarea class="ta" id="qm" maxlength="400">Quote ini dibuat dengan Ruka Tools ✨</textarea>
  <span class="lbl">Gaya</span><div data-s></div>
  <span class="lbl">Foto profil (opsional)</span><div data-d></div>
  ${outBlock()}`;
  $('.out', el).hidden = false; const cv = bindOut(el, 'quote-chat');
  const draw = debounce(async () => {
    const S = 2; const ctx = cv.getContext('2d');
    const name = $('#qn', el).value || 'Nama', time = $('#qt', el).value, msg = $('#qm', el).value || ' ';
    const dark = st.style === 'wa-dark', pink = st.style === 'ios-pink', ios = st.style === 'ios' || pink;
    const W = 520, pad = 16, bubW = 380; const inner = bubW - 28;
    ctx.font = SANS(16); const lines = wrap(ctx, msg, inner);
    const lh = 22, bh = 14 + 22 + lines.length * lh + 22; const H = bh + pad * 2;
    cv.width = (W) * S; cv.height = H * S; ctx.scale(S, S);
    ctx.clearRect(0, 0, W, H);
    if (pink) { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#ffd1e8'); g.addColorStop(1, '#ffb3d9'); ctx.fillStyle = g; } else ctx.fillStyle = ios ? '#fff' : dark ? '#0b141a' : '#e5ddd5';
    ctx.fillRect(0, 0, W, H);
    const ax = pad, ay = pad, ar = 22;
    ctx.save(); ctx.beginPath(); ctx.arc(ax + ar, ay + ar, ar, 0, 7); ctx.clip();
    if (st.avatar) ctx.drawImage(st.avatar, ax, ay, ar * 2, ar * 2); else { ctx.fillStyle = '#c77dff'; ctx.fillRect(ax, ay, ar * 2, ar * 2); ctx.fillStyle = '#111'; ctx.font = SANS(22); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(name[0]?.toUpperCase() || 'R', ax + ar, ay + ar + 1); }
    ctx.restore(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const bx = ax + ar * 2 + 10, by = pad;
    ctx.fillStyle = pink ? '#fff' : ios ? '#e9e9eb' : dark ? '#202c33' : '#fff';
    roundRect(ctx, bx, by, bubW, bh, ios ? 20 : 12); ctx.fill();
    if (!ios) { ctx.beginPath(); ctx.moveTo(bx + 2, by); ctx.lineTo(bx - 8, by); ctx.lineTo(bx + 2, by + 12); ctx.fill(); }
    const colors = ['#e91e63', '#9c27b0', '#2196f3', '#009688', '#ff9800', '#8bc34a'];
    ctx.fillStyle = ios ? '#6b6b6f' : colors[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % colors.length];
    ctx.font = SANS(14); ctx.fillText(name, bx + 14, by + 24);
    ctx.fillStyle = ios ? '#000' : dark ? '#e9edef' : '#111'; ctx.font = SANS(16);
    lines.forEach((l, i) => ctx.fillText(l, bx + 14, by + 48 + i * lh));
    ctx.fillStyle = ios ? '#8e8e93' : dark ? '#8696a0' : '#667781'; ctx.font = SANS(11); ctx.textAlign = 'right';
    ctx.fillText(time, bx + bubW - 12, by + bh - 8);
  });
  $('[data-s]', el).append(seg([['wa-dark', 'WA Gelap'], ['wa-light', 'WA Terang'], ['ios', 'iOS'], ['ios-pink', 'iOS Pink']], st.style, v => { st.style = v; draw(); }));
  $('[data-d]', el).append(dropzone({ label: 'Pilih Foto', hint: 'opsional', onFile: async f => { st.avatar = await fileToImg(f); draw(); } }));
  $$('input[type=text],input:not([type]),textarea', el).forEach(i => i.oninput = draw);
  document.fonts?.ready.then(draw); draw();
}

/* ================= QUOTE ANIME (kartu quote neo brutal) ================= */
function mountQuoteCard(el) {
  const st = { bg: '#ffe566' };
  el.innerHTML = `<label class="lbl">Quote</label><textarea class="ta" id="qa" maxlength="260">Semua manusia hanyalah alat.</textarea>
  <label class="lbl">Nama</label><input class="in" id="qb" value="Ayanokoji" maxlength="40">
  <span class="lbl">Warna kartu</span><div class="swatches" data-sw></div>${outBlock()}`;
  $('.out', el).hidden = false; const cv = bindOut(el, 'quote-card');
  const draw = debounce(() => {
    const W = 1080, H = 1080, ctx = cv.getContext('2d'); cv.width = W; cv.height = H;
    ctx.fillStyle = '#8fc3ff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(0,0,0,.08)'; for (let x = 0; x < W; x += 54) ctx.fillRect(x, 0, 2, H); for (let y = 0; y < H; y += 54) ctx.fillRect(0, y, W, 2);
    ctx.fillStyle = '#111'; roundRect(ctx, 96, 96, 900, 900, 40); ctx.fill();
    ctx.fillStyle = st.bg; ctx.strokeStyle = '#111'; ctx.lineWidth = 10; roundRect(ctx, 70, 70, 900, 900, 40); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#111'; ctx.font = 'bold 260px Georgia,serif'; ctx.fillText('“', 120, 330);
    const text = $('#qa', el).value || ' ';
    const { size, lines } = fitBrat(ctx, text, 760, 470, { lo: 28, hi: 90, gap: .3, font: s => `700 ${s}px "Space Grotesk",Arial,sans-serif` });
    ctx.fillStyle = '#111'; ctx.textBaseline = 'top'; const lh = size * 1.3; const th = lines.length * lh; let y = 330 + (470 - th) / 2;
    ctx.font = `700 ${size}px "Space Grotesk",Arial,sans-serif`;
    lines.forEach(l => { ctx.fillText(l, 130, y); y += lh; });
    ctx.font = '700 40px "Space Mono",monospace'; ctx.fillStyle = '#111';
    const nm = '— ' + ($('#qb', el).value || ''); const w = ctx.measureText(nm).width;
    ctx.fillStyle = '#d6f33a'; ctx.strokeStyle = '#111'; ctx.lineWidth = 6; roundRect(ctx, 130, 860, w + 50, 70, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#111'; ctx.textBaseline = 'middle'; ctx.fillText(nm, 155, 896);
    ctx.textBaseline = 'alphabetic'; ctx.font = '700 22px "Space Mono",monospace'; ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText('RUKA TOOLS', 940, 940); ctx.textAlign = 'left';
  });
  const sw = $('[data-sw]', el);
  ['#ffe566', '#7fe3ff', '#ff8fb1', '#7dff9b', '#c77dff', '#ffc99b', '#ffffff'].forEach((c, i) => {
    const b = document.createElement('button'); b.className = 'sw' + (i ? '' : ' on'); b.style.background = c; b.setAttribute('aria-label', 'warna ' + c);
    b.onclick = () => { st.bg = c; $$('.sw', sw).forEach(x => x.classList.toggle('on', x === b)); draw(); }; sw.append(b);
  });
  $$('input,textarea', el).forEach(i => i.oninput = draw); document.fonts?.ready.then(draw); draw();
}

/* ================= QUOTE IG ================= */
function mountQuoteIG(el) {
  const st = { grad: 0, avatar: null };
  const G = [['#feda75', '#d62976', '#4f5bd5'], ['#ff9a9e', '#fad0c4', '#fbc2eb'], ['#0f2027', '#203a43', '#2c5364'], ['#f7971e', '#ffd200', '#f7971e']];
  el.innerHTML = `<div class="row"><div><label class="lbl">Username</label><input class="in" id="iu" value="ruka.tools" maxlength="30"></div></div>
  <label class="lbl">Teks</label><textarea class="ta" id="it" maxlength="300">Hidup itu singkat, bikin tools sendiri aja.</textarea>
  <span class="lbl">Gradasi</span><div class="swatches" data-sw></div><span class="lbl">Foto profil (opsional)</span><div data-d></div>${outBlock()}`;
  $('.out', el).hidden = false; const cv = bindOut(el, 'quote-ig');
  const draw = debounce(() => {
    const W = 1080, H = 1920, ctx = cv.getContext('2d'); cv.width = W; cv.height = H;
    const g = ctx.createLinearGradient(0, 0, W, H); G[st.grad].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const dark = st.grad === 2; const fg = dark ? '#fff' : '#111';
    const ar = 54, ax = 90, ay = 120; ctx.save(); ctx.beginPath(); ctx.arc(ax + ar, ay + ar, ar, 0, 7); ctx.clip();
    if (st.avatar) ctx.drawImage(st.avatar, ax, ay, ar * 2, ar * 2); else { ctx.fillStyle = '#fff'; ctx.fillRect(ax, ay, ar * 2, ar * 2); ctx.fillStyle = '#111'; ctx.font = '700 56px Arial'; ctx.textAlign = 'center'; ctx.fillText((($('#iu', el).value || 'r')[0] || 'r').toUpperCase(), ax + ar, ay + ar + 20); }
    ctx.restore(); ctx.textAlign = 'left'; ctx.fillStyle = fg; ctx.font = '700 44px Arial,sans-serif'; ctx.fillText($('#iu', el).value, ax + ar * 2 + 24, ay + ar + 14);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 8; roundRect(ctx, 80, 560, 920, 800, 36); ctx.fill(); ctx.stroke();
    const { size, lines } = fitBrat(ctx, $('#it', el).value || ' ', 800, 680, { lo: 30, hi: 90, gap: .3, font: s => `700 ${s}px "Space Grotesk",Arial,sans-serif` });
    ctx.fillStyle = '#111'; ctx.textBaseline = 'top'; const lh = size * 1.3; let y = 560 + (800 - lines.length * lh) / 2;
    lines.forEach(l => { ctx.fillText(l, 140, y); y += lh; });
    ctx.textBaseline = 'alphabetic'; ctx.fillStyle = fg; ctx.font = '700 30px "Space Mono",monospace'; ctx.textAlign = 'center'; ctx.fillText('dibuat dengan Ruka Tools', W / 2, H - 120); ctx.textAlign = 'left';
  });
  const sw = $('[data-sw]', el);
  G.forEach((c, i) => { const b = document.createElement('button'); b.className = 'sw' + (i ? '' : ' on'); b.style.background = `linear-gradient(135deg,${c.join(',')})`; b.onclick = () => { st.grad = i; $$('.sw', sw).forEach(x => x.classList.toggle('on', x === b)); draw(); }; sw.append(b); });
  $('[data-d]', el).append(dropzone({ label: 'Pilih Foto', hint: 'opsional', onFile: async f => { st.avatar = await fileToImg(f); draw(); } }));
  $$('input[type=text],input:not([type]),textarea', el).forEach(i => i.oninput = draw); document.fonts?.ready.then(draw); draw();
}

export const canvasTools = [
  { id: 'brat', name: 'Brat Generator', desc: 'Gambar teks gaya brat: hijau, putih, hitam + blur', cat: 'generator', icon: 'type', hot: true, mount: mountBrat, tag: 'Image Generator' },
  { id: 'brat3', name: 'Brat 3 Stack', desc: 'Tiga baris teks bertingkat ala brat remix', cat: 'generator', icon: 'list', hot: true, mount: mountBrat3, tag: 'Image Generator' },
  { id: 'bratvid', name: 'Brat Video', desc: 'Teks muncul kata demi kata jadi video MP4/WebM', cat: 'generator', icon: 'film', hot: true, mount: mountBratVid, tag: 'Video Generator' },
  { id: 'quote-chat', name: 'Quote Chat', desc: 'Bubble chat gaya WhatsApp / iOS jadi gambar', cat: 'generator', icon: 'chat2', mount: mountQuoteChat, tag: 'Quote Maker' },
  { id: 'quote-card', name: 'Quote Anime', desc: 'Kartu quote neo brutal dengan nama tokoh', cat: 'generator', icon: 'quote', mount: mountQuoteCard, tag: 'Quote Maker' },
  { id: 'quote-ig', name: 'Quote IG Story', desc: 'Story 9:16 dengan username dan gradasi', cat: 'generator', icon: 'instagram', mount: mountQuoteIG, tag: 'Quote Maker' },
];
