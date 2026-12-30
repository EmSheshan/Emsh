// wash.js — the habitats change the way watercolor does: the next painting
// bleeds in from a few wet spots, pale at its edge and darker where pigment
// gathers, while the last one lifts off the paper ahead of it. One WebGL canvas
// holds the picture all the time, so nothing is swapped at the end, and a wash
// started during another simply runs over whatever is there.

const VS = `#version 300 es
in vec2 a; out vec2 u; void main() { u = a; gl_Position = vec4(a * 2. - 1., 0, 1); }`;
const FS = `#version 300 es
precision highp float;
in vec2 u; out vec4 o;
uniform sampler2D was, next;
uniform vec4 fit;      // where the next picture's corner and size fall, as object-fit: cover
uniform vec3 paper;
uniform vec2 seed;
uniform float t, wide;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float cloud(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.; a *= .5; } return s; }
void main() {
  vec2 v = vec2(u.x, 1. - u.y), p = v * vec2(wide, 1.);
  vec3 fresh = texture(next, fit.xy + v * fit.zw).rgb;
  if (t >= 1.) { o = vec4(fresh, 1); return; }
  vec3 old = texture(was, u).rgb;
  // how late the water gets here: distance to the nearest wet spot, its edge feathered by the paper
  vec2 warp = vec2(cloud(p * 2.6 + seed), cloud(p * 2.6 + seed + 31.)) - .5;
  float d = 9.;
  for (int i = 0; i < 6; i++) {
    float k = float(i);
    vec2 spot = vec2((mod(k, 3.) + .2 + .6 * hash(seed + k)) / 3. * wide, (floor(k / 3.) + .15 + .7 * hash(seed + k + 9.)) / 2.);
    d = min(d, distance(p + warp * .55, spot) + .22 * hash(seed + k + 4.));
  }
  d += (cloud(p * 9. + seed) - .5) * .16;
  float water = t * 1.6 - .1, in_ = water - d;
  float laid = smoothstep(-.012, .05, in_);                     // the wash itself
  float full = smoothstep(.02, .5, in_);                        // pigment settling after it
  float rim = smoothstep(-.012, .012, in_) * smoothstep(.075, .012, in_) * (1. - smoothstep(.75, 1., t));
  float lift = smoothstep(-.42, 0., in_);                       // the last picture thinning ahead of it
  vec3 wash = mix(mix(fresh, paper, .5), fresh, full);
  wash *= 1. - .2 * rim;
  o = vec4(mix(mix(old, paper, lift * .5), wash, laid), 1);
}`;

/** A painting surface filling `stage`; null where WebGL is missing. show(img) washes a picture in. */
export function washes(stage, { focus = [0.5, 0.62] } = {}) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) return null;
  canvas.className = "hero-wash";
  canvas.setAttribute("aria-hidden", "true");
  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(program, s);
  }
  gl.bindAttribLocation(program, 0, "a");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(["was", "next", "fit", "paper", "seed", "t", "wide"].map((k) => [k, gl.getUniformLocation(program, k)]));
  gl.uniform1i(at.was, 0);
  gl.uniform1i(at.next, 1);

  const texture = (mip) => {
    const x = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, x);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return x;
  };
  const ink = getComputedStyle(stage).backgroundColor.match(/[\d.]+/g)?.map(Number) ?? [245, 243, 228];
  const paper = ink.slice(0, 3).map((v) => v / 255);
  gl.uniform3f(at.paper, ...paper);
  gl.activeTexture(gl.TEXTURE1);
  const next = texture(true);
  let size = [1, 1];
  const blank = new Uint8Array([...ink.slice(0, 3).map(Math.round), 255]);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, blank);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE0);
  // Two sheets: what was on the paper when a wash began is copied from one to the other.
  let sheets = [texture(), texture()];
  const frame = gl.createFramebuffer();
  let t = 1, raf = 0;

  const lay = () => {
    const w = canvas.width, h = canvas.height, [iw, ih] = size, k = Math.max(w / iw, h / ih);
    const fw = w / (iw * k), fh = h / (ih * k);
    gl.viewport(0, 0, w, h);
    gl.uniform4f(at.fit, (1 - fw) * focus[0], (1 - fh) * focus[1], fw, fh);
    gl.uniform1f(at.wide, w / h);
    gl.uniform1f(at.t, t);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const measure = () => {
    const q = Math.min(devicePixelRatio || 1, 2), w = stage.clientWidth, h = stage.clientHeight, k = Math.min(q, 1400 / w);
    const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    if (canvas.width === cw && canvas.height === ch) return;
    canvas.width = cw;
    canvas.height = ch;
    for (const s of sheets) {
      gl.bindTexture(gl.TEXTURE_2D, s);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    cancelAnimationFrame(raf);
    t = 1;
    gl.bindTexture(gl.TEXTURE_2D, sheets[0]);
    lay();
  };
  canvas.addEventListener("emsh:draw", lay);   // someone wants to copy it (leave.js)
  stage.prepend(canvas);
  measure();
  new ResizeObserver(measure).observe(stage);
  canvas.addEventListener("webglcontextlost", () => stage.classList.remove("has-wash"));
  stage.classList.add("has-wash");

  return {
    show(img, ms = 1200) {
      cancelAnimationFrame(raf);
      // Keep what is on the paper now, half-finished washes included.
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheets[1], 0);
      lay();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      sheets.reverse();
      gl.bindTexture(gl.TEXTURE_2D, sheets[0]);
      gl.activeTexture(gl.TEXTURE1);
      if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, blank);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0);
      size = img ? [img.naturalWidth, img.naturalHeight] : [1, 1];
      gl.uniform2f(at.seed, Math.random() * 40, Math.random() * 40);
      if (!ms) { t = 1; return lay(); }
      let from = 0;
      const step = (now) => {
        from ||= now;
        const x = Math.min(1, (now - from) / ms);
        t = x < 1 ? 1 - (1 - x) ** 1.35 : 1;   // quick to spread, slow to settle
        lay();
        if (x < 1) raf = requestAnimationFrame(step);
      };
      t = 0;
      lay();
      raf = requestAnimationFrame(step);
    },
  };
}
