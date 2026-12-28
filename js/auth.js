// Auth: Supabase (username + password, tanpa konfirmasi email), Turnstile, Google via Firebase.
import { CONFIG, EMAIL_DOMAIN, loadConfig } from './config.js';
import { setTokenGetter } from './ui.js';

const SB_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
const FB = 'https://www.gstatic.com/firebasejs/10.14.1/';
const TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export const auth = { user: null, configured: false, client: null, ready: null };
const listeners = new Set();
export const onAuth = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach(f => { try { f(auth.user); } catch (e) { console.error(e); } });

/* ---- storage: "Ingat saya" memilih localStorage vs sessionStorage ---- */
const remember = () => { try { return localStorage.getItem('ruka:remember') !== '0'; } catch { return true; } };
export const setRemember = v => { try { localStorage.setItem('ruka:remember', v ? '1' : '0'); } catch { /* abaikan */ } };
const storage = {
  getItem: k => { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch { return null; } },
  setItem: (k, v) => { try { const a = remember() ? localStorage : sessionStorage, b = remember() ? sessionStorage : localStorage; a.setItem(k, v); b.removeItem(k); } catch { /* abaikan */ } },
  removeItem: k => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* abaikan */ } },
};

export const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;
const toEmail = u => `${u.toLowerCase()}@${EMAIL_DOMAIN}`;

function mapUser(u, profile) {
  if (!u) return null;
  const meta = u.user_metadata || {};
  return {
    id: u.id,
    username: profile?.username || meta.username || (u.email || '').split('@')[0] || 'user',
    email: profile?.email || (u.email?.endsWith('.invalid') ? '' : u.email) || '',
    avatar: profile?.avatar_url || meta.avatar_url || meta.picture || '',
    provider: u.app_metadata?.provider || 'email',
    isDev: !!profile?.is_dev,
  };
}

async function applySession(session) {
  if (!session) { auth.user = null; emit(); return; }
  let profile = null;
  try {
    let r = await auth.client.from('profiles').select('username,email,avatar_url,is_dev').eq('id', session.user.id).maybeSingle();
    if (r.error) r = await auth.client.from('profiles').select('username,email,avatar_url').eq('id', session.user.id).maybeSingle(); // kolom is_dev belum dibuat
    profile = r.data;
  } catch { /* profil opsional */ }
  auth.user = mapUser(session.user, profile);
  emit();
}

async function init() {
  await loadConfig();
  if (!CONFIG.supabaseUrl || !CONFIG.supabaseAnonKey) return;
  try {
    const { createClient } = await import(SB_CDN);
    auth.client = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    auth.configured = true;
    setTokenGetter(async () => (await auth.client.auth.getSession()).data.session?.access_token || null);
    const { data } = await auth.client.auth.getSession();
    await applySession(data.session);
    // jangan await di dalam callback (menghindari deadlock supabase-js)
    auth.client.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_OUT') { auth.user = null; emit(); } else if (['SIGNED_IN', 'TOKEN_REFRESHED', 'USER_UPDATED'].includes(ev)) setTimeout(() => applySession(s), 0); });
  } catch (e) { console.error('Gagal memuat Supabase', e); auth.configured = false; }
}
auth.ready = init();

function friendly(e) {
  const m = String(e?.message || e || '');
  if (/invalid login/i.test(m)) return 'Username atau password salah.';
  if (/captcha/i.test(m)) return 'Verifikasi captcha gagal. Coba lagi.';
  if (/already registered|already been registered|duplicate|unique/i.test(m)) return 'Username sudah dipakai.';
  if (/rate limit|too many|429/i.test(m)) return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  if (/password/i.test(m) && /characters|weak|short/i.test(m)) return 'Password terlalu lemah / pendek.';
  if (/failed to fetch|network/i.test(m)) return 'Tidak ada koneksi ke server.';
  if (/popup/i.test(m) && /(closed|blocked)/i.test(m)) return 'Jendela Google ditutup / diblokir browser.';
  return m || 'Terjadi kesalahan.';
}
const must = () => { if (!auth.configured) throw new Error('Login belum dikonfigurasi (isi SUPABASE_URL & SUPABASE_ANON_KEY).'); };

