const palette = [
  ["#dfebd0", "#588651"],
  ["#f1dfcd", "#b47148"],
  ["#e1def1", "#8172a7"],
  ["#d7e9ec", "#568d99"],
];
export function paint(canvas, hero = false, index = 0) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const d = Math.min(devicePixelRatio, 2);
  canvas.width = w * d;
  canvas.height = h * d;
  const c = canvas.getContext("2d");
  c.scale(d, d);
  const [bg, ink] = palette[index % 4];
  c.fillStyle = hero ? "#123c34" : bg;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = hero ? "#b8de8b" : ink;
  c.lineWidth = hero ? 0.85 : 1;
  const line = (points) => {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  };
  const project = (u, v) => {
    const z = hero
      ? Math.sin(u * 3 + v * 1.8) * 0.45 + Math.cos(v * 3.2 - u) * 0.27
      : index % 4 === 0
        ? Math.sin(3 * u + 2 * v) * 0.45
        : index % 4 === 1
          ? Math.max(-0.5, 0.72 - 1.2 * Math.max(Math.abs(u), Math.abs(v)))
          : index % 4 === 2
            ? Math.sin(3 * (u * u + v * v)) * 0.3
            : (u * u - v * v) * 0.45;
    return [
      w * (0.5 + 0.32 * u + 0.17 * v),
      h * (0.53 + 0.12 * u - 0.17 * v - 0.43 * z),
    ];
  };
  for (let j = 0; j <= 32; j++) {
    const a = j / 16 - 1;
    line(Array.from({ length: 65 }, (_, k) => project(a, k / 32 - 1)));
    if (j % 2 === 0)
      line(Array.from({ length: 65 }, (_, k) => project(k / 32 - 1, a)));
  }
}
