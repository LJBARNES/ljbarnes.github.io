/* =========================================================
   Animated radio-jet banner, drawn in matplotlib's "inferno" colour map.
   Any <canvas class="jet-canvas"> on a page gets its own animation.
   Settings you might want to tweak are in SETTINGS below.
   ========================================================= */
(function () {
  var SETTINGS = {
    pixelScale: 4,        // simulation runs at 1/4 screen resolution, then is smoothed up
    jetLength: 0.36,      // how far each jet reaches, as a fraction of the banner width
    jetSpeed: 1.15,       // how fast material travels down the jets
    emitPerFrame: 9,      // particles launched per jet per frame (more = brighter, slower)
    lifetime: 300,        // frames a particle lives in the lobes
    brightness: 0.55      // overall brightness
  };

  // inferno colour map: 256 colours, from matplotlib
  var HEX = "00000401000501010601010802010a02020c02020e03021004031204031405041706041907051b08051d09061f0a07220b07240c08260d08290e092b10092d110a30120a32140b34150b37160b39180c3c190c3e1b0c411c0c431e0c451f0c48210c4a230c4c240c4f260c51280b53290b552b0b572d0b592f0a5b310a5c320a5e340a5f3609613809623909633b09643d09653e0966400a67420a68440a68450a69470b6a490b6a4a0c6b4c0c6b4d0d6c4f0d6c510e6c520e6d540f6d550f6d57106e59106e5a116e5c126e5d126e5f136e61136e62146e64156e65156e67166e69166e6a176e6c186e6d186e6f196e71196e721a6e741a6e751b6e771c6d781c6d7a1d6d7c1d6d7d1e6d7f1e6c801f6c82206c84206b85216b87216b88226a8a226a8c23698d23698f24699025689225689326679526679727669827669a28659b29649d29649f2a63a02a63a22b62a32c61a52c60a62d60a82e5fa92e5eab2f5ead305dae305cb0315bb1325ab3325ab43359b63458b73557b93556ba3655bc3754bd3853bf3952c03a51c13a50c33b4fc43c4ec63d4dc73e4cc83f4bca404acb4149cc4248ce4347cf4446d04545d24644d34743d44842d54a41d74b3fd84c3ed94d3dda4e3cdb503bdd513ade5238df5337e05536e15635e25734e35933e45a31e55c30e65d2fe75e2ee8602de9612bea632aeb6429eb6628ec6726ed6925ee6a24ef6c23ef6e21f06f20f1711ff1731df2741cf3761bf37819f47918f57b17f57d15f67e14f68013f78212f78410f8850ff8870ef8890cf98b0bf98c0af98e09fa9008fa9207fa9407fb9606fb9706fb9906fb9b06fb9d07fc9f07fca108fca309fca50afca60cfca80dfcaa0ffcac11fcae12fcb014fcb216fcb418fbb61afbb81dfbba1ffbbc21fbbe23fac026fac228fac42afac62df9c72ff9c932f9cb35f8cd37f8cf3af7d13df7d340f6d543f6d746f5d949f5db4cf4dd4ff4df53f4e156f3e35af3e55df2e661f2e865f2ea69f1ec6df1ed71f1ef75f1f179f2f27df2f482f3f586f3f68af4f88ef5f992f6fa96f8fb9af9fc9dfafda1fcffa4";
  var LUT = new Uint8ClampedArray(768);
  for (var i = 0; i < 768; i++) LUT[i] = parseInt(HEX.substr(i * 2, 2), 16);

  function randn() { return (Math.random() + Math.random() + Math.random() - 1.5) * 1.15; }

  function Jet(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.off = document.createElement('canvas');
    this.octx = this.off.getContext('2d');
    this.stars = document.createElement('canvas');
    this.t = 0;
    this.running = false;
    this.resize();
  }

  Jet.prototype.resize = function () {
    var r = this.c.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.c.width = Math.max(1, Math.round(r.width * dpr));
    this.c.height = Math.max(1, Math.round(r.height * dpr));
    var W = this.W = Math.max(40, Math.round(r.width / SETTINGS.pixelScale));
    var H = this.H = Math.max(20, Math.round(r.height / SETTINGS.pixelScale));
    this.off.width = W; this.off.height = H;
    this.img = this.octx.createImageData(W, H);
    this.dens = new Float32Array(W * H);
    this.tmp = new Float32Array(W * H);
    this.cx = W * (parseFloat(this.c.dataset.core) || 0.5);
    this.cy = H * (parseFloat(this.c.dataset.y) || 0.4);
    this.L = Math.min(W * SETTINGS.jetLength, W * 0.48);
    this.spread = H * 0.22;
    this.p = [];
    // faint static star field, drawn at full resolution
    this.stars.width = this.c.width; this.stars.height = this.c.height;
    var s = this.stars.getContext('2d'), n = Math.round(this.c.width * this.c.height / 9000);
    for (var k = 0; k < n; k++) {
      var a = Math.random();
      s.fillStyle = 'rgba(' + (200 + Math.random() * 55 | 0) + ',' + (210 + Math.random() * 45 | 0) + ',255,' + (0.15 + a * a * 0.6) + ')';
      s.beginPath(); s.arc(Math.random() * this.c.width, Math.random() * this.c.height, (0.4 + a * 1.1) * dpr, 0, 6.283); s.fill();
    }
    // let the jets fill out before the first frame is shown
    for (var w = 0; w < 260; w++) this.step();
  };

  Jet.prototype.emit = function (side) {
    var wob = 0.035 * Math.sin(this.t * 0.013 + side * 1.7);           // slow precession
    var sp = SETTINGS.jetSpeed * (0.85 + Math.random() * 0.3);
    this.p.push({ x: this.cx, y: this.cy + randn() * 0.3, vx: side * sp, vy: side * sp * wob + randn() * 0.02,
                  side: side, age: 0, jet: true, w: 0.32 });
  };

  Jet.prototype.step = function () {
    this.t++;
    // emission comes in bursts, which travel down the jets as bright knots
    var burstL = 0.35 + 1.3 * Math.max(0, Math.sin(this.t * 0.07)),
        burstR = 0.35 + 1.3 * Math.max(0, Math.sin(this.t * 0.07 + 2.1));
    var nL = Math.round(SETTINGS.emitPerFrame * burstL), nR = Math.round(SETTINGS.emitPerFrame * burstR);
    for (var e = 0; e < nR; e++) this.emit(1);
    for (e = 0; e < nL; e++) this.emit(-1);
    var keep = [], L = this.L, cx = this.cx, cy = this.cy, t = this.t, spread = this.spread;
    for (var i = 0; i < this.p.length; i++) {
      var q = this.p[i];
      if (q.jet) {
        q.x += q.vx; q.y += q.vy;
        q.vy += randn() * 0.006;                                              // jet slowly widens
        if (Math.abs(q.x - cx) > L * (0.94 + Math.random() * 0.08)) {
          // hits the hotspot: turns around and spreads into the lobe (backflow)
          q.jet = false; q.w = 2.2;
          q.vx = -q.side * (0.03 + Math.random() * 0.26);
          q.vy = randn() * 0.34;
        }
        keep.push(q);
      } else {
        q.age++;
        q.vx *= 0.985; q.vy *= 0.968;
        q.vy += randn() * 0.026 + 0.01 * Math.sin(q.x * 0.21 + t * 0.017);   // turbulence
        q.vx += randn() * 0.02 + 0.010 * Math.cos(q.y * 0.27 - t * 0.013);
        q.vy -= (q.y - cy) / spread * 0.0065;                                    // gentle confinement
        q.x += q.vx; q.y += q.vy;
        q.w = 0.9 * Math.exp(-q.age / (SETTINGS.lifetime * 0.45)) + (q.age < 12 ? 1.4 * (1 - q.age / 12) : 0);
        var d = (q.x - cx) * q.side;
        if (q.age < SETTINGS.lifetime && d > L * 0.3) keep.push(q);
      }
    }
    this.p = keep;
  };

  Jet.prototype.render = function () {
    var W = this.W, H = this.H, D = this.dens, T = this.tmp, i, x, y;
    D.fill(0);
    for (i = 0; i < this.p.length; i++) {        // deposit particles (bilinear)
      var q = this.p[i], fx = q.x, fy = q.y, x0 = fx | 0, y0 = fy | 0;
      if (x0 < 0 || y0 < 0 || x0 >= W - 1 || y0 >= H - 1) continue;
      var ax = fx - x0, ay = fy - y0, w = q.w, o = y0 * W + x0;
      D[o] += w * (1 - ax) * (1 - ay); D[o + 1] += w * ax * (1 - ay);
      D[o + W] += w * (1 - ax) * ay;   D[o + W + 1] += w * ax * ay;
    }
    // core
    var cxi = this.cx | 0, cyi = this.cy | 0;
    for (y = -3; y <= 3; y++) for (x = -3; x <= 3; x++) {
      var o2 = (cyi + y) * W + cxi + x;
      if (o2 >= 0 && o2 < D.length) D[o2] += 9 * Math.exp(-(x * x + y * y) / 1.6);
    }
    // two passes of a small blur
    for (var pass = 0; pass < 2; pass++) {
      for (y = 0; y < H; y++) { var r = y * W;
        for (x = 1; x < W - 1; x++) T[r + x] = (D[r + x - 1] + D[r + x] * 2 + D[r + x + 1]) * 0.25; }
      for (y = 1; y < H - 1; y++) { var r2 = y * W;
        for (x = 0; x < W; x++) D[r2 + x] = (T[r2 + x - W] + T[r2 + x] * 2 + T[r2 + x + W]) * 0.25; }
    }
    // colour through inferno; faint emission is see-through so the stars show
    var px = this.img.data, g = SETTINGS.brightness;
    for (i = 0; i < D.length; i++) {
      var v = 1 - Math.exp(-D[i] * g), k = (v * 255) | 0, j = i * 4;
      px[j] = LUT[k * 3]; px[j + 1] = LUT[k * 3 + 1]; px[j + 2] = LUT[k * 3 + 2];
      px[j + 3] = Math.min(255, k * 4);
    }
    this.octx.putImageData(this.img, 0, 0);
    var ctx = this.ctx;
    ctx.clearRect(0, 0, this.c.width, this.c.height);
    ctx.drawImage(this.stars, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.off, 0, 0, this.c.width, this.c.height);
  };

  Jet.prototype.loop = function () {
    if (!this.running) return;
    this.step(); this.render();
    var self = this;
    requestAnimationFrame(function () { self.loop(); });
  };

  function init() {
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.querySelectorAll('canvas.jet-canvas').forEach(function (c) {
      var j = new Jet(c);
      j.render();
      if (still) return;
      // only animate while the banner is on screen
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting && !j.running) { j.running = true; j.loop(); }
          else if (!e.isIntersecting) j.running = false;
        });
      }).observe(c);
      var to;
      window.addEventListener('resize', function () {
        clearTimeout(to); to = setTimeout(function () { j.resize(); j.render(); }, 200);
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
