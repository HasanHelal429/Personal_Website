"use strict";
const M = window.META;
const $ = (id) => document.getElementById(id);
const canvas = $("globe");
const gl = canvas.getContext("webgl", { antialias: true, preserveDrawingBuffer: true });
if (!gl) $("readout").textContent = "This page needs WebGL.";

// colour scales: [position, r, g, b]
const DIVERGING = [
  [0, 8, 48, 107],
  [0.25, 42, 111, 219],
  [0.5, 232, 232, 230],
  [0.75, 217, 72, 15],
  [1, 107, 36, 0],
];
const BLUES = [
  [0, 22, 42, 62],
  [0.12, 60, 110, 180],
  [0.45, 90, 165, 235],
  [1, 235, 248, 255],
];
const GRAYS = [
  [0, 24, 34, 48],
  [1, 240, 240, 238],
];
const SCALES = {
  temp: { map: DIVERGING, lo: -45, hi: 45, unit: "°C", diff: 15 },
  rain: { map: BLUES, lo: 0, hi: 30, unit: "mm/day", diff: 15 },
  pres: { map: DIVERGING, lo: 973, hi: 1053, unit: "hPa", diff: 20 },
  cloud: { map: GRAYS, lo: 0, hi: 1, unit: "", diff: 1 },
};

const VS = "attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }";
const FS = `
  precision highp float;
  uniform vec2 size; uniform float lon0, lat0, zoom, iso, tint;
  uniform sampler2D field, lines, land, ramp;
  const float PI = 3.14159265;
  void main() {
    vec2 q = (gl_FragCoord.xy - 0.5 * size) / (0.46 * min(size.x, size.y) * zoom);
    float r2 = dot(q, q);
    if (r2 > 1.0) { gl_FragColor = vec4(vec3(0.05, 0.06, 0.07) + 0.12 * exp(-30.0 * (sqrt(r2) - 1.0)) * vec3(0.4, 0.6, 1.0), 1.0); return; }
    float z = sqrt(1.0 - r2);
    float y = q.y * cos(lat0) + z * sin(lat0);
    float zz = z * cos(lat0) - q.y * sin(lat0);
    float lat = asin(clamp(y, -1.0, 1.0));
    float lon = lon0 + atan(q.x, zz);
    vec2 uv = vec2(fract(lon / (2.0 * PI) + 0.5), 0.5 - lat / PI);
    float value = texture2D(field, uv).r;
    vec3 c = texture2D(ramp, vec2(value, 0.5)).rgb;
    vec2 e = vec2(0.0022, 0.0034);
    float l = texture2D(land, uv).r;
    float coast = step(0.5, l) != step(0.5, texture2D(land, uv + vec2(e.x, 0.0)).r) ||
                  step(0.5, l) != step(0.5, texture2D(land, uv + vec2(0.0, e.y)).r) ? 1.0 : 0.0;
    if (iso > 0.5) {
      float a = floor(texture2D(lines, uv).r * 15.0);
      float b = floor(texture2D(lines, uv + vec2(e.x, 0.0)).r * 15.0);
      float d = floor(texture2D(lines, uv + vec2(0.0, e.y)).r * 15.0);
      if (a != b || a != d) c = mix(c, vec3(0.1), 0.45);
    }
    c = mix(c, vec3(0.45, 0.43, 0.28), 0.55 * tint * step(0.5, l) * (1.0 - smoothstep(0.0, 0.25, value)));
    c = mix(c, vec3(0.0), 0.75 * coast);
    gl_FragColor = vec4(c * (0.55 + 0.45 * z), 1.0);
  }`;

function shader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
const program = gl.createProgram();
gl.attachShader(program, shader(gl.VERTEX_SHADER, VS));
gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FS));
gl.linkProgram(program);
gl.useProgram(program);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
const p = gl.getAttribLocation(program, "p");
gl.enableVertexAttribArray(p);
gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
const U = (n) => gl.getUniformLocation(program, n);

