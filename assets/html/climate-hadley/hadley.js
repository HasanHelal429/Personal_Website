const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const NL = DATA.lat[2],
  NP = DATA.p[2],
  L = 46,
  B = 24,
  W = 1000,
  H = 340,
  N = 900,
  DAYS_PER_SECOND = 5;
const X = (f) => L + ((f + 90) / 180) * (W - L - 8),
  Y = (p) => 8 + ((p - 100) / 900) * (H - B - 8);
function sample(a, lat, p) {
  const x = Math.min(Math.max((lat - DATA.lat[0]) / DATA.lat[1], 0), NL - 1.001),
    y = Math.min(Math.max((p - DATA.p[0]) / DATA.p[1], 0), NP - 1.001);
  const i = x | 0,
    j = y | 0,
    fx = x - i,
    fy = y - j,
    v = (i, j) => a[j * NL + i];
  return (1 - fy) * ((1 - fx) * v(i, j) + fx * v(i + 1, j)) + fy * ((1 - fx) * v(i, j + 1) + fx * v(i + 1, j + 1));
}
// mass streamfunction [1e10 kg/s] -> latitude [deg/day] and pressure [hPa/day] motion
function velocity(psi, lat, p) {
  const C = (2 * Math.PI * 6.371e6 * Math.max(Math.cos((lat * Math.PI) / 180), 0.05)) / 9.81;
  const dp = (sample(psi, lat, p + 12) - sample(psi, lat, p - 12)) / 2400; // per Pa
  const dl = (sample(psi, lat + 1, p) - sample(psi, lat - 1, p)) / ((2 * Math.PI) / 180); // per radian
  const v = (1e10 * dp) / C,
    omega = (-1e10 * dl) / (C * 6.371e6);
  return [(((v / 6.371e6) * 180) / Math.PI) * 86400, (omega * 86400) / 100];
}
const spawn = () => ({ lat: -80 + 160 * Math.random(), p: 130 + 850 * Math.random(), age: Math.random() * 8 });
const panels = ["sim", "obs"].map((key) => ({
  key,
  ctx: document.getElementById(key).getContext("2d"),
  dots: Array.from({ length: N }, spawn),
  bg: document.createElement("canvas"),
}));
let month = 0,
  playing = true,
  last = 0,
  since = 0;

function shade(u) {
  const t = Math.max(-1, Math.min(1, u / 45)),
    c = t > 0 ? [224, 120, 48] : [64, 124, 224],
    a = Math.abs(t);
  return `rgb(${[13, 15, 20].map((b, k) => Math.round(b + (c[k] - b) * a * 0.75))})`;
}
function background(P) {
  P.bg.width = W;
  P.bg.height = H;
  const g = P.bg.getContext("2d"),
    u = DATA[P.key][month].u;
  g.fillStyle = "#0d0f14";
  g.fillRect(0, 0, W, H);
  for (let lat = -90; lat < 90; lat += 1.5)
    for (let p = 100; p < 1000; p += 15) {
      g.fillStyle = shade(sample(u, lat + 0.75, p + 7.5));
      g.fillRect(X(lat), Y(p), X(lat + 1.5) - X(lat) + 1, Y(p + 15) - Y(p) + 1);
    }
  g.fillStyle = "#9aa0ad";
  g.font = "12px system-ui";
  g.textAlign = "center";
  for (let lat = -90; lat <= 90; lat += 30)
    g.fillText(lat == 0 ? "Equator" : Math.abs(lat) + "°" + (lat < 0 ? "S" : "N"), Math.min(Math.max(X(lat), L + 12), W - 18), H - 8);
  g.textAlign = "right";
  for (const [p, h] of [
    [200, "12 km"],
    [500, "5.5 km"],
    [850, "1.5 km"],
  ])
    g.fillText(h, L - 6, Y(p) + 4);
}
function show(m) {
  month = m;
  document.getElementById("month").value = m;
  document.getElementById("name").textContent = MONTHS[m];
  panels.forEach((P) => {
    background(P);
    P.ctx.drawImage(P.bg, 0, 0);
  });
}
function step(dt) {
  // dt in model days
  for (const P of panels) {
    const psi = DATA[P.key][month].psi,
      g = P.ctx;
    g.globalAlpha = 0.09;
    g.drawImage(P.bg, 0, 0);
    g.globalAlpha = 1; // fading trails
    g.strokeStyle = "rgba(255,255,255,0.75)";
    g.lineWidth = 1.3;
    g.beginPath();
    for (let n = 0; n < N; n++) {
      const d = P.dots[n],
        a = velocity(psi, d.lat, d.p),
        b = velocity(psi, d.lat + (a[0] * dt) / 2, d.p + (a[1] * dt) / 2);
      const lat = d.lat + b[0] * dt,
        p = d.p + b[1] * dt;
      d.age += dt / 5;
      if (d.age > 8 || p < 105 || p > 998 || Math.abs(lat) > 88) {
        P.dots[n] = spawn();
        P.dots[n].age = 0;
        continue;
      }
      g.moveTo(X(d.lat), Y(d.p));
      g.lineTo(X(lat), Y(p));
      d.lat = lat;
      d.p = p;
    }
    g.stroke();
  }
}
function frame(t) {
  const s = Math.min((t - last) / 1000, 0.05);
  last = t;
  since += s;
  if (playing && since > 4) {
    show((month + 1) % 12);
    since = 0;
  }
  step(s * DAYS_PER_SECOND);
  requestAnimationFrame(frame);
}
document.getElementById("month").oninput = (e) => {
  playing = false;
  label();
  show(+e.target.value);
};
const label = () => (document.getElementById("play").textContent = playing ? "Pause months" : "Play months");
document.getElementById("play").onclick = () => {
  playing = !playing;
  since = 0;
  label();
};
const q = new URLSearchParams(location.search);
show(+(q.get("month") || 1) - 1);
if (q.has("month")) {
  playing = false;
  label();
  for (let i = 0; i < 150; i++) step(0.25);
} // pre-drawn trails
requestAnimationFrame((t) => {
  last = t;
  requestAnimationFrame(frame);
});
