import { PAINTS } from '../game/FridayChallenges';

// Both the menu swatch and the bike use these same enamel and foil paths.
export function numberPlate(g: CanvasRenderingContext2D, id: number) {
  const [, body, ink] = PAINTS[id];
  g.save();
  g.beginPath();
  g.moveTo(13, 2); g.lineTo(142, 6); g.quadraticCurveTo(163, 7, 151, 27);
  g.lineTo(115, 97); g.quadraticCurveTo(111, 109, 97, 108);
  g.lineTo(42, 105); g.quadraticCurveTo(22, 104, 19, 89);
  g.lineTo(2, 21); g.quadraticCurveTo(-2, 4, 13, 2);
  g.closePath();
  const enamel = g.createLinearGradient(0, 0, 18, 117);
  enamel.addColorStop(0, ink); enamel.addColorStop(.18, body); enamel.addColorStop(.67, body);
  enamel.addColorStop(1, '#201921');
  g.fillStyle = enamel; g.fill();
  g.strokeStyle = '#432a1b'; g.lineWidth = 6; g.stroke();
  g.strokeStyle = '#ffe3a4'; g.lineWidth = 2.6; g.stroke();
  g.clip();
  g.fillStyle = ink; g.globalAlpha = .35;
  for (let i = 0; i < 4; i++) {
    g.fillRect(2 + i * 9, 36 + i * 8, 6, 52);
    g.fillRect(146 - i * 9, 35 + i * 8, 6, 49);
  }
  g.globalAlpha = 1;
  for (const [x, y] of [[15,16], [141,19], [36,90], [103,93]]) {
    g.fillStyle = '#442e22'; g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f7cb81'; g.beginPath(); g.arc(x - 1, y - 1, 3.4, 0, Math.PI * 2); g.fill();
  }
  g.translate(54, 18); g.transform(1, 0, -.21, 1, 0, 0);
  g.fillStyle = ink;
  for (const path of ['M0 13 15 0H31V71H12V20L0 28Z','M38 0H86V15L65 71H44L67 17H38Z']) {
    const p = new Path2D(path);
    g.strokeStyle = '#23192580'; g.lineWidth = 4; g.stroke(p); g.fill(p);
  }
  g.restore();
}

export function tankDecal(g: CanvasRenderingContext2D, id: number) {
  const [, body, ink] = PAINTS[id];
  g.save();
  g.beginPath();
  g.moveTo(7, 73); g.bezierCurveTo(14, 27, 70, 7, 154, 5);
  g.bezierCurveTo(235, 6, 221, 104, 170, 105);
  g.lineTo(28, 106); g.quadraticCurveTo(-1, 106, 7, 73);
  g.closePath();
  const paint = g.createLinearGradient(0, 0, 22, 110);
  paint.addColorStop(0, ink); paint.addColorStop(.38, body);
  paint.addColorStop(.86, body); paint.addColorStop(1, '#33281d');
  g.fillStyle = paint; g.fill();
  g.lineWidth = 4; g.strokeStyle = '#f7d392'; g.stroke();
  g.clip();
  g.fillStyle = ink;
  if (id % 3 === 0) {
    g.fill(new Path2D('M14 80 88 42 105 58 149 23 202 82 160 69 148 53 100 88 84 71 45 86Z'));
  } else if (id % 3 === 1) {
    g.fill(new Path2D('M16 51H95L118 30 141 51H205L164 63H129L118 80 107 63H58ZM42 70H91L105 83H72ZM139 70H183L157 83H127Z'));
    g.fillStyle = body; g.beginPath(); g.arc(118,54,10,0,Math.PI*2); g.fill();
  } else {
    g.transform(1, -.09, -.27, 1, 27, 0);
    for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) g.fillRect(8 + i * 19, 42 + j * 18, 19, 18);
  }
  g.restore();
}