const textures = ["field", "lines", "land", "ramp"].map((name, unit) => {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.uniform1i(U(name), unit);
  return t;
});
function upload(unit, bytes, w, h, format) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
  gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, format, gl.UNSIGNED_BYTE, bytes);
}

// monthly image -> bytes, loaded once and cached
const cache = new Map();
function image(name) {
  if (!cache.has(name)) {
    cache.set(
      name,
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const ctx = c.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(img, 0, 0);
          const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
          const out = new Uint8Array(c.width * c.height);
          for (let i = 0; i < out.length; i++) out[i] = rgba[4 * i];
          resolve(out);
        };
        img.onerror = () => {
          cache.delete(name);
          reject(new Error(name));
        };
        img.src = `data/${name}.png`;
      })
    );
  }
  return cache.get(name);
}

// physical values of one day
async function values(source, variable, dates, day) {
  const month = dates[day].slice(0, 7);
  const first = dates.findIndex((d) => d.startsWith(month));
  const bytes = await image(`${source}_${variable}_${month}`);
  const n = M.nlon * M.nlat,
    offset = (day - first) * n;
  const [lo, hi] = M.ranges[variable];
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = lo + ((hi - lo) * bytes[offset + i]) / 255;
    out[i] = variable === "rain" ? v * v : v;
  }
  return out;
}

const view = { lon: (-100 * Math.PI) / 180, lat: (30 * Math.PI) / 180, zoom: 1 };
let shown = null,
  request = 0;

function scaleFor(variable, difference) {
  const s = SCALES[variable];
  return difference ? { map: DIVERGING, lo: -s.diff, hi: s.diff, unit: s.unit } : s;
}
function rampBytes(stops) {
  const out = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 1;
    while (stops[k][0] < t) k++;
    const a = stops[k - 1],
      b = stops[k],
      w = (t - a[0]) / (b[0] - a[0]);
    for (let c = 0; c < 3; c++) out[3 * i + c] = a[c + 1] + w * (b[c + 1] - a[c + 1]);
  }
  return out;
}

async function update() {
  const mine = ++request;
  const source = $("source").value;
  const future = source === "future";
  const difference = source === "diff";
  // observations have no cloud field
  const noCloud = source === "obs" || difference;
  $("variable").querySelector('[value="cloud"]').disabled = noCloud;
  if (noCloud && $("variable").value === "cloud") $("variable").value = "temp";
  const variable = $("variable").value;
  const dates = future ? M.future : M.past;
  $("day").max = dates.length - 1;
  const day = Math.min(+$("day").value, dates.length - 1);
  const main = difference ? "sim" : source;
  try {
    const data = await values(main, variable, dates, day);
    if (difference) {
      const obs = await values("obs", variable, dates, day);
      for (let i = 0; i < data.length; i++) data[i] -= obs[i];
    }
    const pressure = await values(main, "pres", dates, day);
    if (mine !== request) return;
    const s = scaleFor(variable, difference);
    const bytes = Uint8Array.from(data, (v) => 255 * Math.min(1, Math.max(0, (v - s.lo) / (s.hi - s.lo))));
    upload(0, bytes, M.nlon, M.nlat, gl.LUMINANCE);
    // one isobar every 8 hPa between 940 and 1060
    upload(
      1,
      Uint8Array.from(pressure, (v) => 255 * Math.min(1, Math.max(0, (v - 940) / 120))),
      M.nlon,
      M.nlat,
      gl.LUMINANCE
    );
    upload(3, rampBytes(s.map), 256, 1, gl.RGB);
    shown = { data, unit: s.unit };
    $("date").textContent = new Date(dates[day] + "T12:00Z").toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    $("note").textContent = future ? "Model experiment, not a forecast" : "";
    $("lo").textContent = `${s.lo} ${s.unit}`;
    $("hi").textContent = `${s.hi} ${s.unit}`;
    const ctx = $("bar").getContext("2d"),
      px = ctx.createImageData(256, 1),
      ramp = rampBytes(s.map);
    for (let i = 0; i < 256; i++) px.data.set([ramp[3 * i], ramp[3 * i + 1], ramp[3 * i + 2], 255], 4 * i);
    ctx.putImageData(px, 0, 0);
    draw();
  } catch (err) {
    $("readout").textContent = `Could not load ${err.message}. Serve this folder over http, not file://.`;
  }
}

