// Konfigurasi PUBLIK (aman ada di frontend). Rahasia (service key, API secret) hanya di env Vercel.
// Cara termudah: isi Environment Variables di Vercel — nilai di bawah otomatis diambil dari /api/config.
// Untuk uji lokal tanpa Vercel, isi langsung di sini.
export const DEFAULTS = {
  supabaseUrl: '',          // https://xxxx.supabase.co
  supabaseAnonKey: '',      // anon / publishable key
  turnstileSiteKey: '',     // Cloudflare Turnstile site key (uji: 1x00000000000000000000AA)
  firebase: null,           // { apiKey, authDomain, projectId, appId }
  adminContact: '',         // mis. https://wa.me/62xxxxxxxx — untuk "Lupa kata sandi?"
};
// Domain email sintetis untuk login username. ".invalid" dicadangkan RFC, tidak bisa dikirimi email.
export const EMAIL_DOMAIN = 'users.rukatools.invalid';

export const CONFIG = { ...DEFAULTS };
let loaded;
export function loadConfig() {
  loaded ??= (async () => {
    try {
      const r = await fetch('/api/config', { cache: 'no-store' });
      if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
        const j = await r.json();
        for (const k of Object.keys(DEFAULTS)) if (j[k]) CONFIG[k] = j[k];
      }
    } catch { /* lokal tanpa /api: pakai DEFAULTS */ }
    return CONFIG;
  })();
  return loaded;
}
