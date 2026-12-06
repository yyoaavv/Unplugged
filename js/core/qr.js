/* Minimal QR Code encoder (byte mode, error correction levels L and M, versions 1-40). */
(function (root) {
  "use strict";
  var QR = (function () {
    var ECC = [
      [
        -1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30,
        30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30
      ],
      [
        -1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28,
        28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28
      ]
    ];
    var BLK = [
      [
        -1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18,
        19, 19, 20, 21, 22, 24, 25
      ],
      [
        -1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29,
        31, 33, 35, 37, 38, 40, 43, 45, 47, 49
      ]
    ];
    var FMT = [1, 0]; /* format bits for L and M */
    function raw(v) {
      var r = (16 * v + 128) * v + 64;
      if (v >= 2) {
        var a = Math.floor(v / 7) + 2;
        r -= (25 * a - 10) * a - 55;
        if (v >= 7) r -= 36;
      }
      return r;
    }
    function dataCw(v, l) {
      return Math.floor(raw(v) / 8) - ECC[l][v] * BLK[l][v];
    }
    function mul(x, y) {
      var z = 0,
        i;
      for (i = 7; i >= 0; i--) {
        z = (z << 1) ^ ((z >>> 7) * 0x11d);
        z ^= ((y >>> i) & 1) * x;
      }
      return z;
    }
    function rsDiv(deg) {
      var r = [],
        i,
        j,
        root = 1;
      for (i = 0; i < deg - 1; i++) r.push(0);
      r.push(1);
      for (i = 0; i < deg; i++) {
        for (j = 0; j < r.length; j++) {
          r[j] = mul(r[j], root);
          if (j + 1 < r.length) r[j] ^= r[j + 1];
        }
        root = mul(root, 2);
      }
      return r;
    }
    function rsRem(data, div) {
      var r = div.map(function () {
        return 0;
      });
      data.forEach(function (b) {
        var f = b ^ r.shift();
        r.push(0);
        div.forEach(function (c, i) {
          r[i] ^= mul(c, f);
        });
      });
      return r;
    }
    function bit(x, i) {
      return ((x >>> i) & 1) !== 0;
    }
    function build(bytes, l) {
      var ver, cc;
      for (ver = 1; ver <= 40; ver++) {
        cc = ver < 10 ? 8 : 16;
        if (bytes.length < 1 << cc && 4 + cc + bytes.length * 8 <= dataCw(ver, l) * 8) break;
      }
      if (ver > 40) return null;
      var bits = [];
      function put(v, n) {
        for (var i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1);
      }
      put(4, 4);
      put(bytes.length, cc);
      bytes.forEach(function (b) {
        put(b, 8);
      });
      var cap = dataCw(ver, l) * 8;
      put(0, Math.min(4, cap - bits.length));
      while (bits.length % 8) bits.push(0);
      var data = [],
        i,
        j;
      for (i = 0; i < bits.length; i += 8) {
        var b = 0;
        for (j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
        data.push(b);
      }
      for (i = 0; data.length < dataCw(ver, l); i++) data.push(i % 2 ? 0x11 : 0xec);
      /* ecc + interleave */
      var nb = BLK[l][ver],
        el = ECC[l][ver],
        rc = Math.floor(raw(ver) / 8),
        ns = nb - (rc % nb),
        sl = Math.floor(rc / nb),
        div = rsDiv(el),
        blocks = [],
        off = 0;
      for (i = 0; i < nb; i++) {
        var k = sl - el + (i < ns ? 0 : 1),
          dat = data.slice(off, off + k);
        off += k;
        var ecc = rsRem(dat, div);
        if (i < ns) dat.push(0);
        blocks.push(dat.concat(ecc));
      }
      var out = [];
      for (i = 0; i < blocks[0].length; i++)
        for (j = 0; j < nb; j++) if (i !== sl - el || j >= ns) out.push(blocks[j][i]);
      /* matrix */
      var size = ver * 4 + 17,
        m = [],
        fn = [],
        y,
        x;
      for (y = 0; y < size; y++) {
        m.push(new Array(size).fill(false));
        fn.push(new Array(size).fill(false));
      }
      function setFn(x, y, d) {
        m[y][x] = d;
        fn[y][x] = true;
      }
      for (i = 0; i < size; i++) {
        setFn(6, i, i % 2 === 0);
        setFn(i, 6, i % 2 === 0);
      }
      function finder(cx, cy) {
        var dx, dy;
        for (dy = -4; dy <= 4; dy++)
          for (dx = -4; dx <= 4; dx++) {
            var d = Math.max(Math.abs(dx), Math.abs(dy)),
              xx = cx + dx,
              yy = cy + dy;
            if (xx >= 0 && xx < size && yy >= 0 && yy < size) setFn(xx, yy, d !== 2 && d !== 4);
          }
      }
      finder(3, 3);
      finder(size - 4, 3);
      finder(3, size - 4);
      var al = [];
      if (ver > 1) {
        var na = Math.floor(ver / 7) + 2,
          step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
        al = [6];
        for (var pos = size - 7; al.length < na; pos -= step) al.splice(1, 0, pos);
      }
      for (i = 0; i < al.length; i++)
        for (j = 0; j < al.length; j++) {
          if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) continue;
          for (var ay = -2; ay <= 2; ay++)
            for (var ax = -2; ax <= 2; ax++) setFn(al[i] + ax, al[j] + ay, Math.max(Math.abs(ax), Math.abs(ay)) !== 1);
        }
      function drawFormat(mask) {
        var d = (FMT[l] << 3) | mask,
          r = d,
          n;
        for (n = 0; n < 10; n++) r = (r << 1) ^ ((r >>> 9) * 0x537);
        var bs = ((d << 10) | r) ^ 0x5412;
        for (n = 0; n <= 5; n++) setFn(8, n, bit(bs, n));
        setFn(8, 7, bit(bs, 6));
        setFn(8, 8, bit(bs, 7));
        setFn(7, 8, bit(bs, 8));
        for (n = 9; n < 15; n++) setFn(14 - n, 8, bit(bs, n));
        for (n = 0; n < 8; n++) setFn(size - 1 - n, 8, bit(bs, n));
        for (n = 8; n < 15; n++) setFn(8, size - 15 + n, bit(bs, n));
        setFn(8, size - 8, true);
      }
      drawFormat(0);
      if (ver >= 7) {
        var vr = ver,
          n2;
        for (n2 = 0; n2 < 12; n2++) vr = (vr << 1) ^ ((vr >>> 11) * 0x1f25);
        var vb = (ver << 12) | vr;
        for (n2 = 0; n2 < 18; n2++) {
          var a = size - 11 + (n2 % 3),
            b2 = Math.floor(n2 / 3);
          setFn(a, b2, bit(vb, n2));
          setFn(b2, a, bit(vb, n2));
        }
      }
      /* codewords */
      var idx = 0;
      for (var right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (var vert = 0; vert < size; vert++)
          for (j = 0; j < 2; j++) {
            var xx2 = right - j,
              up = ((right + 1) & 2) === 0,
              yy2 = up ? size - 1 - vert : vert;
            if (!fn[yy2][xx2] && idx < out.length * 8) {
              m[yy2][xx2] = bit(out[idx >>> 3], 7 - (idx & 7));
              idx++;
            }
          }
      }
      function mask(mk) {
        for (var yy = 0; yy < size; yy++)
          for (var xx = 0; xx < size; xx++) {
            var inv;
            switch (mk) {
              case 0:
                inv = (xx + yy) % 2 === 0;
                break;
              case 1:
                inv = yy % 2 === 0;
                break;
              case 2:
                inv = xx % 3 === 0;
                break;
              case 3:
                inv = (xx + yy) % 3 === 0;
                break;
              case 4:
                inv = (Math.floor(xx / 3) + Math.floor(yy / 2)) % 2 === 0;
                break;
              case 5:
                inv = ((xx * yy) % 2) + ((xx * yy) % 3) === 0;
                break;
              case 6:
                inv = (((xx * yy) % 2) + ((xx * yy) % 3)) % 2 === 0;
                break;
              default:
                inv = (((xx + yy) % 2) + ((xx * yy) % 3)) % 2 === 0;
            }
            if (!fn[yy][xx] && inv) m[yy][xx] = !m[yy][xx];
          }
      }
      function penalty() {
        var p = 0,
          yy,
          xx,
          run,
          line,
          i2,
          dark = 0;
        function scan(get) {
          var ln = [],
            k;
          for (k = 0; k < size; k++) ln.push(get(k) ? 1 : 0);
          var r = 1;
          for (k = 1; k <= size; k++) {
            if (k < size && ln[k] === ln[k - 1]) r++;
            else {
              if (r >= 5) p += 3 + (r - 5);
              r = 1;
            }
          }
          for (k = 0; k + 11 <= size; k++) {
            var A = true,
              B = true,
              t;
            for (t = 0; t < 11; t++) {
              if (ln[k + t] !== [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0][t]) A = false;
              if (ln[k + t] !== [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1][t]) B = false;
            }
            if (A || B) p += 40;
          }
        }
        for (yy = 0; yy < size; yy++)
          scan(function (k) {
            return m[yy][k];
          });
        for (xx = 0; xx < size; xx++)
          scan(function (k) {
            return m[k][xx];
          });
        for (yy = 0; yy < size - 1; yy++)
          for (xx = 0; xx < size - 1; xx++) {
            var c = m[yy][xx];
            if (c === m[yy][xx + 1] && c === m[yy + 1][xx] && c === m[yy + 1][xx + 1]) p += 3;
          }
        for (yy = 0; yy < size; yy++) for (xx = 0; xx < size; xx++) if (m[yy][xx]) dark++;
        var tot = size * size;
        p += (Math.ceil(Math.abs(dark * 20 - tot * 10) / tot) - 1) * 10;
        return p;
      }
      var best = 0,
        bp = 1e9,
        mk;
      for (mk = 0; mk < 8; mk++) {
        mask(mk);
        drawFormat(mk);
        var pe = penalty();
        if (pe < bp) {
          bp = pe;
          best = mk;
        }
        mask(mk);
      }
      mask(best);
      drawFormat(best);
      return { size: size, version: ver, modules: m };
    }
    /* try level M first (sturdier), fall back to L for larger payloads */
    function encode(bytes) {
      return build(bytes, 1) || build(bytes, 0);
    }
    return { encode: encode, build: build };
  })();
  if (typeof module === "object" && module.exports) module.exports = QR;
  else {
    root.UP = root.UP || {};
    root.UP.QR = QR;
  }
})(this);
