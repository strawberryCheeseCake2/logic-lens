export const WIDTH = 900;
export const HEIGHT = 660;

export const defaults = {
  mode: 'flow',
  center: { x: 510, y: 340 },
  spawnCenter: { x: 510, y: 340 },
  radius: 150,
  direction: { x: 225, y: 445 },
  guide: [{ x: 170, y: 480 }, { x: 300, y: 405 }, { x: 430, y: 330 }, { x: 565, y: 281 }, { x: 725, y: 218 }],
  seed: 225,
  background: [13, 12, 19],
  ink: [123, 65, 193],
  accent: [226, 156, 254],
  density: 1050,
  trail: 1,
  grain: 1,
};

export function directionAt(x, y, rule, time = 0) {
  const dx = x - rule.center.x;
  const dy = y - rule.center.y;
  const distance = Math.hypot(dx, dy) || 1;
  const nx = dx / distance;
  const ny = dy / distance;
  const phase = Math.sin(x * .006 + y * .008 + time) * .23;
  const angle = Math.atan2(rule.direction.y - 500, rule.direction.x - 115) + phase;
  const weight = 1 / (1 + (distance / (rule.radius * 2.3)) ** 2.2);
  let vx = Math.cos(angle) * (1.05 - weight) - ny * weight - nx * weight * .28;
  let vy = Math.sin(angle) * (1.05 - weight) + nx * weight - ny * weight * .28;

  if (rule.mode === 'orbit') {
    const correction = Math.max(-.88, Math.min(.88, (distance - rule.radius) / rule.radius));
    vx = -ny - nx * correction;
    vy = nx - ny * correction;
  }

  if (rule.mode === 'guide') {
    let closest = Infinity;
    for (let i = 1; i < rule.guide.length; i++) {
      const start = rule.guide[i - 1];
      const end = rule.guide[i];
      const sx = end.x - start.x;
      const sy = end.y - start.y;
      const magnitude = Math.hypot(sx, sy) || 1;
      const t = Math.max(0, Math.min(1, ((x - start.x) * sx + (y - start.y) * sy) / magnitude ** 2));
      const toX = start.x + sx * t - x;
      const toY = start.y + sy * t - y;
      const gap = Math.hypot(toX, toY);
      if (gap >= closest) continue;
      closest = gap;
      vx = sx / magnitude + toX / 115;
      vy = sy / magnitude + toY / 115;
    }
  }

  if (rule.mode === 'boundary') {
    const pressure = Math.max(0, Math.min(2, (rule.radius + 80 - distance) / 65));
    vx += nx * pressure;
    vy += ny * pressure;
  }

  const length = Math.hypot(vx, vy) || 1;
  return { x: vx / length, y: vy / length };
}

export function drawField(p, rule, time = 0) {
  p.background(...rule.background);
  p.push();
  p.noFill();
  p.randomSeed(rule.seed);
  for (let i = 0; i < rule.density; i++) {
    const local = i > rule.density * .39;
    const spread = Math.sqrt(p.random()) * 366;
    const theta = p.random(Math.PI * 2);
    let x = local ? rule.spawnCenter.x + Math.cos(theta) * spread : p.random(-50, WIDTH + 50);
    let y = local ? rule.spawnCenter.y + Math.sin(theta) * spread * .83 : p.random(-50, HEIGHT + 50);
    const length = Math.max(2, Math.floor(p.random(7, 37) * rule.trail));
    const tint = p.random();
    const color = rule.ink.map((channel, index) => channel + (rule.accent[index] - channel) * tint);
    p.stroke(...color, p.random(29, 170));
    p.strokeWeight(p.random(.55, 1.55));
    const glint = (Math.floor(time * 20) + i) % length;
    let highlight;
    p.beginShape();
    for (let step = 0; step < length; step++) {
      p.vertex(x, y);
      if (i % 8 === 0 && step === glint) highlight = { x, y };
      const vector = directionAt(x, y, rule, time);
      x += vector.x * 4.35;
      y += vector.y * 4.35;
    }
    p.endShape();
    if (highlight) {
      p.stroke(...rule.accent, 165);
      p.strokeWeight(1.45);
      p.point(highlight.x, highlight.y);
    }
  }

  p.noStroke();
  for (let i = 0; i < Math.round(310 * rule.grain); i++) {
    const x = p.random(WIDTH);
    const y = p.random(HEIGHT);
    p.fill(...rule.accent, p.random(30, 155));
    p.circle(x, y, p.random(.6, 2.3));
  }
  p.pop();
}
