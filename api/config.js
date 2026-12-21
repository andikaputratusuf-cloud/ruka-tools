// Mengirim konfigurasi PUBLIK dari env Vercel ke frontend (tidak ada rahasia di sini).
import { send } from './_util.js';
export default function handler(req, res) {
  let firebase = null;
  try { firebase = process.env.FIREBASE_CONFIG ? JSON.parse(process.env.FIREBASE_CONFIG) : null; } catch { /* JSON salah */ }
  res.setHeader('cache-control', 'public, max-age=60');
  send(res, 200, {
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
    turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || '',
    firebase,
    adminContact: process.env.ADMIN_CONTACT || '',
  });
}
