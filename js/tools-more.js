// Tools tambahan: Pinterest, Saham IDX, Cari Gambar Terbalik, Komik, Novel, Drama, Prompt AI, Cek Volume Audio.
import { $, $$, esc, toast, copyText, download, status, fmtBytes, api, sheet, dropzone } from './ui.js';
import { icon } from './icons.js';
import { uploadImage } from './cloud.js';

const hub = (a, query = {}) => api('hub', { query: { a, ...query } }).then(j => j.data);
const safeUrl = u => { try { const p = new URL(u); return /^https?:$/.test(p.protocol) ? p.href : ''; } catch { return ''; } };
const seg = (options, value, onChange) => {
  const d = document.createElement('div'); d.className = 'seg';
  d.innerHTML = options.map(([v, l]) => `<button type="button" data-v="${v}" class="${v == value ? 'on' : ''}">${esc(l)}</button>`).join('');
  d.onclick = e => { const b = e.target.closest('button'); if (!b) return; $$('button', d).forEach(x => x.classList.toggle('on', x === b)); onChange(b.dataset.v); };
  return d;
};
const busy = (btn, on) => { btn.disabled = on; };
const loading = (t = 'Memuat…') => `<span class="spin"></span> ${t}`;
const idr = n => Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });
const short = n => n >= 1e12 ? (n / 1e12).toFixed(1) + ' T' : n >= 1e9 ? (n / 1e9).toFixed(1) + ' M' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' jt' : idr(n);

