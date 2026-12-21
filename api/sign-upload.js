import { createHash } from 'node:crypto';
import { send, fail, requireUser } from './_util.js';

// Tanda tangan upload Cloudinary. API secret tidak pernah keluar dari server.
export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'Gunakan POST');
  const user = await requireUser(req, res, { limit: 30 }); if (!user) return;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME, apiKey = process.env.CLOUDINARY_API_KEY, secret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !secret) return fail(res, 500, 'Cloudinary belum dikonfigurasi di server.');
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `ruka/${user.id}`;
  const allowedFormats = 'jpg,png,webp,gif';
  const toSign = `allowed_formats=${allowedFormats}&folder=${folder}&timestamp=${timestamp}`;
  const signature = createHash('sha1').update(toSign + secret).digest('hex');
  send(res, 200, { ok: true, cloudName, apiKey, timestamp, folder, allowedFormats, signature });
}
