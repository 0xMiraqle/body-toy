import { VERTEX, FRAGMENT } from './shaders.js';
import { RIG } from './presets.js';

const { width: IW, height: IH, radius } = RIG;
const R = radius * IW;          // spring radius in photo pixels
const UNIT = R / 160;           // physics units -> photo pixels
const COLS = 200;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export function loadImage(src) {
  return new Promise((ok, fail) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => fail(new Error(`cannot load ${src}`));
    im.src = src;
  });
}

export class Renderer {
  constructor({ background, body, overlay }) {
    this.canvases = [background, body, overlay];
    this.bg = background.getContext('2d');
    this.fx = overlay.getContext('2d');
    this.gl = body.getContext('webgl', { antialias: true, premultipliedAlpha: false, alpha: true, preserveDrawingBuffer: true });
    if (!this.gl) throw new Error('WebGL is not available');
    this.ripples = [];
    this.scene = null;
    this.sceneImage = null;
    this.buildProgram();
    this.resize();
  }

  buildProgram() {
    const gl = this.gl, prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    this.u = {};
    for (let i = 0; i < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(prog, i);
      this.u[name] = gl.getUniformLocation(prog, name);
    }

    // Grid rows: dense over the photo, coarse above it and over the drawn half.
    const rows = [];
    for (let j = 0; j < 20; j++) rows.push(-1 + j / 20);
    for (let j = 0; j < 112; j++) rows.push(j / 112);
    for (let j = 0; j <= 24; j++) rows.push(1 + j / 24);
    const uv = [], idx = [];
    for (const y of rows) for (let i = 0; i <= COLS; i++) uv.push(i / COLS, y);
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < COLS; i++) {
      const a = j * (COLS + 1) + i, c = a + COLS + 1;
      idx.push(a, a + 1, c, a + 1, c + 1, c);
    }
    this.count = idx.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_uv');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  texture(image, unit) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  async load() {
    const [body, mask, charm] = await Promise.all([loadImage(RIG.image), loadImage(RIG.mask), loadImage('assets/logo.png')]);
    this.texture(body, 0);
    this.texture(mask, 1);
    this.charm = charm;
    this.ready = true;
  }

  async setScene(scene) {
    this.scene = scene;
    const image = scene.image ? await loadImage(scene.image) : null;
    if (this.scene !== scene) return; // another scene was picked while loading
    this.sceneImage = image;
    this.drawBackground();
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = innerWidth; this.h = innerHeight;
    for (const c of this.canvases) { c.width = Math.round(this.w * this.dpr); c.height = Math.round(this.h * this.dpr); }
    // Fill the frame so the body always runs past its edges.
    const { w, h } = this, portrait = h > w * 1.05;
    const s = portrait ? Math.max(w / (0.58 * IW), h / (1.98 * IH)) : Math.max(w / (1.02 * IW), h / (1.3 * IH));
    const top = Math.max(h - 1.9 * IH * s, h * 0.52 - 0.6 * IH * s);
    this.scale = s;
    this.ox = w / 2 - 0.5 * IW * s;
    this.oy = Math.min(-0.012 * IH * s, top);
    if (this.scene) this.drawBackground();
  }

  toImage(x, y) { return [(x - this.ox) / this.scale, (y - this.oy) / this.scale]; }
  toScreen(x, y) { return [x * this.scale + this.ox, y * this.scale + this.oy]; }
  toUnits(px) { return px / UNIT; }

  centre(i, ph) {
    const [cx, cy] = RIG.centres[i], s = ph.sides[i];
    return [cx * IW + s.x * UNIT, cy * IH + s.y * UNIT + ph.body.y * UNIT * 0.45];
  }

  hit(x, y, ph) {
    for (let i = 0; i < 2; i++) {
      const [cx, cy] = this.centre(i, ph);
      if (Math.hypot(x - cx, y - cy) < R * 1.15 * ph.size) return i;
    }
    return -1;
  }

  // CPU copy of the vertex shader, for things drawn on top of the body.
  warpPoint(px, py, ph) {
    let ox = 0, oy = 0;
    for (let i = 0; i < 2; i++) {
      const cx = RIG.centres[i][0] * IW, cy = RIG.centres[i][1] * IH;
      const Dx = ph.sides[i].x * UNIT, Dy = ph.sides[i].y * UNIT, dx = px - cx, dy = py - cy, n = Math.hypot(dx, dy * 1.05) / R;
      const w = (1 - smooth(0.3, 1.45, n)) * (0.28 + 0.72 * smooth(-1.15, 0.45, dy / R)) * (1 - 0.55 * smooth(0.45, 0.95, dy / R));
      const st = Math.max(-0.25, Math.min(0.25, Dy / (R * 2.6))), grow = (ph.size - 1) * (1 - smooth(0.15, 1.35, n));
      ox += Dx * w - dx * st * 0.45 * w + dx * grow;
      oy += Dy * w + dy * st * w + dy * grow;
    }
    const { breath, sway } = ph.idle, v = py / IH;
    const chest = Math.exp(-(((v - 0.6) / 0.28) ** 2)) * (1 - smooth(0.22, 0.36, Math.abs(px / IW - 0.5)));
    ox += (px - IW / 2) * breath * 0.007 * chest + sway * (1.15 - v * 0.55);
    oy += -breath * IH * 0.0065 * (1 - smooth(0.3, 1, v)) + (py - IH * 0.62) * breath * 0.005 * chest;
    return [px + ox, py + oy + ph.body.y * UNIT * 0.45];
  }

  drawBackground() {
    const { bg: c, w, h, sceneImage: im } = this;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (im) {
      const k = Math.max(w / im.width, h / im.height);
      c.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k);
      return;
    }
    // The grid from the logo: a magenta glow over purple wireframe hills.
    c.fillStyle = '#09021F'; c.fillRect(0, 0, w, h);
    const g = c.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, Math.max(w, h) * 0.6);
    g.addColorStop(0, '#A3179B'); g.addColorStop(0.35, '#4C0D73'); g.addColorStop(1, 'rgba(9,2,31,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const hor = h * 0.56, N = 26, M = 44;
    const at = (i, j) => {
      const z = (j / N) ** 2, u = i / M - 0.5, side = Math.min(1, Math.abs(u) * 2.4) ** 2;
      const hill = side * (0.6 + 0.4 * Math.sin(i * 0.8 + j * 0.5)) * h * 0.2 * (1 - z * 0.55);
      return [w / 2 + u * w * (1.15 + z * 2.2), hor + z * (h - hor) * 1.1 - hill];
    };
    c.lineWidth = 1;
    const line = (pts) => { c.beginPath(); pts.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
    for (let j = 0; j <= N; j++) { c.strokeStyle = `rgba(176,84,255,${0.16 + 0.3 * (j / N)})`; line(Array.from({ length: M + 1 }, (_, i) => at(i, j))); }
    c.strokeStyle = 'rgba(176,84,255,.24)';
    for (let i = 0; i <= M; i++) line(Array.from({ length: N + 1 }, (_, j) => at(i, j)));
  }

  draw(ph, look, dt) {
    if (!this.ready) return;
    const { gl, u } = this, { sides, idle } = ph, [c0, c1] = RIG.centres;
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1i(u.u_tex, 0); gl.uniform1i(u.u_mask, 1);
    gl.uniform2f(u.u_res, this.w, this.h);
    gl.uniform2f(u.u_img, IW, IH);
    gl.uniform2f(u.u_off, this.ox, this.oy);
    gl.uniform1f(u.u_scale, this.scale);
    gl.uniform2f(u.u_c0, c0[0] * IW, c0[1] * IH);
    gl.uniform2f(u.u_c1, c1[0] * IW, c1[1] * IH);
    gl.uniform2f(u.u_d0, sides[0].x * UNIT, sides[0].y * UNIT);
    gl.uniform2f(u.u_d1, sides[1].x * UNIT, sides[1].y * UNIT);
    gl.uniform1f(u.u_r, R);
    gl.uniform1f(u.u_size, ph.size);
    gl.uniform1f(u.u_body, ph.body.y * UNIT * 0.45);
    gl.uniform1f(u.u_breath, idle.breath);
    gl.uniform1f(u.u_sway, idle.sway);
    gl.uniform2f(u.u_armL, ...idle.armL);
    gl.uniform2f(u.u_armR, ...idle.armR);
    gl.uniform3fv(u.u_k1, rgb(look.color));
    gl.uniform3fv(u.u_k2, rgb(look.second));
    gl.uniform3fv(u.u_kt, rgb(look.trim));
    gl.uniform1f(u.u_pat, look.pattern);
    gl.uniform1f(u.u_shine, look.shine);
    gl.uniform3fv(u.u_ll, this.scene.left);
    gl.uniform3fv(u.u_lr, this.scene.right);
    gl.uniform3fv(u.u_amb, this.scene.ambient);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);

    const fx = this.fx;
    fx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    fx.clearRect(0, 0, this.w, this.h);
    this.drawCharm(ph);
    this.ripples = this.ripples.filter((r) => (r.t += dt) < 0.6);
    for (const r of this.ripples) {
      const [x, y] = this.toScreen(r.x, r.y);
      fx.strokeStyle = `rgba(255,255,255,${(1 - r.t / 0.6) * 0.7})`; fx.lineWidth = 3;
      fx.beginPath(); fx.arc(x, y, 18 + r.t * 130, 0, 7); fx.stroke();
    }
  }

  drawCharm(ph) {
    const [ax, ay] = this.toScreen(...this.warpPoint(RIG.charm[0] * IW, RIG.charm[1] * IH, ph));
    const k = (this.scale * IW) / 1920, r = 32 * k, a = ph.charm.a, c = this.fx;
    const x = ax + Math.sin(a) * (34 * k + r), y = ay + Math.cos(a) * (34 * k + r);
    c.save();
    c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 10 * k; c.shadowOffsetY = 6 * k;
    c.strokeStyle = '#C9921F'; c.lineWidth = 3.2 * k; c.lineCap = 'round';
    c.beginPath(); c.moveTo(ax, ay); c.lineTo(x - Math.sin(a) * r, y - Math.cos(a) * r); c.stroke();
    c.fillStyle = '#FFB627'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.shadowColor = 'transparent';
    c.beginPath(); c.arc(x, y, r * 0.86, 0, 7); c.clip();
    // The logo has a dark margin, so zoom past it.
    const d = r * 2.1; c.drawImage(this.charm, x - d / 2, y - d / 2, d, d);
    c.restore();
  }
}
