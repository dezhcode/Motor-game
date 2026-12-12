/** A cutaway of the old brick arcade below the first jump. All coordinates
 * are world pixels so the masonry and its light match across terrain chunks. */
export function paintArcade(ctx: CanvasRenderingContext2D, center: number, floor: number) {
  ctx.save();
  ctx.translate(center, floor);
  ctx.lineJoin = 'round';
  const stone = ['#af6441', '#c08051', '#98523d', '#d29055'];
  for (let bay = -2; bay <= 2; bay++) {
    ctx.save();
    ctx.translate(bay * 150, 0);
    const spring = -58 + Math.abs(bay) * 12;
    const shadow = ctx.createLinearGradient(0, spring - 67, 0, 0);
    shadow.addColorStop(0, '#200f22');
    shadow.addColorStop(.45, '#452034');
    shadow.addColorStop(1, '#bf6240');
    ctx.beginPath();
    ctx.moveTo(-69, 15);
    ctx.lineTo(-69, spring);
    ctx.arc(0, spring, 69, Math.PI, 2 * Math.PI);
    ctx.lineTo(69, 15);
    ctx.fillStyle = shadow;
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#692f2b';
    ctx.stroke();
    ctx.save();
    ctx.translate(0, spring);
    for (let i = 0; i < 17; i++) {
      const angle = Math.PI + Math.PI * i / 17;
      ctx.beginPath();
      ctx.arc(0, 0, 73, angle, angle + .177);
      ctx.arc(0, 0, i === 8 ? 61 : 64, angle + .177, angle, true);
      ctx.fillStyle = stone[(i * 7 + 4 + bay) % stone.length];
      ctx.fill();
      ctx.strokeStyle = '#733428';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.restore();
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = stone[(i + side + 5) % stone.length];
        ctx.fillRect(side * 69 - 5, spring + i * 12, 10, 11);
      }
      ctx.fillStyle = '#e3a668';
      ctx.fillRect(side * 69 - 8, spring - 2, 16, 4);
    }
    // Smaller, recessed vaults in the shadows between pillars.
    for (const side of [-1, 1]) {
      const x = side * 40;
      ctx.beginPath();
      ctx.moveTo(x - 15, 10);
      ctx.lineTo(x - 15, spring + 12);
      ctx.quadraticCurveTo(x - 15, spring - 5, x, spring - 13);
      ctx.quadraticCurveTo(x + 15, spring - 5, x + 15, spring + 12);
      ctx.lineTo(x + 15, 10);
      ctx.fillStyle = '#301628a8';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#b86f4a55';
      ctx.stroke();
    }
    // Pools of light stay on the wall, behind the rider.
    const y = spring - 23 + (bay % 2) * 6;
    const glow = ctx.createRadialGradient(0, y, 2, 0, y, 56);
    glow.addColorStop(0, '#fff1a8');
    glow.addColorStop(.22, '#ffaf4077');
    glow.addColorStop(1, '#ff9c1600');
    ctx.fillStyle = glow;
    ctx.fillRect(-56, y - 56, 112, 112);
    ctx.fillStyle = '#281824';
    ctx.fillRect(-1, spring - 63, 2, y - spring + 56);
    ctx.fillRect(-5, y - 8, 10, 15);
    ctx.fillStyle = '#fff7b8';
    ctx.fillRect(-3, y - 6, 6, 11);
    ctx.fillStyle = '#ffad55';
    ctx.fillRect(-6, y - 8, 12, 2);
    ctx.fillRect(-6, y + 5, 12, 2);
    ctx.fillRect(-2, y + 7, 4, 3);
    ctx.restore();
  }
  ctx.restore();
}