async function saveUrl(url, name) {
  try { const r = await fetch(url); if (!r.ok) throw 0; download(await r.blob(), name); }
  catch { window.open(url, '_blank', 'noopener'); toast('Dibuka di tab baru — tahan untuk menyimpan'); }
}
const tiles = items => `<div class="tiles">${items.map((x, i) => `<button type="button" class="tile" data-i="${i}">${x.image ? `<img src="${esc(safeUrl(x.image))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<b>${esc(x.title)}</b><small>${esc(x.sub || '')}</small></button>`).join('')}</div>`;

/* ================= Pinterest ================= */
function mountPin(el) {
  let type = 'all', bm = '', q = '', pins = [];
  el.innerHTML = `<label class="lbl">Kata kunci atau link pin</label><input class="in" id="q" placeholder="mis. aesthetic wallpaper atau https://pin.it/…" autocapitalize="none">
  <span class="lbl">Jenis</span><div data-t></div><div class="actions"><button class="btn" id="go">${icon('search')} Cari</button></div><div class="status" hidden></div>
  <div class="pgrid"></div><div class="actions" id="more" hidden><button class="btn white" id="mb">Muat lagi</button></div>`;
  $('[data-t]', el).append(seg([['all', 'Semua'], ['image', 'Gambar'], ['video', 'Video']], type, v => type = v));
  const stt = $('.status', el), grid = $('.pgrid', el);
  const show = p => sheet(`<h2 style="margin:0 0 12px;font-size:20px">${esc(p.title || 'Pin ' + p.id)}</h2>
    ${p.format === 'mp4' ? `<video class="preview" controls playsinline preload="metadata" poster="${esc(safeUrl(p.thumb))}" src="${esc(safeUrl(p.download))}"></video>` : `<img class="preview" src="${esc(safeUrl(p.image || p.thumb))}" alt="" referrerpolicy="no-referrer">`}
    <p style="font-size:13px;margin:10px 0">${esc(p.description || '')}</p>${p.w ? `<small style="color:var(--muted);font:11px var(--mono);display:block">${p.w}×${p.h}px · ${esc(p.format)}${p.pinner ? ' · @' + esc(p.pinner) : ''}</small>` : ''}
    <div class="actions"><button class="btn" id="dl">${icon('download')} Unduh</button>${p.url ? `<a class="btn white" href="${esc(p.url)}" target="_blank" rel="noopener">${icon('link')} Pinterest</a>` : ''}</div>
    ${p.format === 'hls' ? '<p class="status">Video ini hanya tersedia sebagai HLS (.m3u8); gunakan pemutar yang mendukung.</p>' : ''}`,
  r => { $('#dl', r).onclick = () => saveUrl(p.format === 'image' ? (p.image || p.download) : p.download, `pinterest-${p.id}.${p.format === 'mp4' ? 'mp4' : 'jpg'}`); });
  const run = async more => {
    const v = $('#q', el).value.trim(); if (!v) return toast('Isi dulu');
    const go = $('#go', el); busy(go, true); status(stt, loading('Mengambil…'));
    try {
      if (/pin\.it\/|pinterest\.[a-z.]+\/pin\/|^\d{8,}$/i.test(v)) { const d = await hub('pin_detail', { id: v }); status(stt, ''); show(d.pin); return; }
      if (!more) { q = v; bm = ''; pins = []; grid.innerHTML = ''; }
      const d = await hub('pin_search', { q, type, bm }); bm = d.next; pins.push(...d.pins);
      grid.insertAdjacentHTML('beforeend', d.pins.map((p, i) => `<button type="button" class="ptile" data-i="${pins.length - d.pins.length + i}"><img src="${esc(safeUrl(p.thumb))}" alt="" loading="lazy" referrerpolicy="no-referrer">${p.type === 'video' ? '<span class="pbadge">▶ VIDEO</span>' : ''}</button>`).join(''));
      status(stt, `${pins.length} pin dimuat. Ketuk untuk membuka & mengunduh.`, 'ok'); $('#more', el).hidden = !bm;
    } catch (e) { status(stt, esc(e.message), 'err'); } finally { busy(go, false); }
  };
  grid.onclick = e => { const b = e.target.closest('.ptile'); if (b) show(pins[+b.dataset.i]); };
  $('#go', el).onclick = () => run(false); $('#mb', el).onclick = () => run(true); $('#q', el).onkeydown = e => { if (e.key === 'Enter') run(false); };
}

/* ================= Saham IDX ================= */
const upc = v => v > 0 ? '#0a9a4b' : v < 0 ? '#e0243a' : 'inherit';
const sgn = v => (v > 0 ? '+' : '') + idr(v);
function spark(vals, w = 300, h = 70) {
  if (!vals || vals.length < 2) return '';
  const mn = Math.min(...vals), mx = Math.max(...vals), sp = mx - mn || 1; const up = vals[vals.length - 1] >= vals[0];
  const d = vals.map((v, i) => `${i ? 'L' : 'M'}${(i / (vals.length - 1) * w).toFixed(1)},${(h - 4 - (v - mn) / sp * (h - 8)).toFixed(1)}`).join('');
  const c = up ? '#0a9a4b' : '#e0243a';
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%;height:${h}px;display:block"><path d="${d}L${w},${h}L0,${h}Z" fill="${c}" opacity=".15"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}
function mountIdx(el) {
  let tab = 'pasar', range = '1mo', kind = 'gainers';
  el.innerHTML = `<div data-tab></div><div id="pane" style="margin-top:16px"></div>`;
  const pane = $('#pane', el);
  $('[data-tab]', el).append(seg([['pasar', 'Pasar'], ['saham', 'Cari Saham']], tab, v => { tab = v; draw(); }));
  const stockRow = x => `<button type="button" class="res" data-c="${esc(x.code)}" style="width:100%;text-align:left;cursor:pointer"><div style="flex:1"><b>${esc(x.code)}</b><small>${esc(x.name || '')}</small></div><div style="text-align:right"><b>${x.price ? idr(x.price) : ''}</b><small style="color:${upc(x.pct)}">${x.pct != null ? sgn(x.pct) + '%' : ''}${x.sector ? esc(x.sector) : ''}</small></div></button>`;
  const bindRows = box => $$('[data-c]', box).forEach(b => b.onclick = () => { tab = 'saham'; $$('[data-tab] button', el).forEach(x => x.classList.toggle('on', x.dataset.v === 'saham')); draw(b.dataset.c); });
  async function pasar() {
    pane.innerHTML = `<div class="status" id="s">${loading('Memuat indeks…')}</div><div id="ix"></div><span class="lbl">Daftar saham</span><div id="kd"></div><div id="tl"></div>
    <p class="status" style="margin-top:14px">Data Yahoo Finance, tertunda ±10 menit. Bukan rekomendasi investasi.</p>`;
    $('#kd', pane).append(seg([['gainers', 'Naik'], ['losers', 'Turun'], ['volume', 'Volume'], ['marketcap', 'Kapitalisasi']], kind, v => { kind = v; top(); }));
    hub('idx_indices').then(d => { $('#s', pane).hidden = true; $('#ix', pane).innerHTML = d.items.map(x => `<div class="res" style="margin-bottom:10px;flex-direction:column;align-items:stretch"><div style="display:flex;justify-content:space-between;gap:10px"><div><b>${esc(x.name)}</b><small>${esc(x.symbol)}</small></div><div style="text-align:right"><b>${x.error ? '—' : idr(x.price)}</b>${x.error ? '' : `<small style="color:${upc(x.pct)}">${sgn(x.change)} (${sgn(x.pct)}%)</small>`}</div></div>${x.spark?.length > 2 ? spark(x.spark, 300, 44) : ''}</div>`).join(''); })
      .catch(e => status($('#s', pane), esc(e.message), 'err'));
    top();
    async function top() { const tl = $('#tl', pane); tl.innerHTML = `<p class="status">${loading()}</p>`; try { const d = await hub('idx_top', { kind }); tl.innerHTML = `<div class="res-list">${d.items.map(x => stockRow({ ...x, sector: '' })).join('')}</div>`; bindRows(tl); } catch (e) { tl.innerHTML = `<p class="status err">${esc(e.message)}</p>`; } }
  }
  function saham(code) {
    pane.innerHTML = `<label class="lbl">Kode atau nama saham</label><input class="in" id="q" placeholder="mis. BBCA, TLKM, atau bank" autocapitalize="characters" value="${esc(code || '')}">
    <div class="actions"><button class="btn" id="go">${icon('search')} Cek</button></div><div class="chips" style="margin-top:10px">${['IHSG', 'BBCA', 'BBRI', 'BMRI', 'TLKM', 'GOTO', 'ASII'].map(c => `<button class="chipb" data-q="${c}" type="button">${c}</button>`).join('')}</div><div class="status" hidden></div><div id="res"></div>`;
    const stt = $('.status', pane), out = $('#res', pane);
    const stock = async c => {
      status(stt, loading('Mengambil data…')); out.innerHTML = '';
      try {
        const d = await hub('idx_stock', { s: c, range }), q = d.quote; status(stt, '');
        out.innerHTML = `<div class="card" style="margin-top:16px;box-shadow:none"><small style="color:var(--muted);font:11px var(--mono);display:block">${esc(q.symbol)}</small><h2 style="margin:2px 0 4px">${esc(q.name)}</h2><div style="font:800 28px var(--mono)">${idr(q.price)} <small style="font-size:13px">${esc(q.currency)}</small></div><div style="color:${upc(q.change)};font-weight:700">${sgn(q.change)} (${sgn(q.pct)}%)</div>
        <div style="margin-top:12px">${spark(d.pts.map(p => p[1]))}</div><div id="rg"></div>
        <div style="color:${upc(d.perf.pct)};font:700 12px var(--mono);margin:8px 0">Periode ${esc(range)}: ${sgn(d.perf.pct)}%</div>
        <div class="kv"><div>Buka/Tutup lalu</div><div>${idr(q.prev)}</div><div>Tertinggi hari</div><div>${idr(q.high)}</div><div>Terendah hari</div><div>${idr(q.low)}</div><div>Volume</div><div>${short(q.vol)}</div><div>52 mgg tinggi</div><div>${idr(q.hi52)}</div><div>52 mgg rendah</div><div>${idr(q.lo52)}</div></div></div>`;
        $('#rg', out).append(seg([['1d', '1H'], ['5d', '5H'], ['1mo', '1B'], ['6mo', '6B'], ['1y', '1T'], ['5y', '5T']], range, v => { range = v; stock(c); }));
      } catch (e) { status(stt, esc(e.message), 'err'); }
    };
    const go = async () => {
      const v = $('#q', pane).value.trim(); if (!v) return;
      if (/^[A-Za-z0-9^.]{2,8}$/.test(v)) return stock(v);
      status(stt, loading('Mencari…')); out.innerHTML = '';
      try { const d = await hub('idx_search', { q: v }); status(stt, `${d.items.length} saham ditemukan.`, 'ok'); out.innerHTML = `<div class="res-list">${d.items.map(stockRow).join('')}</div>`; $$('[data-c]', out).forEach(b => b.onclick = () => { $('#q', pane).value = b.dataset.c; stock(b.dataset.c); }); }
      catch (e) { status(stt, esc(e.message), 'err'); }
    };
    $('#go', pane).onclick = go; $('#q', pane).onkeydown = e => { if (e.key === 'Enter') go(); };
    $$('[data-q]', pane).forEach(b => b.onclick = () => { $('#q', pane).value = b.dataset.q; stock(b.dataset.q); });
    if (code) stock(code);
  }
  function draw(code) { if (tab === 'pasar') pasar(); else saham(code); }
  draw();
}

/* ================= Cari Gambar Terbalik (Google Lens dkk) ================= */
function mountLens(el) {
  el.innerHTML = `<div data-d></div><label class="lbl">…atau tempel link gambar</label><input class="in" id="u" type="url" placeholder="https://contoh.com/foto.jpg">
  <div class="actions"><button class="btn" id="go">${icon('search')} Cari</button></div><div class="status" hidden></div><div id="res"></div>
  <p class="status" style="margin-top:14px">Gambar diunggah ke Cloudinary milikmu (butuh login) lalu dicari di mesin pencari gambar. Mesin yang dipakai membuka halaman hasilnya di tab baru.</p>`;
  const stt = $('.status', el), res = $('#res', el);
  const show = url => {
    const e = encodeURIComponent(url);
    const eng = [['Google Lens', `https://lens.google.com/uploadbyurl?url=${e}`, 'btn'], ['Bing Visual', `https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:${e}`, 'btn cyan'], ['Yandex', `https://yandex.com/images/search?rpt=imageview&url=${e}`, 'btn purple'], ['TinEye', `https://tineye.com/search?url=${e}`, 'btn white']];
    res.innerHTML = `<img class="preview" src="${esc(url)}" alt="" style="max-height:220px;margin-top:16px;object-fit:contain"><div class="actions">${eng.map(([n, h, c]) => `<a class="${c}" href="${esc(h)}" target="_blank" rel="noopener">${esc(n)} ↗</a>`).join('')}</div>`;
    status(stt, 'Pilih mesin pencari di bawah.', 'ok');
  };
  $('[data-d]', el).append(dropzone({ label: 'Pilih Gambar', hint: 'JPG · PNG · WEBP — maks. 8MB', onFile: async f => {
    status(stt, loading('Mengunggah gambar…')); res.innerHTML = '';
    try { show(await uploadImage(f)); } catch (e) { status(stt, esc(e.message), 'err'); }
  } }));
  $('#go', el).onclick = () => { const u = safeUrl($('#u', el).value.trim()); if (!u) return status(stt, 'Link gambar tidak valid.', 'err'); show(u); };
}

