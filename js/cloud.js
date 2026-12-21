// Upload ke Cloudinary dengan tanda tangan (signed) dari server — butuh login, tanpa preset unsigned.
import { api, toast, copyText } from './ui.js';
import { icon } from './icons.js';

const MAX = 8 * 1024 * 1024;
export async function uploadImage(file) {
  if (!file) throw new Error('Tidak ada file');
  if (file.size > MAX) throw new Error('Ukuran maksimal 8 MB');
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('Format harus JPG, PNG, WEBP, atau GIF');
  const sig = await api('sign-upload', { method: 'POST', body: {} });
  const fd = new FormData();
  fd.append('file', file); fd.append('api_key', sig.apiKey); fd.append('timestamp', sig.timestamp);
  fd.append('signature', sig.signature); fd.append('folder', sig.folder); fd.append('allowed_formats', sig.allowedFormats);
  let r; try { r = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, { method: 'POST', body: fd }); } catch { throw new Error('Gagal terhubung ke Cloudinary'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.secure_url) throw new Error(j.error?.message || 'Upload gagal');
  return j.secure_url;
}

/** Tombol "Unggah & salin link" untuk hasil gambar. getBlob: () => Promise<Blob> */
export function cloudButton(host, getBlob, name = 'ruka') {
  const wrap = document.createElement('span');
  wrap.innerHTML = `<button class="btn cyan" type="button">${icon('upload')} Unggah &amp; Link</button>`;
  const b = wrap.firstChild;
  b.onclick = async () => {
    b.disabled = true; const old = b.innerHTML; b.innerHTML = '<span class="spin"></span> Mengunggah…';
    try { const blob = await getBlob(); const f = new File([blob], name + '.' + (blob.type.split('/')[1] || 'png'), { type: blob.type });
      const url = await uploadImage(f); await copyText(url); toast('Link disalin'); b.innerHTML = icon('check') + ' Tersalin'; window.open(url, '_blank', 'noopener'); }
    catch (e) { toast(e.message); b.innerHTML = old; }
    b.disabled = false; setTimeout(() => b.innerHTML = old, 3000);
  };
  host.append(wrap.firstChild);
  return b;
}
