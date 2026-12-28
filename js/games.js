import { $, $$, esc, store, toast } from './ui.js';
import { icon } from './icons.js';

function bestLine(id, label, val, better) {
  const k = 'best:' + id; const cur = store.get(k, null);
  if (cur == null || better(val, cur)) { store.set(k, val); return `🏆 Rekor baru: ${val}`; }
  return `${label}: ${cur}`;
}

function tictactoe(el) {
  let b, over, score = store.get('ttt', { x: 0, o: 0, d: 0 });
  const L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const win = (b, p) => L.find(l => l.every(i => b[i] === p));
  function ai() {
    const free = b.map((v, i) => v ? null : i).filter(v => v != null);
    for (const p of ['O', 'X']) for (const i of free) { const t = [...b]; t[i] = p; if (win(t, p)) return i; }
    if (!b[4]) return 4;
    const c = [0, 2, 6, 8].filter(i => !b[i]); if (c.length) return c[Math.random() * c.length | 0];
    return free[Math.random() * free.length | 0];
  }
  function render(w) {
    el.innerHTML = `<div class="ttt">${b.map((v, i) => `<button data-i="${i}" class="${v ? v.toLowerCase() : ''} ${w?.includes(i) ? 'win' : ''}" aria-label="kotak ${i + 1}">${v || ''}</button>`).join('')}</div>
    <p class="count" id="msg"></p><div class="status">Kamu ❌ ${score.x} · Komputer ⭕ ${score.o} · Seri ${score.d}</div><div class="actions"><button class="btn" id="re">${icon('refresh')} Main Lagi</button></div>`;
    $('#re', el).onclick = reset;
    $$('.ttt button', el).forEach(btn => btn.onclick = () => move(+btn.dataset.i));
  }
  function end(w, msg, key) { over = true; score[key]++; store.set('ttt', score); render(w); $('#msg', el).textContent = msg; }
  function move(i) {
    if (over || b[i]) return; b[i] = 'X';
    let w = win(b, 'X'); if (w) return end(w, 'Kamu menang! 🎉', 'x');
    if (b.every(Boolean)) return end(null, 'Seri.', 'd');
    b[ai()] = 'O'; w = win(b, 'O'); if (w) return end(w, 'Komputer menang 😅', 'o');
    if (b.every(Boolean)) return end(null, 'Seri.', 'd');
    render();
  }
  function reset() { b = Array(9).fill(''); over = false; render(); }
  reset();
}

function guess(el) {
  let n, tries;
  const start = () => { n = 1 + (Math.random() * 100 | 0); tries = 0; };
  start();
  el.innerHTML = `<p>Aku memikirkan angka <b>1–100</b>. Tebak!</p><input class="in" id="g" type="number" min="1" max="100" inputmode="numeric" placeholder="Angka tebakanmu">
  <div class="actions"><button class="btn" id="ok">Tebak</button><button class="btn white" id="re">${icon('refresh')} Ulang</button></div><div class="status" id="st">Belum ada tebakan.</div>`;
  const st = $('#st', el);
  const go = () => {
    const v = +$('#g', el).value; if (!v || v < 1 || v > 100) return toast('Masukkan angka 1–100');
    tries++;
    if (v === n) { st.className = 'status ok'; st.textContent = `Benar! ${tries} tebakan. ${bestLine('guess', 'Rekor', tries, (a, b) => a < b)}`; start(); }
    else { st.className = 'status'; st.textContent = `${v < n ? 'Terlalu kecil ⬆️' : 'Terlalu besar ⬇️'} (tebakan ke-${tries})`; }
    $('#g', el).value = ''; $('#g', el).focus();
  };
  $('#ok', el).onclick = go; $('#g', el).onkeydown = e => { if (e.key === 'Enter') go(); };
  $('#re', el).onclick = () => { start(); st.className = 'status'; st.textContent = 'Angka baru dipilih.'; };
}

function memory(el) {
  const E = ['🍏', '🔥', '⭐', '🎮', '🎧', '🚀', '🍕', '🐱'];
  let deck, open, lock, moves, found, note = '';
  function init() { deck = [...E, ...E].sort(() => Math.random() - .5).map(e => ({ e, open: false, done: false })); open = []; lock = false; moves = 0; found = 0; note = ''; draw(); }
  function draw() {
    el.innerHTML = `<div class="status">Langkah: <b>${moves}</b> · Pasangan: <b>${found}/8</b></div><div class="mem">${deck.map((c, i) => `<button data-i="${i}" class="${c.done ? 'done' : c.open ? 'open' : ''}" aria-label="kartu ${i + 1}">${c.done || c.open ? c.e : '?'}</button>`).join('')}</div><div class="actions"><button class="btn" id="re">${icon('refresh')} Acak Ulang</button></div><p class="count">${note}</p>`;
    $('#re', el).onclick = init;
    $$('.mem button', el).forEach(b => b.onclick = () => flip(+b.dataset.i));
  }
  function flip(i) {
    if (lock) return; const c = deck[i]; if (c.done || c.open) return;
    c.open = true; open.push(i); draw();
    if (open.length < 2) return;
    moves++; lock = true; const [a, b] = open;
    setTimeout(() => {
      if (deck[a].e === deck[b].e) { deck[a].done = deck[b].done = true; found++; } else deck[a].open = deck[b].open = false;
      open = []; lock = false;
      if (found === 8) note = '🎉 Selesai! ' + bestLine('mem', 'Rekor', moves, (x, y) => x < y) + ' langkah';
      draw();
    }, 650);
  }
  init();
}

function reaction(el) {
  let t0, timer, state = 'idle';
  el.innerHTML = `<button class="react" id="r">Klik untuk mulai</button><p class="count" id="m"></p>`;
  const r = $('#r', el), m = $('#m', el);
  r.onclick = () => {
    if (state === 'idle') { state = 'wait'; r.className = 'react wait'; r.textContent = 'Tunggu hijau...'; timer = setTimeout(() => { state = 'go'; r.className = 'react go'; r.textContent = 'KLIK!'; t0 = performance.now(); }, 1000 + Math.random() * 2500); }
    else if (state === 'wait') { clearTimeout(timer); state = 'idle'; r.className = 'react'; r.textContent = 'Kecepatan! Klik untuk ulang'; m.textContent = 'Terlalu cepat 😬'; }
    else { const ms = Math.round(performance.now() - t0); state = 'idle'; r.className = 'react'; r.textContent = ms + ' ms — klik untuk ulang'; m.textContent = bestLine('react', 'Rekor', ms, (a, b) => a < b) + ' ms'; }
  };
}

export const games = [
  { id: 'ttt', name: 'Tic Tac Toe', desc: 'Lawan komputer, simpan skor', icon: 'grid', color: '#ffe566', mount: tictactoe },
  { id: 'guess', name: 'Tebak Angka', desc: 'Tebak angka 1–100 dengan tebakan paling sedikit', icon: 'hash', color: '#7fe3ff', mount: guess },
  { id: 'memory', name: 'Memory Kartu', desc: 'Cocokkan 8 pasang emoji', icon: 'star', color: '#ff8fb1', mount: memory },
  { id: 'reaction', name: 'Tes Refleks', desc: 'Seberapa cepat jarimu?', icon: 'bolt', color: '#7dff9b', mount: reaction },
];
