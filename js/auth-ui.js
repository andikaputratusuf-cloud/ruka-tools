import { $, esc, toast, sheet } from './ui.js';
import { icon } from './icons.js';
import { auth, signIn, signUp, signInGoogle, prefetchFirebase, googleAvailable, mountTurnstile, USERNAME_RE, usernameAvailable } from './auth.js';
import { CONFIG, loadConfig } from './config.js';

let bannerT;
export function gateBanner(msg) {
  let b = $('#gate'); if (!b) { b = document.createElement('div'); b.id = 'gate'; b.setAttribute('role', 'alert'); document.body.append(b); }
  b.innerHTML = `<span>${icon('info')}</span>${esc(msg)}`; b.classList.add('show');
  clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('show'), 4200);
}

/** Modal login / daftar. opts: { mode, reason, onSuccess } */
export async function openAuth({ mode = 'login', reason, onSuccess } = {}) {
  await loadConfig();
  if (reason) gateBanner(reason);
  const root = $('#auth-root');
  let ts = null, closed = false;
  const close = () => { closed = true; ts?.remove(); root.innerHTML = ''; document.removeEventListener('keydown', esc_); };
  const esc_ = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc_);

  function render(m) {
    ts?.remove(); ts = null;
    const reg = m === 'register';
    root.innerHTML = `<div class="auth-bg"><div class="auth-card" role="dialog" aria-modal="true" aria-labelledby="at">
    <button class="ibtn sq red x" id="ax" aria-label="Tutup">${icon('x')}</button>
    <h2 id="at" class="auth-title">${reg ? 'Buat Akun' : 'Selamat Datang'}</h2>
    <p class="auth-sub">${reg ? 'Daftar gratis, tanpa verifikasi email' : 'Masuk untuk melanjutkan ke Ruka Tools'}</p>
    ${!auth.configured ? `<div class="status err">Login belum dikonfigurasi. Isi <b>SUPABASE_URL</b> &amp; <b>SUPABASE_ANON_KEY</b> (lihat README).</div>` : ''}
    <form id="af" novalidate autocomplete="on">
      <input class="in" id="au" name="username" placeholder="Username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required>
      <div class="pw"><input class="in" id="ap" name="password" type="password" placeholder="Password" autocomplete="${reg ? 'new-password' : 'current-password'}" required><button type="button" class="ibtn cyan" id="eye2" aria-label="Tampilkan password">${icon('eye')}</button></div>
      ${reg ? `<input class="in" id="ap2" type="password" placeholder="Ulangi password" autocomplete="new-password" required>` : `<div class="auth-row"><label class="chk"><input type="checkbox" id="rm" checked> <span>INGAT SAYA</span></label><a href="#" id="forgot">Lupa kata sandi?</a></div>`}
      <div id="ts" class="ts"></div>
      <div class="status err" id="aerr" hidden></div>
      <button class="btn purple block big-btn" id="asub" type="submit">${reg ? 'DAFTAR' : 'MASUK'}</button>
    </form>
    <div class="or"><span>ATAU LANJUTKAN DENGAN</span></div>
    <button class="btn white block" id="ag" type="button"><svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.600 1.200 9.100 3.600l6.800-6.800C35.800 2.400 30.300 0 24 0 14.600 0 6.500 5.400 2.600 13.200l7.900 6.100C12.400 13.600 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M46.500 24.500c0-1.600-.1-3.100-.4-4.500H24v9h12.700c-.6 3-2.300 5.500-4.800 7.200l7.500 5.800c4.400-4.100 7.100-10.100 7.100-17.500z"/><path fill="#FBBC05" d="M10.500 28.700A14.500 14.500 0 0 1 9.500 24c0-1.600.3-3.200.8-4.700l-7.900-6.100A24 24 0 0 0 0 24c0 3.900.9 7.500 2.600 10.800l7.900-6.100z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.500-5.800c-2.100 1.400-4.800 2.300-8.400 2.300-6.300 0-11.600-4.100-13.500-9.800l-7.900 6.100C6.500 42.600 14.600 48 24 48z"/></svg> Google</button>
    <p class="auth-foot">${reg ? 'Sudah punya akun?' : 'Baru di Ruka Tools?'} <a href="#" id="sw">${reg ? 'Masuk' : 'Buat akun'}</a></p>
    </div></div>`;
    $('#ax', root).onclick = close;
    $('.auth-bg', root).onclick = e => { if (e.target.classList.contains('auth-bg')) close(); };
    $('#sw', root).onclick = e => { e.preventDefault(); mode = reg ? 'login' : 'register'; render(mode); };
    $('#eye2', root).onclick = () => { const p = $('#ap', root); const show = p.type === 'password'; p.type = show ? 'text' : 'password'; if ($('#ap2', root)) $('#ap2', root).type = p.type; $('#eye2', root).innerHTML = icon(show ? 'eyeoff' : 'eye'); };
    $('#forgot', root)?.addEventListener('click', e => { e.preventDefault(); forgot(); });
    const err = t => { const e = $('#aerr', root); e.textContent = t; e.hidden = !t; };
    const busy = (b, label) => { const s = $('#asub', root); s.disabled = b; $('#ag', root).disabled = b; s.innerHTML = b ? '<span class="spin"></span>' : label; };
    const done = () => { if (!closed) { close(); $('#gate')?.classList.remove('show'); toast('Berhasil masuk 🎉'); onSuccess?.(); } };

    mountTurnstile($('#ts', root)).then(t => { if (closed || $('#ts', root) == null) { t.remove(); return; } ts = t; }).catch(() => err('Captcha gagal dimuat. Periksa koneksi lalu muat ulang.'));
    const need = () => { if (ts && ts.enabled && !ts.token()) { err('Selesaikan verifikasi captcha dulu.'); return false; } return true; };
    if (googleAvailable()) prefetchFirebase();

    $('#af', root).onsubmit = async e => {
      e.preventDefault(); err('');
      const u = $('#au', root).value.trim().toLowerCase(), p = $('#ap', root).value;
      if (!u || !p) return err('Username dan password wajib diisi.');
      if (reg) {
        if (!USERNAME_RE.test(u)) return err('Username 3–20 karakter: huruf kecil, angka, titik, underscore.');
        if (p.length < 8) return err('Password minimal 8 karakter.');
        if (p !== $('#ap2', root).value) return err('Konfirmasi password tidak sama.');
      }
      if (!need()) return;
      busy(true);
      try {
        if (reg) { if (!(await usernameAvailable(u))) throw new Error('Username sudah dipakai.'); await signUp(u, p, ts?.token()); }
        else await signIn(u, p, ts?.token(), $('#rm', root).checked);
        done();
      } catch (x) { err(x.message); ts?.reset(); busy(false, reg ? 'DAFTAR' : 'MASUK'); }
    };
    $('#ag', root).onclick = async () => {
      err('');
      if (!googleAvailable()) return err('Login Google belum diaktifkan oleh pemilik situs.');
      if (!need()) return; busy(true, reg ? 'DAFTAR' : 'MASUK');
      try { await signInGoogle(ts?.token()); done(); } catch (x) { err(x.message); ts?.reset(); busy(false, reg ? 'DAFTAR' : 'MASUK'); }
    };
    setTimeout(() => $('#au', root)?.focus(), 50);
  }
  function forgot() {
    const c = CONFIG.adminContact;
    sheet(`<h3>Lupa kata sandi</h3><p>Akun Ruka Tools memakai username tanpa email, jadi reset otomatis belum tersedia. ${c ? 'Hubungi admin untuk reset password.' : 'Hubungi admin situs untuk reset password.'}</p>${c ? `<a class="btn" href="${esc(c)}" target="_blank" rel="noopener">Hubungi Admin</a>` : ''}`);
  }
  render(mode);
}
