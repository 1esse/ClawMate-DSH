/**
 * ClawMate dsh-particle-background — 前端模块（client.js）
 *
 * 完整移植主站（ClawMate 控制台页）粒子系统：水波涟漪带动粒子，空闲聚成螃蟹。
 * 背景透明化 + canvas 垫底；主题感知配色；开关：__CLAWMATE_PARTICLE_ENABLED__。
 */

window.__ModuleLoader__.load({
  id: '@clawmate/dsh-particle-background',
  factory: (require) => {
    var module = { exports: {} }

    /* ---- 内嵌螃蟹采样点阵（预生成自 ClawMate logo，400 点归一化 0..1） ---- */
    var SHAPE_POINTS = {points: [[0.582,0.118],[0.6,0.118],[0.6,0.127],[0.618,0.127],[0.591,0.136],[0.609,0.136],[0.627,0.136],[0.555,0.145],[0.609,0.145],[0.627,0.145],[0.645,0.145],[0.564,0.155],[0.618,0.155],[0.636,0.155],[0.655,0.155],[0.309,0.164],[0.564,0.164],[0.582,0.164],[0.609,0.164],[0.627,0.164],[0.645,0.164],[0.282,0.173],[0.3,0.173],[0.555,0.173],[0.582,0.173],[0.6,0.173],[0.618,0.173],[0.636,0.173],[0.655,0.173],[0.282,0.182],[0.3,0.182],[0.345,0.182],[0.555,0.182],[0.573,0.182],[0.591,0.182],[0.609,0.182],[0.636,0.182],[0.655,0.182],[0.273,0.191],[0.291,0.191],[0.309,0.191],[0.345,0.191],[0.564,0.191],[0.582,0.191],[0.6,0.191],[0.618,0.191],[0.636,0.191],[0.655,0.191],[0.282,0.2],[0.3,0.2],[0.336,0.2],[0.355,0.2],[0.582,0.2],[0.6,0.2],[0.618,0.2],[0.636,0.2],[0.255,0.209],[0.273,0.209],[0.291,0.209],[0.327,0.209],[0.345,0.209],[0.582,0.209],[0.6,0.209],[0.618,0.209],[0.636,0.209],[0.255,0.218],[0.273,0.218],[0.291,0.218],[0.309,0.218],[0.327,0.218],[0.345,0.218],[0.609,0.218],[0.627,0.218],[0.255,0.227],[0.273,0.227],[0.291,0.227],[0.309,0.227],[0.327,0.227],[0.345,0.227],[0.255,0.236],[0.273,0.236],[0.291,0.236],[0.309,0.236],[0.336,0.236],[0.355,0.236],[0.618,0.236],[0.255,0.245],[0.273,0.245],[0.291,0.245],[0.309,0.245],[0.327,0.245],[0.345,0.245],[0.609,0.245],[0.627,0.245],[0.264,0.255],[0.291,0.255],[0.309,0.255],[0.327,0.255],[0.345,0.255],[0.618,0.255],[0.636,0.255],[0.273,0.264],[0.291,0.264],[0.309,0.264],[0.327,0.264],[0.609,0.264],[0.282,0.273],[0.3,0.273],[0.473,0.273],[0.491,0.273],[0.609,0.273],[0.309,0.282],[0.464,0.282],[0.482,0.282],[0.5,0.282],[0.555,0.282],[0.591,0.282],[0.609,0.282],[0.309,0.291],[0.327,0.291],[0.464,0.291],[0.482,0.291],[0.5,0.291],[0.518,0.291],[0.536,0.291],[0.555,0.291],[0.573,0.291],[0.6,0.291],[0.3,0.3],[0.318,0.3],[0.4,0.3],[0.455,0.3],[0.473,0.3],[0.491,0.3],[0.509,0.3],[0.527,0.3],[0.545,0.3],[0.564,0.3],[0.582,0.3],[0.3,0.309],[0.318,0.309],[0.382,0.309],[0.409,0.309],[0.427,0.309],[0.445,0.309],[0.464,0.309],[0.482,0.309],[0.5,0.309],[0.527,0.309],[0.545,0.309],[0.564,0.309],[0.582,0.309],[0.6,0.309],[0.655,0.309],[0.318,0.318],[0.336,0.318],[0.373,0.318],[0.391,0.318],[0.409,0.318],[0.427,0.318],[0.445,0.318],[0.473,0.318],[0.491,0.318],[0.518,0.318],[0.536,0.318],[0.564,0.318],[0.582,0.318],[0.6,0.318],[0.636,0.318],[0.655,0.318],[0.673,0.318],[0.327,0.327],[0.345,0.327],[0.373,0.327],[0.391,0.327],[0.409,0.327],[0.427,0.327],[0.482,0.327],[0.518,0.327],[0.536,0.327],[0.555,0.327],[0.573,0.327],[0.591,0.327],[0.609,0.327],[0.636,0.327],[0.673,0.327],[0.336,0.336],[0.364,0.336],[0.382,0.336],[0.409,0.336],[0.427,0.336],[0.445,0.336],[0.464,0.336],[0.509,0.336],[0.527,0.336],[0.545,0.336],[0.564,0.336],[0.582,0.336],[0.6,0.336],[0.673,0.336],[0.355,0.345],[0.373,0.345],[0.391,0.345],[0.409,0.345],[0.427,0.345],[0.445,0.345],[0.464,0.345],[0.482,0.345],[0.5,0.345],[0.518,0.345],[0.536,0.345],[0.555,0.345],[0.582,0.345],[0.6,0.345],[0.682,0.345],[0.7,0.345],[0.364,0.355],[0.382,0.355],[0.4,0.355],[0.418,0.355],[0.436,0.355],[0.455,0.355],[0.473,0.355],[0.491,0.355],[0.518,0.355],[0.536,0.355],[0.555,0.355],[0.573,0.355],[0.591,0.355],[0.609,0.355],[0.7,0.355],[0.355,0.364],[0.373,0.364],[0.391,0.364],[0.409,0.364],[0.427,0.364],[0.455,0.364],[0.473,0.364],[0.491,0.364],[0.509,0.364],[0.527,0.364],[0.545,0.364],[0.564,0.364],[0.582,0.364],[0.6,0.364],[0.618,0.364],[0.636,0.364],[0.655,0.364],[0.309,0.373],[0.327,0.373],[0.355,0.373],[0.373,0.373],[0.391,0.373],[0.409,0.373],[0.427,0.373],[0.445,0.373],[0.464,0.373],[0.482,0.373],[0.5,0.373],[0.527,0.373],[0.545,0.373],[0.564,0.373],[0.582,0.373],[0.6,0.373],[0.627,0.373],[0.645,0.373],[0.282,0.382],[0.3,0.382],[0.318,0.382],[0.345,0.382],[0.364,0.382],[0.391,0.382],[0.409,0.382],[0.427,0.382],[0.445,0.382],[0.464,0.382],[0.482,0.382],[0.5,0.382],[0.518,0.382],[0.536,0.382],[0.555,0.382],[0.573,0.382],[0.591,0.382],[0.664,0.382],[0.282,0.391],[0.309,0.391],[0.327,0.391],[0.355,0.391],[0.373,0.391],[0.391,0.391],[0.409,0.391],[0.427,0.391],[0.445,0.391],[0.464,0.391],[0.482,0.391],[0.509,0.391],[0.527,0.391],[0.545,0.391],[0.564,0.391],[0.582,0.391],[0.664,0.391],[0.273,0.4],[0.345,0.4],[0.364,0.4],[0.382,0.4],[0.4,0.4],[0.427,0.4],[0.445,0.4],[0.464,0.4],[0.482,0.4],[0.5,0.4],[0.518,0.4],[0.536,0.4],[0.555,0.4],[0.573,0.4],[0.591,0.4],[0.673,0.4],[0.264,0.409],[0.364,0.409],[0.382,0.409],[0.4,0.409],[0.418,0.409],[0.436,0.409],[0.455,0.409],[0.473,0.409],[0.491,0.409],[0.509,0.409],[0.527,0.409],[0.545,0.409],[0.564,0.409],[0.6,0.409],[0.255,0.418],[0.355,0.418],[0.373,0.418],[0.391,0.418],[0.409,0.418],[0.427,0.418],[0.445,0.418],[0.464,0.418],[0.482,0.418],[0.5,0.418],[0.518,0.418],[0.545,0.418],[0.564,0.418],[0.591,0.418],[0.609,0.418],[0.309,0.427],[0.327,0.427],[0.345,0.427],[0.373,0.427],[0.391,0.427],[0.409,0.427],[0.427,0.427],[0.455,0.427],[0.473,0.427],[0.491,0.427],[0.509,0.427],[0.527,0.427],[0.545,0.427],[0.564,0.427],[0.609,0.427],[0.255,0.436],[0.318,0.436],[0.373,0.436],[0.391,0.436],[0.418,0.436],[0.436,0.436],[0.455,0.436],[0.473,0.436],[0.491,0.436],[0.509,0.436],[0.527,0.436],[0.545,0.436],[0.618,0.436],[0.309,0.445],[0.4,0.445],[0.418,0.445],[0.445,0.445],[0.464,0.445],[0.482,0.445],[0.5,0.445],[0.518,0.445],[0.609,0.445],[0.3,0.455],[0.382,0.455],[0.427,0.455],[0.445,0.455],[0.464,0.455],[0.482,0.455],[0.309,0.464],[0.382,0.464],[0.291,0.473],[0.364,0.473],[0.382,0.473],[0.3,0.482],[0.373,0.482],[0.364,0.491],[0.3,0.5],[0.373,0.5],[0.373,0.509]], bounds: [0.255, 0.118, 0.7, 0.527]};

    var MOUNT_KEY = 'clawmate-particle-bg';
    var DPR = Math.min(window.devicePixelRatio || 1, 2);

    function injectStyles() {
      var cssId = MOUNT_KEY + '/style';
      if (document.querySelector('style[data-plugin-css="' + cssId + '"]')) return;
      var tag = document.createElement('style');
      tag.dataset.plugin = '@clawmate/dsh-particle-background';
      tag.dataset.pluginCss = cssId;
      tag.textContent =
        'body{--dsw-alias-bg-base:rgba(244,246,251,.32)!important;background:transparent!important;}' +
        'body[data-ds-dark-theme]{--dsw-alias-bg-base:rgba(7,10,18,.38)!important;background:transparent!important;}' +
        '#root{background:transparent!important;}' +
        /* 侧边栏背景透明化（专属变量，粒子透出） */
        /* 侧边栏背景引用主背景变量 → 与主区域完全一致 */
        'body{--dsw-specific-sidebar-fill:var(--dsw-alias-bg-base)!important;}' +
        'body[data-ds-dark-theme]{--dsw-specific-sidebar-fill:var(--dsw-alias-bg-base)!important;}' +
        '#' + MOUNT_KEY + '{position:fixed;inset:0;z-index:-1;pointer-events:none;}' +
        /* 元信息整行毛玻璃：纯 backdrop 虚化（无背景色块，用户要求"只要虚化"） */
        '.clawmate-meta-frost{' +
          'backdrop-filter:blur(18px)!important;-webkit-backdrop-filter:blur(18px)!important;' +
          'border-radius:10px!important;position:relative!important;z-index:1!important;' +
          '}';
      document.head.appendChild(tag);
    }

    function start() {
      if (document.getElementById(MOUNT_KEY)) return;
      var canvas = document.createElement('canvas');
      canvas.id = MOUNT_KEY;
      document.body.appendChild(canvas);
      var ctx = canvas.getContext('2d');
      if (!ctx) return;

      /* ---- 与主站一致的主题感知配色 ---- */
      var cssVar = function (name) {
        return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      };
      var pOrange = '255, 158, 70', pBlue = '140, 170, 255', pViolet = '168, 150, 255';
      var wPeak = [210, 230, 255], wTrough = [45, 78, 165];
      /* 主题判定（与 ThemePresenter 对齐，覆盖 dsh 全部切换路径）：
         1) body[data-ds-dark-theme] 存在 → 深色（dsh 手动/跟随都走这里）
         2) 否则 html 的 color-scheme = dark → 深色
         3) color-scheme = light → 浅色（即使系统深色也按 dsh 手动浅色，不误判）
         4) 兜底：探测 dsh 界面实际渲染的背景亮度（绕开 matchMedia ——
            Electron 下 matchMedia 与 nativeTheme/Chrome 可能矛盾，导致 dsh 初始主题误判；
            以界面真实渲染为准，粒子永远跟随界面） */
      var isDarkNow = function () {
        if (document.body && document.body.hasAttribute('data-ds-dark-theme')) return true;
        var cs = document.documentElement.style.colorScheme;
        if (cs === 'dark') return true;
        if (cs === 'light') return false;
        var probe = document.getElementById('root') || document.body;
        var els = probe.querySelectorAll('*');
        var limit = Math.min(els.length, 3000);
        for (var i = 0; i < limit; i++) {
          var bg = getComputedStyle(els[i]).backgroundColor;
          var m = bg && bg.match(/[\d.]+/g);
          if (!m || m.length < 3) continue;
          if (m.length >= 4 && +m[3] < 0.9) continue; // 只看不透明背景
          var lum = 0.299 * +m[0] + 0.587 * +m[1] + 0.114 * +m[2];
          if (lum < 60 || lum > 190) return lum < 110; // 明确的深/浅，立刻判定
        }
        return window.matchMedia('(prefers-color-scheme: dark)').matches;
      };
      var refreshThemeColors = function () {
        var light = !isDarkNow();
        if (light) {
          /* 浅色主题：深色系粒子（浅背景可见），对齐主站 prefers-color-scheme:light */
          pOrange = cssVar('--particle-orange') || '235, 120, 45';
          pBlue = cssVar('--particle-blue') || '62, 96, 205';
          pViolet = cssVar('--particle-violet') || '108, 84, 200';
          wPeak = [66, 118, 235]; wTrough = [28, 56, 138];
        } else {
          /* 深色主题：亮色系粒子 */
          pOrange = cssVar('--particle-orange') || '255, 158, 70';
          pBlue = cssVar('--particle-blue') || '96, 122, 224';
          pViolet = cssVar('--particle-violet') || '140, 112, 232';
          wPeak = [210, 230, 255]; wTrough = [45, 78, 165];
        }
      };
      refreshThemeColors();
      /**
       * 主题残留防御：dsh 初始主题若由 boot/matchMedia 判定（跟随系统），其 tokens 可能不经
       * ThemePresenter 的 appliedTokens 登记；用户切换主题时 dsh 只清理"登记过的" tokens，
       * 初始的暗色 inline tokens 会残留在 body.style → 界面"切一半"（消息气泡等仍暗色）。
       * 故在主题属性切换后，清理 body.style 上残留的 --dsw-* inline tokens，让
       * design-platform.css 按当前 body 主题属性提供默认值，保证所有组件一致跟随。
       * 延迟 0 执行：等 dsh 本轮 tokens 更新完（removeProperty + setProperty）再清理。
       */
      var staleTimer = 0;
      var cleanupStaleTokens = function () {
        var s = document.body && document.body.style;
        if (!s) return;
        var stale = [];
        for (var i = 0; i < s.length; i++) if (s[i].indexOf('--dsw-') === 0) stale.push(s[i]);
        for (var j = 0; j < stale.length; j++) s.removeProperty(stale[j]);
      };
      var onThemeChange = function () {
        refreshThemeColors();
        // 同步窗口 webContents 背景色（避免 dsh 浅色半透明 + Electron 固定深色 webContents 混合成灰蒙）
        if (typeof window !== 'undefined' && window.dshAPI && typeof window.dshAPI.notifyThemeChange === 'function') {
          window.dshAPI.notifyThemeChange(isDarkNow());
        }
        clearTimeout(staleTimer);
        staleTimer = window.setTimeout(cleanupStaleTokens, 0);
      };
      /* 三路监听：body 属性 + html color-scheme + 系统媒体查询 */
      new MutationObserver(onThemeChange).observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] });
      new MutationObserver(onThemeChange).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
      if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', onThemeChange);

      var pW = 0, pH = 0;
      var particles = [];
      var shapeBounds = SHAPE_POINTS.bounds;
      var cx = 0, cy = 0, csize = 0;
      var SHAPE_N = 400, AMBIENT_N = 48;

      /* ---- 水面网格（与主站一致：170 列，双线性放大 2x） ---- */
      var GW = 170, GH = 0, cellW = 0, cellH = 0, WAVE_DAMP = 0.975;
      var hA, hB, waveLow, waveCtxLow, waveImg, waveHigh, waveCtxHigh;

      function initWater() {
        GH = Math.max(60, Math.min(130, Math.round((GW * pH) / pW)));
        hA = new Float32Array(GW * GH);
        hB = new Float32Array(GW * GH);
        cellW = pW / GW;
        cellH = pH / GH;
        waveLow = document.createElement('canvas');
        waveLow.width = GW; waveLow.height = GH;
        waveCtxLow = waveLow.getContext('2d');
        waveImg = waveCtxLow.createImageData(GW, GH);
        waveHigh = document.createElement('canvas');
        waveHigh.width = GW * 2; waveHigh.height = GH * 2;
        waveCtxHigh = waveHigh.getContext('2d');
      }

      function renderWaves() {
        var data = waveImg.data, n = GW * GH;
        for (var i = 0; i < n; i++) {
          var v = hA[i];
          if (v > 0.04) {
            var a = Math.min(84, v * 12);
            data[i*4] = wPeak[0]; data[i*4+1] = wPeak[1]; data[i*4+2] = wPeak[2]; data[i*4+3] = a;
          } else if (v < -0.04) {
            var a2 = Math.min(64, -v * 9);
            data[i*4] = wTrough[0]; data[i*4+1] = wTrough[1]; data[i*4+2] = wTrough[2]; data[i*4+3] = a2;
          } else { data[i*4+3] = 0; }
        }
        waveCtxLow.putImageData(waveImg, 0, 0);
        waveCtxHigh.clearRect(0, 0, GW*2, GH*2);
        waveCtxHigh.drawImage(waveLow, 0, 0, GW*2, GH*2);
        ctx.drawImage(waveHigh, 0, 0, pW, pH);
      }

      function disturb(x, y, amount) {
        var gx = Math.floor(x / cellW), gy = Math.floor(y / cellH);
        if (gx < 1 || gy < 1 || gx >= GW-1 || gy >= GH-1) return;
        hA[gy * GW + gx] += amount;
      }

      function propagateWater() {
        for (var y = 1; y < GH-1; y++) {
          var row = y * GW;
          for (var x = 1; x < GW-1; x++) {
            var i = row + x;
            hB[i] = (hA[i-1] + hA[i+1] + hA[i-GW] + hA[i+GW]) * 0.25 * 2 - hB[i];
            hB[i] *= WAVE_DAMP;
          }
        }
        var last = GW * GH;
        for (var x = 0; x < GW; x++) { hB[x] = 0; hB[last-GW+x] = 0; }
        for (var y = 0; y < GH; y++) { hB[y*GW] = 0; hB[y*GW+GW-1] = 0; }
        var tmp = hA; hA = hB; hB = tmp;
      }

      function shapeTarget(sx, sy) {
        var b = shapeBounds;
        var bw = Math.max(0.001, b[2] - b[0]);
        var bh = Math.max(0.001, b[3] - b[1]);
        var scale = csize / Math.max(bw, bh);
        return {
          tx: cx + (sx - (b[0]+b[2])/2) * scale,
          ty: cy + (sy - (b[1]+b[3])/2) * scale
        };
      }

      function buildParticles() {
        var fs = 1; /* 主站按根字号，官方 UI 统一 1 */
        var list = [];
        var pts = SHAPE_POINTS.points;
        var step = pts.length / SHAPE_N;
        for (var i = 0; i < SHAPE_N; i++) {
          var sp = pts[Math.floor(i * step)];
          var t = shapeTarget(sp[0], sp[1]);
          list.push({
            x: Math.random()*pW, y: Math.random()*pH, vx: 0, vy: 0,
            r: (1.0 + Math.random()*1.4) * fs, alpha: 0.45 + Math.random()*0.4,
            twinkle: Math.random()*Math.PI*2, orange: true, violet: false, isShape: true,
            sx: sp[0], sy: sp[1], tx: t.tx, ty: t.ty
          });
        }
        for (var j = 0; j < AMBIENT_N; j++) {
          var tx = Math.random()*pW, ty = Math.random()*pH;
          list.push({
            x: tx + (Math.random()-0.5)*60, y: ty + (Math.random()-0.5)*60, vx: 0, vy: 0,
            r: (0.8 + Math.random()*1.2) * fs, alpha: 0.32 + Math.random()*0.3,
            twinkle: Math.random()*Math.PI*2, orange: false, violet: Math.random() < 0.35, isShape: false,
            sx: tx/pW, sy: ty/pH, tx: tx, ty: ty
          });
        }
        particles = list;
      }

      function resize() {
        pW = window.innerWidth; pH = window.innerHeight;
        canvas.width = pW * DPR; canvas.height = pH * DPR;
        canvas.style.width = pW + 'px'; canvas.style.height = pH + 'px';
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        cx = pW / 2; cy = pH * 0.22; csize = Math.min(pW * 0.32, pH * 0.26);
        initWater();
        if (particles.length === 0) { buildParticles(); return; }
        for (var p = 0; p < particles.length; p++) {
          var q = particles[p];
          if (q.isShape) { var t2 = shapeTarget(q.sx, q.sy); q.tx = t2.tx; q.ty = t2.ty; }
          else { q.tx = q.sx * pW; q.ty = q.sy * pH; }
        }
      }

      /* ---- 动画循环（与主站一致） ---- */
      var lastMX = -1, lastMY = -1, waveFrame = 0;
      var tick = function (t) {
        waveFrame++;
        if (waveFrame % 3 === 0) { propagateWater(); }
        else {
          var n = GW * GH;
          for (var i = 0; i < n; i++) { hA[i] *= 0.985; hB[i] *= 0.985; }
        }
        if (mouseX !== lastMX || mouseY !== lastMY) {
          var moved = Math.hypot(mouseX - lastMX, mouseY - lastMY);
          if (moved > 2) { disturb(mouseX, mouseY, Math.min(2.6, 0.7 + moved * 0.08)); }
          lastMX = mouseX; lastMY = mouseY;
        }
        ctx.clearRect(0, 0, pW, pH);
        renderWaves();
        for (var p = 0; p < particles.length; p++) {
          var q = particles[p];
          var gx = Math.max(1, Math.min(GW-2, Math.floor(q.x / cellW)));
          var gy = Math.max(1, Math.min(GH-2, Math.floor(q.y / cellH)));
          var gi = gy * GW + gx;
          var gdx = hA[gi+1] - hA[gi-1];
          var gdy = hA[gi+GW] - hA[gi-GW];
          q.vx += gdx * 0.55; q.vy += gdy * 0.55;
          q.x += gdx * 0.35; q.y += gdy * 0.35;
          q.vx += (q.tx - q.x) * 0.0035;
          q.vy += (q.ty - q.y) * 0.0035;
          q.vx *= 0.94; q.vy *= 0.94;
          var sp = Math.hypot(q.vx, q.vy);
          if (sp > 7) { q.vx = (q.vx / sp) * 7; q.vy = (q.vy / sp) * 7; }
          q.x += q.vx; q.y += q.vy;
          var a = q.alpha * (0.7 + 0.3 * Math.sin(t * 0.0016 + q.twinkle));
          var color = q.orange ? pOrange : q.violet ? pViolet : pBlue;
          ctx.beginPath();
          ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(' + color + ', ' + a.toFixed(3) + ')';
          ctx.fill();
        }
        requestAnimationFrame(tick);
      };

      /* 鼠标/点击交互 */
      var mouseX = -10, mouseY = -10;
      window.addEventListener('mousemove', function (e) { mouseX = e.clientX; mouseY = e.clientY; });
      window.addEventListener('mousedown', function (e) { disturb(e.clientX, e.clientY, 4); });
      window.addEventListener('resize', resize);

      resize();
      requestAnimationFrame(tick);
    }

    /**
     * 元信息「整行」容器（会话统计行 "X 轮 · Y 步 | LLM … | tok …"）毛玻璃背景。
     * 粒子插件把页面背景透明化后，整行文字会与滚动中的会话内容混淆，故给「整行容器」加
     * backdrop-filter 模糊 + 半透明背景，使其始终可读。
     * 锚定策略：用 **dsh 官方 slot 系统的稳定语义标记** `data-slot="conversation.composer.dock"`
     *   直接定位 composer 停靠区（StatsLine 挂载点，跨版本稳定、非哈希），再取其直接子元素中
     *   以 "N 轮 · M 步"(zh) / "N turns · M steps"(en) 开头的统计行容器。
     *   相比全文文本搜索：精准（只在 dock 内找）、稳定（不依赖哈希类名）、O(1) 快。
     *   统计行文本用**前缀匹配**：version-badge 会在行内嵌套追加版本号 span，严格 $ 结尾会失配。
     * 性能：target 已应用且仍在文档中时观察器回调 O(1) 直接返回，不做 DOM 遍历。
     */
    function setupMetaFrost() {
      var target = null;
      var CLASS = 'clawmate-meta-frost';
      var SLOT_SELECTOR = '[data-slot="conversation.composer.dock"]';

      /* dock 的直接子元素中找统计行容器（StatsLine root，display:block） */
      function findRow() {
        var dock = document.querySelector(SLOT_SELECTOR);
        if (!dock) return null;
        for (var i = 0; i < dock.children.length; i++) {
          var el = dock.children[i];
          var t = (el.textContent || '').trim();
          if (/^\d+\s*(?:轮|turns)\s*[·•]\s*\d+\s*(?:步|steps)/i.test(t)) return el;
        }
        return null;
      }

      function apply() {
        if (target && target.isConnected && target.classList.contains(CLASS)) return;
        var el = findRow();
        if (!el) return;
        target = el;
        target.classList.add(CLASS);
      }

      var raf = 0;
      var schedule = function () {
        if (raf) return;
        raf = window.requestAnimationFrame(function () { raf = 0; apply(); });
      };

      apply();
      // 首屏兜底轮询（dock 在进入会话后才渲染）
      var tries = 0;
      var boot = function () { if (findRow()) { apply(); return; } if (tries++ < 40) setTimeout(boot, 300); };
      boot();
      // 观察 body（dock 可能较晚挂载）：仅 target 丢失时重找，平时回调 O(1)
      new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    }

    function apply() {
      if (window.__CLAWMATE_PARTICLE_ENABLED__ === false) return;
      var tries = 0;
      var tick2 = function () {
        tries++;
        if (document.body && document.getElementById('root')) {
          injectStyles();
          start();
          setupMetaFrost();
          return;
        }
        if (tries < 20) setTimeout(tick2, 300);
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(tick2, 400); });
      else setTimeout(tick2, 400);
    }

    module.exports = { apply };
    return module.exports;
  }
})
