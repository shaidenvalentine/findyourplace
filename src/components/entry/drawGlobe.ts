const rad = Math.PI / 180;
const radius = 151;
const tilt = 18 * rad;

export function drawGlobe(ctx: CanvasRenderingContext2D, points: [number, number][], t: number) {
  ctx.setTransform(2, 0, 0, 2, 440, 440);
  ctx.clearRect(-220, -220, 440, 440);
  const center = (8 + t * 29) * rad;
  const project = (lat: number, lon: number) => {
    const a = lat * rad, b = lon * rad - center;
    const y = Math.sin(a), z = Math.cos(a) * Math.cos(b);
    return [radius * Math.cos(a) * Math.sin(b),
      radius * (z * Math.sin(tilt) - y * Math.cos(tilt)), z * Math.cos(tilt) + y * Math.sin(tilt)];
  };
  const circle = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
  };
  ctx.lineWidth = 0.65;
  for (let i = 0; i < 180; i++) {
    const a = i * rad * 2, r = i % 15 === 0 ? 194 : 188;
    ctx.strokeStyle = i % 15 === 0 ? "#8ae9dc88" : "#90c7c64a";
    ctx.beginPath();
    ctx.moveTo(185 * Math.sin(a), 185 * Math.cos(a));
    ctx.lineTo(r * Math.sin(a), r * Math.cos(a));
    ctx.stroke();
  }
  const light = ctx.createRadialGradient(-64, -90, 0, 0, 0, radius);
  light.addColorStop(0, "#226367");
  light.addColorStop(.7, "#10313e");
  light.addColorStop(.96, "#0b2230");
  light.addColorStop(1, "#18515c");
  circle(0, 0, radius);
  ctx.fillStyle = light;
  ctx.shadowColor = "#37ddc969";
  ctx.shadowBlur = 48;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#88f8eeaa";
  ctx.stroke();
  ctx.strokeStyle = "#89dfd83d";
  ctx.beginPath();
  for (let i = -180; i < 180; i += 15) {
    for (const vertical of [true, false]) {
      if (!vertical && Math.abs(i) >= 90) continue;
      let visible = false;
      const end = vertical ? 90 : 180;
      for (let j = -end; j <= end; j += 3) {
        const [x, y, z] = vertical ? project(j, i) : project(i, j);
        if (z >= 0) {
          if (visible) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        visible = z >= 0;
      }
    }
  }
  ctx.stroke();
  ctx.fillStyle = "#87f2df";
  points.forEach(([lat, lon], i) => {
    const [x, y, z] = project(lat, lon);
    if (z < 0) return;
    ctx.globalAlpha = Math.min(1, z * 5) * (.72 + .26 * Math.sin(i + t * 2));
    circle(x, y, 1 + z * 1.1);
    ctx.fill();
    if (i % 9 === 0) {
      const pulse = (t * .62 + i * .31) % 1;
      ctx.globalAlpha *= 1 - pulse;
      circle(x, y, 3 + 14 * pulse);
      ctx.strokeStyle = "#adfff6";
      ctx.stroke();
      circle(x, y, 3);
      ctx.fillStyle = "#fff5c9";
      ctx.fill();
      ctx.fillStyle = "#87f2df";
    }
  });
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.rotate(-.42);
  for (let i = 0; i < 90; i++) {
    const a = t * 1.23 - i * .028;
    const x = 211 * Math.cos(a), y = 51 * Math.sin(a);
    if (y < 0 && x*x + y*y < radius*radius) continue;
    ctx.globalAlpha = 1 - i / 90;
    circle(x, y, i ? 1.2 : 4);
    ctx.fillStyle = i ? "#ffdf99" : "#fff7d3";
    ctx.shadowColor = "#ffdb8c";
    ctx.shadowBlur = i ? 0 : 18;
    ctx.fill();
  }
  ctx.restore();
}
