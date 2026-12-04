const { createCanvas, loadImage } = require('@napi-rs/canvas');
const sharp = require('sharp');
const fs = require('fs');

async function loadBgSafe(source) {
  if (!source) return null;
  let rawBuf = null;
  if (source.startsWith('http://') || source.startsWith('https://')) {
    const res = await fetch(source, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    rawBuf = Buffer.from(await res.arrayBuffer());
  } else if (fs.existsSync(source)) {
    rawBuf = fs.readFileSync(source);
  }
  if (!rawBuf) return null;
  const pngBuf = await sharp(rawBuf).resize(800, 320, { fit: 'cover' }).png().toBuffer();
  return await loadImage(pngBuf);
}

async function generateBanner(member, type = 'welcome', cfg = {}) {
  const width = 800;
  const height = 320;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  // 1. Load background (supports both bgSource and bgUrl, plus any image format!)
  let drewBg = false;
  try {
    const bg = await loadBgSafe(cfg.bgSource || cfg.bgUrl);
    if (bg) {
      ctx.drawImage(bg, 0, 0, width, height);
      drewBg = true;
    }
  } catch (e) {
    console.error('Background load failed:', e.message);
  }

  if (!drewBg) {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#14151f');
    grad.addColorStop(1, '#23273a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Circular Avatar with White Ring
  const avatarX = cfg.align === 'right' ? 465 : width / 2;
  const avatarY = 122;
  const radius = 76;
  const accent = /^#[0-9A-F]{6}$/i.test(cfg.color || '')
    ? cfg.color
    : type === 'welcome' ? '#43B581' : '#ED4245';

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarX, avatarY, radius + 6, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(avatarX, avatarY, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  const avatarRes = await fetch(member.user.displayAvatarURL({ extension: 'png', size: 256 }));
  const avatar = await loadImage(Buffer.from(await avatarRes.arrayBuffer()));
  ctx.drawImage(avatar, avatarX - radius, avatarY - radius, radius * 2, radius * 2);
  ctx.restore();

  // 3. Bold Outlined Koya-Style Text
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';

  const title = type === 'welcome' ? 'WELCOME' : 'GOODBYE';
  ctx.font = '900 44px sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#1A1A1A';
  ctx.strokeText(title, avatarX, 245);
  ctx.fillStyle = accent;
  ctx.fillText(title, avatarX, 245);

  const name = (member.user.username.length > 16
    ? member.user.username.slice(0, 16) + '...'
    : member.user.username
  ).toUpperCase();
  ctx.font = 'bold 26px sans-serif';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#1A1A1A';
  ctx.strokeText(name, avatarX, 282);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(name, avatarX, 282);

  return canvas.toBuffer('image/png');
}

module.exports = { generateBanner };