/* ================= Komik ================= */
function mountKomik(el) {
  let tab = 'popular', home = null, items = [];
  el.innerHTML = `<div data-t></div><div id="sq" hidden style="margin-top:14px"><input class="in" id="q" placeholder="Cari judul komik…"><div class="actions"><button class="btn" id="go">${icon('search')} Cari</button></div></div><div class="status" hidden></div><div id="list"></div>`;
  const stt = $('.status', el), list = $('#list', el);
  const draw = arr => { items = arr; list.innerHTML = tiles(arr); };
  const detail = async x => {
    const close = sheet(`<p class="status">${loading('Memuat detail…')}</p>`);
    try {
      const d = await hub('komik_detail', { slug: x.slug });
      const r = $('#sheet-root');
      r.querySelector('.sheet').innerHTML = `<button class="ibtn sq pink x" aria-label="Tutup">${icon('x')}</button><div style="display:flex;gap:12px"><img src="${esc(safeUrl(d.image))}" alt="" referrerpolicy="no-referrer" style="width:96px;height:132px;object-fit:cover;border:var(--bw) solid var(--ink);border-radius:12px"><div style="min-width:0"><h2 style="margin:0 0 6px;font-size:19px">${esc(d.title)}</h2><small style="color:var(--muted);font:11px var(--mono);display:block">${esc((d.genres || []).slice(0, 5).join(', '))}${d.rating ? ' · ★' + esc(d.rating) : ''}</small></div></div>
      <p style="font-size:13px;margin:12px 0">${esc((d.synopsis || '').slice(0, 500))}</p><div class="actions"><a class="btn" href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener">${icon('link')} Buka di Vyntex</a></div>
      <span class="lbl">${d.total} chapter</span><div class="res-list" style="max-height:300px;overflow:auto">${d.chapters.map(c => `<a class="res" href="${esc(safeUrl(c.url))}" target="_blank" rel="noopener"><div><b>${esc(c.title)}</b><small>${esc(c.date)}</small></div></a>`).join('')}</div>`;
      $('.x', r).onclick = close;
    } catch (e) { $('.sheet', $('#sheet-root')).insertAdjacentHTML('beforeend', `<p class="status err">${esc(e.message)}</p>`); }
  };
  list.onclick = e => { const b = e.target.closest('.tile'); if (b) detail(items[+b.dataset.i]); };
  const load = async () => {
    $('#sq', el).hidden = tab !== 'search'; if (tab === 'search') { list.innerHTML = ''; status(stt, ''); return; }
    status(stt, loading()); try { home ||= await hub('komik_home'); status(stt, ''); draw(home[tab]); } catch (e) { status(stt, esc(e.message), 'err'); }
  };
  const search = async () => { const q = $('#q', el).value.trim(); if (!q) return; status(stt, loading('Mencari…')); try { const d = await hub('komik_search', { q }); status(stt, `${d.items.length} komik.`, 'ok'); draw(d.items); } catch (e) { status(stt, esc(e.message), 'err'); list.innerHTML = ''; } };
  $('[data-t]', el).append(seg([['popular', 'Populer'], ['latest', 'Terbaru'], ['search', 'Cari']], tab, v => { tab = v; load(); }));
  $('#go', el).onclick = search; $('#q', el).onkeydown = e => { if (e.key === 'Enter') search(); }; load();
}

