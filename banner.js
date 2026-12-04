const { createCanvas, loadImage } = require('@napi-rs/canvas');

async function generateBanner(member, type = 'welcome', cfg = {}) {
  const width = 800;
  const height = 320;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  const accent = /^#[0-9A-F]{6}$/i.test(cfg.color || '')
    ? cfg.color
    : type === 'welcome' ? '#FF5E8E' : '#ED4245';

  let drewBg = false;
  if (cfg.bgUrl) {
    try {
      const bg = await loadImage(cfg.bgUrl);
      ctx.drawImage(bg, 0, 0, width, height);
      ctx.fillStyle = 'rgba(15, 12, 20, 0.42)';
      ctx.fillRect(0, 0, width, height);
      drewBg = true;
    } catch (e) {}
  }

  if (!drewBg) {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#0f1016');
    grad.addColorStop(1, '#1a1c29');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(16, 16, width - 32, height - 32, 20);
  ctx.stroke();

  const avatarX = 655;
  const avatarY = height / 2;
  const radius = 74;

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarX, avatarY, radius + 6, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(avatarX, avatarY, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  const avatar = await loadImage(member.user.displayAvatarURL({ extension: 'png', size: 256 }));
  ctx.drawImage(avatar, avatarX - radius, avatarY - radius, radius * 2, radius * 2);
  ctx.restore();

  const textX = 550;
  ctx.textAlign = 'right';

  ctx.fillStyle = accent;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(type === 'welcome' ? 'WELCOME' : 'GOODBYE', textX, 115);

  ctx.fillStyle = '#FFFFFF';
  const name = member.user.username.length > 15 ? member.user.username.slice(0, 15) + '...' : member.user.username;
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText(name, textX, 168);

  ctx.fillStyle = '#F2F3F5';
  ctx.font = '22px sans-serif';
  const sub = type === 'welcome' ? `Member #${member.guild.memberCount}` : `${member.guild.memberCount} members left`;
  ctx.fillText(sub, textX, 212);

  return canvas.toBuffer('image/png');
}

module.exports = { generateBanner };