function draw() {
  if (!shown) return;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(canvas.clientWidth * scale),
    h = Math.round(canvas.clientHeight * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  gl.viewport(0, 0, w, h);
  gl.uniform2f(U("size"), w, h);
  gl.uniform1f(U("lon0"), view.lon);
  gl.uniform1f(U("lat0"), view.lat);
  gl.uniform1f(U("zoom"), view.zoom);
  gl.uniform1f(U("iso"), $("isobars").checked ? 1 : 0);
  gl.uniform1f(U("tint"), $("variable").value === "rain" && $("source").value !== "diff" ? 1 : 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// value under the pointer
function probe(event) {
  if (!shown) return;
  const box = canvas.getBoundingClientRect();
  const radius = 0.46 * Math.min(box.width, box.height) * view.zoom;
  const x = (event.clientX - box.left - box.width / 2) / radius;
  const y = (box.height / 2 - (event.clientY - box.top)) / radius;
  if (x * x + y * y > 1) {
    $("readout").textContent = "";
    return;
  }
  const z = Math.sqrt(1 - x * x - y * y);
  const lat = Math.asin(y * Math.cos(view.lat) + z * Math.sin(view.lat));
  let lon = view.lon + Math.atan2(x, z * Math.cos(view.lat) - y * Math.sin(view.lat));
  lon = ((((lon * 180) / Math.PI + 180) % 360) + 360) % 360;
  const i = Math.min(M.nlon - 1, Math.floor((lon / 360) * M.nlon));
  const j = Math.min(M.nlat - 1, Math.floor((0.5 - lat / Math.PI) * M.nlat));
  const la = (lat * 180) / Math.PI,
    lo = lon - 180;
  $("readout").textContent =
    `${Math.abs(la).toFixed(0)}°${la >= 0 ? "N" : "S"} ` +
    `${Math.abs(lo).toFixed(0)}°${lo >= 0 ? "E" : "W"}: ${shown.data[j * M.nlon + i].toFixed(1)} ${shown.unit}`;
}

let drag = null;
canvas.addEventListener("pointerdown", (e) => {
  drag = [e.clientX, e.clientY];
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointerup", () => (drag = null));
canvas.addEventListener("pointermove", (e) => {
  if (drag) {
    const k = 0.005 / view.zoom;
    view.lon -= (e.clientX - drag[0]) * k;
    view.lat = Math.max(-1.5, Math.min(1.5, view.lat + (e.clientY - drag[1]) * k));
    drag = [e.clientX, e.clientY];
    draw();
  }
  probe(e);
});
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    view.zoom = Math.max(0.7, Math.min(4, view.zoom * Math.exp(-e.deltaY * 0.001)));
    draw();
  },
  { passive: false }
);

let timer = null;
function step() {
  const slider = $("day");
  slider.value = (+slider.value + 1) % (+slider.max + 1);
  update();
}
$("play").addEventListener("click", () => {
  if (timer) {
    clearInterval(timer);
    timer = null;
    $("play").textContent = "Play";
  } else {
    timer = setInterval(step, 160);
    $("play").textContent = "Pause";
  }
});
for (const id of ["source", "variable", "day"]) $(id).addEventListener("input", update);
$("isobars").addEventListener("change", draw);
window.addEventListener("resize", draw);

// optional link to a view, e.g. index.html#source=diff&variable=temp&day=180
const link = new URLSearchParams(location.hash.slice(1));
$("day").max = M.past.length - 1;
for (const id of ["source", "variable", "day"]) if (link.has(id)) $(id).value = link.get(id);
image("land").then((bytes) => {
  upload(2, bytes, M.nlon, M.nlat, gl.LUMINANCE);
  update();
});