/* ================= Novel ================= */
function mountNovel(el) {
  let src = 'sakura', kind = 'popular';
  el.innerHTML = `<div data-s></div><div id="pane" style="margin-top:16px"></div>`;
  const pane = $('#pane', el);
  $('[data-s]', el).append(seg([['sakura', 'Sakura Novel'], ['fizzo', 'Fizzo']], src, v => { src = v; draw(); }));
  function sakura() {
    pane.innerHTML = `<div data-k></div><div id="sq" hidden style="margin-top:14px"><input class="in" id="q" placeholder="Cari judul novel…"><div class="actions"><button class="btn" id="go">${icon('search')} Cari</button></div></div><div class="status" hidden></div><div id="list"></div>`;
    const stt = $('.status', pane), list = $('#list', pane); let items = [];
    const load = async () => {
      $('#sq', pane).hidden = kind !== 'search'; if (kind === 'search' && !$('#q', pane).value.trim()) { list.innerHTML = ''; return; }
      status(stt, loading()); try { const d = await hub('novel_konmik', { kind, q: $('#q', pane).value.trim() }); items = d.items; status(stt, ''); list.innerHTML = items.map(x => { const u = safeUrl(x.url); return `<${u ? 'a href="' + esc(u) + '" target="_blank" rel="noopener"' : 'div'} class="res">${x.image ? `<img src="${esc(safeUrl(x.image))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<div><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></div></${u ? 'a' : 'div'}>`; }).join(''); list.className = 'res-list'; }
      catch (e) { status(stt, esc(e.message), 'err'); list.innerHTML = ''; }
    };
    $('[data-k]', pane).append(seg([['popular', 'Populer'], ['latest', 'Terbaru'], ['originals', 'Original'], ['search', 'Cari']], kind, v => { kind = v; load(); }));
    $('#go', pane).onclick = load; $('#q', pane).onkeydown = e => { if (e.key === 'Enter') load(); }; load();
  }
  function fizzo() {
    pane.innerHTML = `<label class="lbl">Link share Fizzo / Book ID</label><input class="in" id="u" placeholder="https://www.fizzo.org/page/share/?bid=7334240270306753786" value="7334240270306753786">
    <div class="actions"><button class="btn" id="go">${icon('search')} Ambil Info</button></div><div class="status" hidden></div><div id="res"></div>`;
    const stt = $('.status', pane);
    const go = async () => {
      const id = $('#u', pane).value.trim(); if (!id) return; status(stt, loading()); $('#res', pane).innerHTML = '';
      try {
        const d = await hub('novel_fizzo', { id }); status(stt, '');
        $('#res', pane).innerHTML = `<div style="display:flex;gap:12px;margin-top:16px">${d.cover ? `<img src="${esc(safeUrl(d.cover))}" alt="" referrerpolicy="no-referrer" style="width:96px;height:132px;object-fit:cover;border:var(--bw) solid var(--ink);border-radius:12px">` : ''}<div><h3 style="margin:0 0 4px">${esc(d.title)}</h3><small style="color:var(--muted);font:11px var(--mono);display:block">${esc(d.author)}<br>${esc(d.genres.join(', '))}</small></div></div>
        <p style="font-size:13px;margin:12px 0">${esc(d.synopsis)}</p><div class="actions"><a class="btn" href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener">${icon('link')} Baca di Fizzo</a></div>
        <span class="lbl">Bab awal (preview)</span><div class="kv">${d.chapters.map((c, i) => `<div>${i + 1}</div><div>${esc(c)}</div>`).join('')}</div>`;
      } catch (e) { status(stt, esc(e.message), 'err'); }
    };
    $('#go', pane).onclick = go; $('#u', pane).onkeydown = e => { if (e.key === 'Enter') go(); };
  }
  function draw() { src === 'sakura' ? sakura() : fizzo(); }
  draw();
}

/* ================= Drama (Dracinema + FreeReels) ================= */
let hlsP;
const loadHls = () => hlsP ||= new Promise((res, rej) => { if (window.Hls) return res(window.Hls); const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js'; s.onload = () => res(window.Hls); s.onerror = () => { hlsP = null; rej(new Error('Gagal memuat pemutar')); }; document.head.append(s); });
function mountDrama(el) {
  let src = 'dc', kind = 'terbaru';
  el.innerHTML = `<div data-s></div><div id="pane" style="margin-top:16px"></div>`;
  const pane = $('#pane', el);
  $('[data-s]', el).append(seg([['dc', 'Dracinema'], ['fr', 'FreeReels']], src, v => { src = v; draw(); }));
  function dc() {
    pane.innerHTML = `<div data-k></div><div id="sq" hidden style="margin-top:14px"><input class="in" id="q" placeholder="Cari judul drama…"><div class="actions"><button class="btn" id="go">${icon('search')} Cari</button></div></div><div class="status" hidden></div><div id="list"></div>`;
    const stt = $('.status', pane), list = $('#list', pane);
    const load = async () => {
      $('#sq', pane).hidden = kind !== 'cari'; if (kind === 'cari' && !$('#q', pane).value.trim()) { list.innerHTML = ''; return; }
      status(stt, loading()); try { const d = await hub('drama_dc', { kind, q: $('#q', pane).value.trim() }); status(stt, `${d.items.length} drama. Ketuk untuk menonton di situs resmi.`, 'ok');
        list.className = 'res-list'; list.innerHTML = d.items.map(x => `<a class="res" href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener" style="align-items:flex-start">${x.image ? `<img src="${esc(safeUrl(x.image))}" alt="" loading="lazy" referrerpolicy="no-referrer" style="height:88px">` : ''}<div><b>${esc(x.title)}</b><small>${esc(x.sub)}</small>${x.desc ? `<small style="font-family:inherit;font-size:12px">${esc(x.desc.slice(0, 110))}…</small>` : ''}</div></a>`).join(''); }
      catch (e) { status(stt, esc(e.message), 'err'); list.innerHTML = ''; }
    };
    $('[data-k]', pane).append(seg([['terbaru', 'Terbaru'], ['populer', 'Populer'], ['cari', 'Cari']], kind, v => { kind = v; load(); }));
    $('#go', pane).onclick = load; $('#q', pane).onkeydown = e => { if (e.key === 'Enter') load(); }; load();
  }
  function fr() {
    pane.innerHTML = `<label class="lbl">ID drama atau link share FreeReels</label><input class="in" id="u" placeholder="mis. xuyr3DtXPt" value="xuyr3DtXPt" autocapitalize="none">
    <div class="actions"><button class="btn" id="go">${icon('play')} Muat</button></div><div class="status" hidden></div><div id="res"></div>
    <p class="status" style="margin-top:14px">Hanya episode yang dibuka gratis oleh FreeReels untuk link share yang bisa diputar.</p>`;
    const stt = $('.status', pane), out = $('#res', pane);
    const go = async () => {
      const id = $('#u', pane).value.trim(); if (!id) return; status(stt, loading()); out.innerHTML = '';
      try {
        const d = await hub('drama_fr', { id }); status(stt, '');
        out.innerHTML = `<div style="display:flex;gap:12px;margin-top:16px">${d.cover ? `<img src="${esc(safeUrl(d.cover))}" alt="" referrerpolicy="no-referrer" style="width:96px;height:132px;object-fit:cover;border:var(--bw) solid var(--ink);border-radius:12px">` : ''}<div><h3 style="margin:0 0 4px">${esc(d.title)}</h3><small style="color:var(--muted);font:11px var(--mono);display:block">${d.total} episode${d.tags?.length ? '<br>' + esc(d.tags.slice(0, 4).join(', ')) : ''}</small></div></div>
        <p style="font-size:13px;margin:12px 0">${esc(d.synopsis)}</p><video id="pl" controls playsinline style="width:100%;border:var(--bw) solid var(--ink);border-radius:14px;background:#000;display:none"></video><div id="pst" class="status" hidden></div>
        <span class="lbl">Episode tersedia</span><div class="chips" style="flex-wrap:wrap">${d.episodes.map((e, i) => `<button type="button" class="chipb" data-i="${i}" ${e.stream ? '' : 'disabled title="terkunci"'}>${e.no}${e.stream ? '' : ' 🔒'}</button>`).join('')}</div>
        <div class="actions"><a class="btn white" href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener">${icon('link')} Situs resmi</a></div>`;
        const pl = $('#pl', out), ps = $('#pst', out);
        $$('[data-i]', out).forEach(b => b.onclick = async () => {
          const ep = d.episodes[+b.dataset.i]; pl.style.display = 'block'; status(ps, loading('Memuat video…'));
          try {
            if (pl.canPlayType('application/vnd.apple.mpegurl')) pl.src = ep.stream; else { const Hls = await loadHls(); if (!Hls.isSupported()) throw new Error('Browser tidak mendukung HLS'); pl._h?.destroy(); const h = pl._h = new Hls(); h.loadSource(ep.stream); h.attachMedia(pl); }
            status(ps, `Episode ${ep.no}`, 'ok'); pl.play().catch(() => {}); pl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          } catch (e) { status(ps, esc(e.message), 'err'); }
        });
        if (!d.episodes.some(e => e.stream)) status(stt, 'Tidak ada episode gratis di link share ini.', 'err');
      } catch (e) { status(stt, esc(e.message), 'err'); }
    };
    $('#go', pane).onclick = go; $('#u', pane).onkeydown = e => { if (e.key === 'Enter') go(); };
  }
  function draw() { src === 'dc' ? dc() : fr(); }
  draw();
}

/* ================= Inspirasi Prompt AI (Creen) ================= */
function mountCreen(el) {
  let kind = 'image', page = 1, items = [];
  el.innerHTML = `<div data-t></div><div class="status" hidden></div><div class="pgrid"></div><div class="actions" id="more" hidden><button class="btn white" id="mb">Muat lagi</button></div>`;
  const stt = $('.status', el), grid = $('.pgrid', el);
  const show = x => sheet(`<h2 style="margin:0 0 12px;font-size:19px">${esc(x.title || 'Inspirasi')}</h2>${x.video ? `<video class="preview" controls playsinline loop muted autoplay poster="${esc(safeUrl(x.image))}" src="${esc(safeUrl(x.video))}"></video>` : `<img class="preview" src="${esc(safeUrl(x.image))}" alt="" referrerpolicy="no-referrer">`}
    ${x.model ? `<small style="color:var(--muted);font:11px var(--mono);display:block">Model: ${esc(x.model)}</small>` : ''}<label class="lbl">Prompt</label><textarea class="ta" readonly style="min-height:130px">${esc(x.prompt || '(tidak ada prompt)')}</textarea><div class="actions"><button class="btn purple" id="cp">${icon('copy')} Salin Prompt</button></div>`,
  r => { $('#cp', r).onclick = () => x.prompt && copyText(x.prompt); });
  const load = async more => {
    if (!more) { page = 1; items = []; grid.innerHTML = ''; } status(stt, loading());
    try {
      const d = await hub('creen', { kind, page }); const base = items.length; items.push(...d.items);
      grid.insertAdjacentHTML('beforeend', d.items.map((x, i) => `<button type="button" class="ptile" data-i="${base + i}"><img src="${esc(safeUrl(x.image))}" alt="" loading="lazy" referrerpolicy="no-referrer">${x.video ? '<span class="pbadge">▶</span>' : ''}</button>`).join(''));
      status(stt, `${items.length} inspirasi. Ketuk untuk melihat prompt.`, 'ok'); $('#more', el).hidden = false; page++;
    } catch (e) { status(stt, esc(e.message), 'err'); $('#more', el).hidden = true; }
  };
  grid.onclick = e => { const b = e.target.closest('.ptile'); if (b) show(items[+b.dataset.i]); };
  $('[data-t]', el).append(seg([['image', 'Gambar'], ['video', 'Video'], ['trending', 'Trending']], kind, v => { kind = v; load(false); }));
  $('#mb', el).onclick = () => load(true); load(false);
}

/* ================= Cek Volume Audio (diadaptasi dari detector stiker audio) ================= */
function mountAudioCek(el) {
  el.innerHTML = `<div data-d></div><label class="lbl">Batas volume rata-rata: <b id="tv">-12</b> dB</label><input type="range" id="th" min="-40" max="0" value="-12" style="width:100%">
  <div class="status" hidden></div><div id="res"></div><p class="status" style="margin-top:14px">Dianalisis langsung di browser — file tidak diunggah. Mendukung audio, juga video (diambil suaranya). Rumus sama dengan ffmpeg <i>volumedetect</i>.</p>`;
  const stt = $('.status', el), res = $('#res', el); let last = null;
  const th = () => +$('#th', el).value;
  const render = () => {
    if (!last) return; const { r, name, size } = last; const over = r.mean > th();
    res.innerHTML = `<canvas id="wf" width="600" height="110" style="width:100%;height:80px;margin-top:16px;border:var(--bw) solid var(--ink);border-radius:12px;background:var(--surface)"></canvas>
    <div class="kv" style="margin-top:14px"><div>File</div><div>${esc(name)} · ${fmtBytes(size)}</div><div>Durasi</div><div>${r.dur.toFixed(1)} detik</div><div>Sample rate</div><div>${r.sr} Hz · ${r.ch} kanal</div><div>Volume rata-rata</div><div><b>${r.mean.toFixed(1)} dB</b></div><div>Volume puncak</div><div>${r.peak.toFixed(1)} dB</div></div>
    <div class="status ${over ? 'err' : 'ok'}" style="margin-top:14px">${over ? `⚠️ Melebihi batas wajar (${r.mean.toFixed(1)} dB &gt; ${th()} dB).` : `✅ Masih dalam batas wajar (${r.mean.toFixed(1)} dB ≤ ${th()} dB).`}</div>`;
    const c = $('#wf', res), x = c.getContext('2d'); x.fillStyle = '#8a5cff'; const n = r.wave.length;
    r.wave.forEach((v, i) => { const h = Math.max(2, v * 100); x.fillRect(i / n * 600, 55 - h / 2, 600 / n - 1, h); });
  };
  $('#th', el).oninput = e => { $('#tv', el).textContent = e.target.value; render(); };
  $('[data-d]', el).append(dropzone({ accept: 'audio/*,video/*', label: 'Pilih Audio / Video', hint: 'MP3 · WAV · M4A · OGG · MP4', onFile: async f => {
    if (f.size > 60 * 1048576) return status(stt, 'Ukuran maksimal 60 MB.', 'err');
    status(stt, loading('Menganalisis…')); res.innerHTML = '';
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext; const ctx = new Ctx();
      const ab = await f.arrayBuffer();
      const buf = await new Promise((ok, no) => { const p = ctx.decodeAudioData(ab, ok, no); p?.then?.(ok, no); });
      let sum = 0, peak = 0, cnt = 0; const chs = []; for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
      const bins = 120, wave = new Array(bins).fill(0), per = Math.ceil(buf.length / bins);
      for (const d of chs) for (let i = 0; i < d.length; i++) { const v = d[i]; sum += v * v; const a = Math.abs(v); if (a > peak) peak = a; const b = (i / per) | 0; if (a > wave[b]) wave[b] = a; }
      cnt = buf.length * chs.length; ctx.close?.();
      last = { name: f.name, size: f.size, r: { dur: buf.duration, sr: buf.sampleRate, ch: buf.numberOfChannels, mean: 10 * Math.log10(sum / cnt || 1e-12), peak: 20 * Math.log10(peak || 1e-12), wave } };
      status(stt, ''); render();
    } catch { status(stt, 'Gagal membaca audio. Pastikan file berisi suara dan formatnya didukung browser.', 'err'); }
  } }));
}


/* ================= penampil data generik (hasil API dengan skema fleksibel) ================= */
const isImg = v => /^https?:\/\/\S+\.(?:jpe?g|png|webp|gif)(?:\?\S*)?$/i.test(v) || /^data:image\//.test(v);
const isMedia = v => /^https?:\/\/\S+\.(?:mp4|mp3|m4a|webm)(?:\?\S*)?$/i.test(v);
function mediaLinks(o, out = [], key = '') {
  if (typeof o === 'string') { if (/^https?:\/\//i.test(o) && (isMedia(o) || /video|audio|music|nowm|hd|download|play/i.test(key))) out.push([key || 'file', o]); }
  else if (Array.isArray(o)) o.slice(0, 20).forEach((x, i) => mediaLinks(x, out, key || String(i)));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) mediaLinks(v, out, k);
  return out;
}
function tree(o, depth = 0) {
  if (o == null || o === '') return '<span style="opacity:.5">—</span>';
  if (typeof o === 'string') { if (isImg(o)) return `<img src="${esc(o.startsWith('data:') ? o : safeUrl(o))}" alt="" loading="lazy" referrerpolicy="no-referrer" style="max-width:140px;max-height:140px;border:2px solid var(--ink);border-radius:10px;display:block">`; const u = safeUrl(o); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener" style="word-break:break-all">${esc(o.length > 70 ? o.slice(0, 70) + '…' : o)}</a>` : esc(o); }
  if (typeof o !== 'object') return esc(String(o));
  if (depth > 3) return esc(JSON.stringify(o).slice(0, 120));
  const rows = Array.isArray(o) ? o.slice(0, 25).map((v, i) => [i + 1, v]) : Object.entries(o).slice(0, 60);
  if (!rows.length) return '<span style="opacity:.5">kosong</span>';
  return `<div class="kv" style="${depth ? 'box-shadow:none' : ''}">${rows.map(([k, v]) => `<div>${esc(k)}</div><div>${tree(v, depth + 1)}</div>`).join('')}</div>`;
}
const showResult = (box, data) => {
  const links = mediaLinks(data); const seen = new Set();
  const btns = links.filter(([, u]) => !seen.has(u) && seen.add(u)).slice(0, 6).map(([k, u]) => `<a class="btn purple" href="${esc(safeUrl(u))}" target="_blank" rel="noopener">${icon('download')} ${esc(String(k).slice(0, 14))}</a>`).join('');
  box.innerHTML = `${btns ? `<div class="actions">${btns}</div>` : ''}<div style="margin-top:16px">${tree(data)}</div>`;
};

/* ================= Katalog Anime (Oploverz) ================= */
function mountAnime(el) {
  let tab = 'latest', cache = {}, items = [];
  el.innerHTML = `<div data-t></div><div id="sq" hidden style="margin-top:14px"><input class="in" id="q" placeholder="Cari judul anime…"><div class="actions"><button class="btn" id="go">${icon('search')} Cari</button></div></div><div class="status" hidden></div><div id="list"></div>
  <p class="status" style="margin-top:14px">Katalog dari Oploverz. Menonton & mengunduh dilakukan langsung di situs sumbernya.</p>`;
  const stt = $('.status', el), list = $('#list', el);
  const draw = arr => { items = arr; list.innerHTML = tiles(arr); };
  const detail = async x => {
    const close = sheet(`<p class="status">${loading('Memuat detail…')}</p>`);
    try {
      const d = await hub('anime_series', { slug: x.slug }); const r = $('#sheet-root');
      r.querySelector('.sheet').innerHTML = `<button class="ibtn sq pink x" aria-label="Tutup">${icon('x')}</button><div style="display:flex;gap:12px"><img src="${esc(safeUrl(d.image))}" alt="" referrerpolicy="no-referrer" style="width:96px;height:132px;object-fit:cover;border:var(--bw) solid var(--ink);border-radius:12px"><div style="min-width:0"><h2 style="margin:0 0 6px;font-size:19px">${esc(d.title)}</h2><small style="color:var(--muted);font:11px var(--mono);display:block">${esc([d.type, d.status, d.studio].filter(Boolean).join(' · '))}<br>${esc(d.genres.slice(0, 5).join(', '))}</small></div></div>
      <p style="font-size:13px;margin:12px 0">${esc(d.description.slice(0, 450))}</p><div class="actions"><a class="btn" href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener">${icon('link')} Buka di Oploverz</a></div>
      <span class="lbl">${d.episodes.length} episode</span><div class="chips" style="flex-wrap:wrap;gap:8px;max-height:260px;overflow:auto">${d.episodes.map(e => `<a class="chipb" href="${esc(safeUrl(e.url))}" target="_blank" rel="noopener">${e.n}</a>`).join('')}</div>`;
      $('.x', r).onclick = close;
    } catch (e) { $('#sheet-root .sheet').insertAdjacentHTML('beforeend', `<p class="status err">${esc(e.message)}</p>`); }
  };
  list.onclick = e => { const b = e.target.closest('.tile'); if (b) detail(items[+b.dataset.i]); };
  const load = async () => {
    $('#sq', el).hidden = tab !== 'search'; if (tab === 'search') { list.innerHTML = ''; status(stt, ''); return; }
    status(stt, loading()); try { cache.latest ||= (await hub('anime_latest')).items; status(stt, ''); draw(cache.latest); } catch (e) { status(stt, esc(e.message), 'err'); list.innerHTML = ''; }
  };
  const search = async () => { const q = $('#q', el).value.trim(); if (!q) return; status(stt, loading('Mencari…')); try { const d = await hub('anime_search', { q }); status(stt, `${d.items.length} anime.`, 'ok'); draw(d.items); } catch (e) { status(stt, esc(e.message), 'err'); list.innerHTML = ''; } };
  $('[data-t]', el).append(seg([['latest', 'Episode Terbaru'], ['search', 'Cari']], tab, v => { tab = v; load(); }));
  $('#go', el).onclick = search; $('#q', el).onkeydown = e => { if (e.key === 'Enter') search(); }; load();
}

/* ================= Email Sementara ================= */
function mountTempMail(el) {
  let email = store_get('tm', ''), timer = null;
  el.innerHTML = `<div class="actions" style="margin-top:0"><button class="btn" id="nw">${icon('plus')} Buat Email Baru</button></div><div class="status" hidden></div><div id="box"></div>
  <p class="status" style="margin-top:14px">Dipakai untuk mendaftar layanan tanpa membuka email asli. Jangan dipakai untuk akun penting — siapa pun yang tahu alamatnya bisa membaca kotak masuknya.</p>`;
  const stt = $('.status', el), box = $('#box', el);
  const inbox = async manual => {
    const L = $('#ib', box); if (!L) return; if (manual) L.innerHTML = `<p class="status">${loading('Memeriksa kotak masuk…')}</p>`;
    try { const d = await hub('jay_tempinbox', { email }); const arr = Array.isArray(d) ? d : d.inbox || d.messages || d.emails || []; L.innerHTML = arr.length ? tree(arr) : '<p class="status">Belum ada email masuk. Diperiksa otomatis tiap 12 detik.</p>'; }
    catch (e) { L.innerHTML = `<p class="status err">${esc(e.message)}</p>`; }
  };
  const draw = () => {
    clearInterval(timer); if (!email) { box.innerHTML = ''; return; }
    box.innerHTML = `<label class="lbl">Alamat email kamu</label><div style="display:flex;gap:10px"><input class="in" readonly value="${esc(email)}" id="em"><button class="btn purple" id="cp" type="button">${icon('copy')}</button></div>
    <div class="actions"><button class="btn cyan" id="rf">${icon('refresh')} Periksa Inbox</button></div><span class="lbl">Kotak masuk</span><div id="ib"></div>`;
    $('#cp', box).onclick = () => copyText(email); $('#rf', box).onclick = () => inbox(true); inbox(true);
    timer = setInterval(() => { if (!document.body.contains(box)) return clearInterval(timer); inbox(false); }, 12000);
  };
  $('#nw', el).onclick = async () => {
    const b = $('#nw', el); b.disabled = true; status(stt, loading('Membuat email…'));
    try { const d = await hub('jay_tempnew'); const e = typeof d === 'string' ? d : d.email || d.address || d.mail || ''; if (!e) throw new Error('Server tidak mengembalikan alamat email.'); email = e; store_set('tm', e); status(stt, ''); draw(); }
    catch (e) { status(stt, esc(e.message), 'err'); } finally { b.disabled = false; }
  };
  draw();
}
const store_get = (k, d) => { try { const v = localStorage.getItem('ruka:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const store_set = (k, v) => { try { localStorage.setItem('ruka:' + k, JSON.stringify(v)); } catch { /* abaikan */ } };

/* ================= Cek Akun Game ================= */
function mountGame(el) {
  let g = 'ml';
  const F = { ml: `<label class="lbl">User ID</label><input class="in" id="a" inputmode="numeric" placeholder="mis. 1114917746"><label class="lbl">Server ID</label><input class="in" id="b" inputmode="numeric" placeholder="mis. 13486">`, ff: `<label class="lbl">UID Free Fire</label><input class="in" id="a" inputmode="numeric" placeholder="mis. 123456789">`, rb: `<label class="lbl">Username Roblox</label><input class="in" id="a" placeholder="mis. builderman" autocapitalize="none">` };
  el.innerHTML = `<div data-g></div><div id="f" style="margin-top:6px"></div><div class="actions"><button class="btn" id="go">${icon('search')} Cek Akun</button></div><div class="status" hidden></div><div id="res"></div>`;
  const stt = $('.status', el), res = $('#res', el);
  const form = () => { $('#f', el).innerHTML = F[g]; res.innerHTML = ''; status(stt, ''); };
  $('[data-g]', el).append(seg([['ml', 'Mobile Legends'], ['ff', 'Free Fire'], ['rb', 'Roblox']], g, v => { g = v; form(); })); form();
  const go = async () => {
    const a = $('#a', el).value.trim(), b = $('#b', el)?.value.trim(); if (!a) return toast('Isi dulu');
    const btn = $('#go', el); btn.disabled = true; status(stt, loading('Mengambil data…')); res.innerHTML = '';
    try { const d = await hub({ ml: 'jay_ml', ff: 'jay_ff', rb: 'jay_roblox' }[g], g === 'ml' ? { id: a, server: b } : g === 'ff' ? { uid: a } : { u: a }); status(stt, ''); showResult(res, d); }
    catch (e) { status(stt, esc(e.message), 'err'); } finally { btn.disabled = false; }
  };
  $('#go', el).onclick = go;
}

/* ================= TikTok Downloader ================= */
function mountTtdl(el) {
  el.innerHTML = `<label class="lbl">Link video TikTok</label><input class="in" id="u" type="url" placeholder="https://vt.tiktok.com/…">
  <div class="actions"><button class="btn" id="go">${icon('download')} Ambil Video</button></div><div class="status" hidden></div><div id="res"></div>
  <p class="status" style="margin-top:14px">Unduh hanya konten milikmu atau yang diizinkan pembuatnya.</p>`;
  const stt = $('.status', el), res = $('#res', el);
  const go = async () => {
    const u = $('#u', el).value.trim(); if (!u) return; const btn = $('#go', el); btn.disabled = true; status(stt, loading('Memproses…')); res.innerHTML = '';
    try { const d = await hub('jay_ttdl', { url: u }); status(stt, 'Selesai. Tombol unduh ada di atas.', 'ok'); showResult(res, d); }
    catch (e) { status(stt, esc(e.message), 'err'); } finally { btn.disabled = false; }
  };
  $('#go', el).onclick = go; $('#u', el).onkeydown = e => { if (e.key === 'Enter') go(); };
}

/* ================= Perjelas Foto (HD) ================= */
function mountHd(el) {
  el.innerHTML = `<div data-d></div><div class="status" hidden></div><div id="res"></div><p class="status" style="margin-top:14px">Foto diunggah ke Cloudinary milikmu, lalu diperjelas oleh server AI. Hasil bisa memakan waktu hingga ±40 detik.</p>`;
  const stt = $('.status', el), res = $('#res', el);
  $('[data-d]', el).append(dropzone({ hint: 'JPG · PNG · WEBP — maks. 8MB', onFile: async f => {
    status(stt, loading('Mengunggah foto…')); res.innerHTML = '';
    try {
      const url = await uploadImage(f); status(stt, loading('Memperjelas foto…'));
      const d = await hub('jay_hd', { url }); const out = d.dataUrl || (typeof d === 'string' ? d : mediaLinks(d)[0]?.[1] || (Object.values(d || {}).find(v => typeof v === 'string' && /^https?:\/\//.test(v))));
      if (!out) throw new Error('Server tidak mengembalikan gambar.');
      status(stt, 'Selesai.', 'ok');
      res.innerHTML = `<img class="preview checker" src="${esc(out.startsWith('data:') ? out : safeUrl(out))}" alt="hasil" style="margin-top:16px"><div class="actions"><button class="btn purple" id="dl">${icon('download')} Unduh</button><a class="btn white" href="${esc(url)}" target="_blank" rel="noopener">Asli ↗</a></div>`;
      $('#dl', res).onclick = () => saveUrl(out, 'hd-' + Date.now() + '.jpg');
    } catch (e) { status(stt, esc(e.message), 'err'); }
  } }));
}

export const moreTools = [
  { id: 'pinterest', name: 'Pinterest Downloader', desc: 'Cari pin, unduh gambar & video Pinterest', cat: 'download', icon: 'image', hot: true, mount: mountPin, tag: 'Downloader', api: true },
  { id: 'idx', name: 'Saham IDX & IHSG', desc: 'Harga, grafik, top naik/turun saham Indonesia', cat: 'info', icon: 'chart', hot: true, mount: mountIdx, tag: 'Finance', api: true },
  { id: 'lens', name: 'Cari Gambar Terbalik', desc: 'Lacak asal gambar lewat Google Lens, Bing, Yandex', cat: 'gambar', icon: 'camera', mount: mountLens, tag: 'Image Search' },
  { id: 'komik', name: 'Baca Komik', desc: 'Komik populer & terbaru, daftar chapter', cat: 'baca', icon: 'book', hot: true, mount: mountKomik, tag: 'Komik', api: true },
  { id: 'novel', name: 'Katalog Novel', desc: 'Sakura Novel & Fizzo: info, sinopsis, bab', cat: 'baca', icon: 'book', mount: mountNovel, tag: 'Novel', api: true },
  { id: 'drama', name: 'Drama Pendek', desc: 'Katalog Dracinema & putar FreeReels', cat: 'baca', icon: 'film', mount: mountDrama, tag: 'Drama', api: true },
  { id: 'creen', name: 'Inspirasi Prompt AI', desc: 'Galeri gambar/video AI lengkap dengan prompt', cat: 'utilitas', icon: 'wand', mount: mountCreen, tag: 'AI Prompt', api: true },
  { id: 'anime', name: 'Katalog Anime', desc: 'Episode terbaru, cari anime, daftar episode', cat: 'baca', icon: 'film', hot: true, mount: mountAnime, tag: 'Anime', api: true },
  { id: 'tempmail', name: 'Email Sementara', desc: 'Email sekali pakai + kotak masuk otomatis', cat: 'utilitas', icon: 'send', mount: mountTempMail, tag: 'Temp Mail', api: true },
  { id: 'gamestalk', name: 'Cek Akun Game', desc: 'Cek nickname Mobile Legends, Free Fire, Roblox', cat: 'info', icon: 'gamepad', mount: mountGame, tag: 'Game Info', api: true },
  { id: 'ttdl', name: 'TikTok Downloader', desc: 'Unduh video TikTok tanpa watermark', cat: 'download', icon: 'tiktok', hot: true, mount: mountTtdl, tag: 'Downloader', api: true },
  { id: 'hdfoto', name: 'Perjelas Foto HD', desc: 'Tingkatkan ketajaman & resolusi foto dengan AI', cat: 'gambar', icon: 'wand', mount: mountHd, tag: 'AI Image', api: true },
  { id: 'audiocek', name: 'Cek Volume Audio', desc: 'Ukur volume rata-rata & puncak (dB) suara', cat: 'utilitas', icon: 'mic', mount: mountAudioCek, tag: 'Audio Tool' },
];