export async function signIn(username, password, captchaToken, rememberMe = true) {
  must(); const u = username.trim().toLowerCase();
  if (!USERNAME_RE.test(u)) throw new Error('Username tidak valid.');
  setRemember(rememberMe);
  const { error, data } = await auth.client.auth.signInWithPassword({ email: toEmail(u), password, options: captchaToken ? { captchaToken } : undefined });
  if (error) throw new Error(friendly(error));
  await applySession(data.session);
}

export async function signUp(username, password, captchaToken) {
  must(); const u = username.trim().toLowerCase();
  if (!USERNAME_RE.test(u)) throw new Error('Username 3–20 karakter: huruf kecil, angka, titik, underscore.');
  if (password.length < 8) throw new Error('Password minimal 8 karakter.');
  setRemember(true);
  const { error, data } = await auth.client.auth.signUp({ email: toEmail(u), password, options: { data: { username: u }, captchaToken } });
  if (error) throw new Error(friendly(error));
  if (!data.session) throw new Error('Akun dibuat, tapi Supabase masih meminta konfirmasi email. Matikan "Confirm email" di Authentication → Providers → Email.');
  await applySession(data.session);
}

export async function signOut() { try { await auth.client?.auth.signOut(); } finally { auth.user = null; emit(); } }

/* ---- Google via Firebase → ditukar jadi sesi Supabase ---- */
let fbP;
export function prefetchFirebase() {
  if (!CONFIG.firebase || fbP) return fbP;
  fbP = Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js')]).catch(e => { fbP = null; throw e; });
  fbP.catch(() => {});
  return fbP;
}
export const googleAvailable = () => !!CONFIG.firebase;
export async function signInGoogle(captchaToken) {
  must();
  if (!CONFIG.firebase) throw new Error('Login Google belum dikonfigurasi (FIREBASE_CONFIG).');
  const [{ initializeApp, getApps }, { getAuth, GoogleAuthProvider, signInWithPopup, signOut: fbOut }] = await prefetchFirebase();
  const app = getApps()[0] || initializeApp(CONFIG.firebase); const fa = getAuth(app);
  let res; try { res = await signInWithPopup(fa, new GoogleAuthProvider()); } catch (e) { throw new Error(friendly(e)); }
  const idToken = GoogleAuthProvider.credentialFromResult(res)?.idToken;
  try { await fbOut(fa); } catch { /* abaikan */ }
  if (!idToken) throw new Error('Google tidak mengembalikan token.');
  setRemember(true);
  const { error, data } = await auth.client.auth.signInWithIdToken({ provider: 'google', token: idToken, options: captchaToken ? { captchaToken } : undefined });
  if (error) throw new Error(friendly(error));
  await applySession(data.session);
}

export async function usernameAvailable(u) {
  try { const { data, error } = await auth.client.rpc('username_available', { u }); return error ? true : !!data; } catch { return true; }
}

export async function updateProfile(patch) {
  must(); if (!auth.user) throw new Error('Belum login.');
  const { error } = await auth.client.from('profiles').update(patch).eq('id', auth.user.id);
  if (error) throw new Error(friendly(error));
  Object.assign(auth.user, { email: patch.email ?? auth.user.email, avatar: patch.avatar_url ?? auth.user.avatar }); emit();
}

/* ---- Cloudflare Turnstile ---- */
let tsP;
function loadTurnstile() {
  tsP ??= new Promise((res, rej) => { if (window.turnstile) return res(window.turnstile); const s = document.createElement('script'); s.src = TS_SRC; s.async = true; s.onload = () => res(window.turnstile); s.onerror = () => { tsP = null; rej(new Error('Gagal memuat Turnstile')); }; document.head.append(s); });
  return tsP;
}
/** Render widget; mengembalikan { token(), reset(), remove(), enabled } */
export async function mountTurnstile(el) {
  await loadConfig();
  if (!CONFIG.turnstileSiteKey) return { enabled: false, token: () => '', reset() {}, remove() {} };
  const ts = await loadTurnstile(); let tok = '';
  const id = ts.render(el, { sitekey: CONFIG.turnstileSiteKey, theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light', callback: t => tok = t, 'expired-callback': () => tok = '', 'error-callback': () => tok = '' });
  return { enabled: true, token: () => tok, reset() { tok = ''; try { ts.reset(id); } catch { /* abaikan */ } }, remove() { try { ts.remove(id); } catch { /* abaikan */ } } };
}
