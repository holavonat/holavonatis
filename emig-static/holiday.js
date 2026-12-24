// Christmas (24-25 Dec) and New Year (31 Dec countdown, 1 Jan) decorations.
// Preview any moment (Budapest time) with ?holiday=2026-12-31T23:59:50
(function () {
  // Every date used here is in winter, when Budapest is always UTC+1.
  const CET = 3600 * 1000;

  function phaseAt(ms) {
    const d = new Date(ms + CET);
    const year = d.getUTCFullYear(), month = d.getUTCMonth(), day = d.getUTCDate();
    if (month === 11 && (day === 24 || day === 25)) return { kind: 'christmas', id: 'christmas-' + year, year: year };
    if (month === 11 && day === 31) {
      return { kind: 'countdown', id: 'newyear-' + (year + 1), year: year + 1, msLeft: Date.UTC(year + 1, 0, 1) - CET - ms };
    }
    if (month === 0 && day === 1) return { kind: 'newyear', id: 'newyear-' + year, year: year };
    return null;
  }

  function formatLeft(ms) {
    const s = Math.ceil(ms / 1000);
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { phaseAt, formatLeft };
    return;
  }

  const OFF_KEY = 'holavonat_holiday_off';
  const TEXT = {
    hu: {
      christmas: () => '🎄 Boldog karácsonyt!',
      countdown: p => '🎆 ' + p.year + '-ig: ' + formatLeft(p.msLeft),
      newyear: p => '🎆 Boldog új évet! ' + p.year,
      off: 'Ünnepi díszítés kikapcsolása', on: 'Ünnepi díszítés bekapcsolása'
    },
    en: {
      christmas: () => '🎄 Merry Christmas!',
      countdown: p => '🎆 ' + p.year + ' in ' + formatLeft(p.msLeft),
      newyear: p => '🎆 Happy New Year ' + p.year + '!',
      off: 'Turn off holiday decorations', on: 'Turn on holiday decorations'
    }
  };
  // One 120px stretch of the string: optional wire, plus two of its four bulbs.
  function garland(wire, bulbs) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="30">' +
      (wire ? '<path d="M0 3Q60 21 120 3" fill="none" stroke="#1f4a30" stroke-width="2"/>' : '') +
      bulbs.map(([x, y, c]) =>
        `<circle cx="${x}" cy="${y + 8}" r="8" fill="${c}" opacity=".28"/>` +
        `<rect x="${x - 2}" y="${y}" width="4" height="4" rx="1" fill="#1f4a30"/>` +
        `<path d="M${x - 3.5} ${y + 7}a3.5 3.5 0 0 1 7 0q0 4-3.5 8q-3.5-4-3.5-8z" fill="${c}"/>` +
        `<circle cx="${x - 1}" cy="${y + 7}" r="1.1" fill="#fff" opacity=".85"/>`).join('') + '</svg>';
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  const CSS = `
    #holiday-canvas { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 900; pointer-events: none; }
    #holiday-lights { position: fixed; top: 0; left: 0; right: 0; height: 30px; z-index: 1000; pointer-events: none; }
    #holiday-lights i { position: absolute; inset: 0; background: ${garland(true, [[15, 6, '#e5243b'], [75, 11, '#1f9d55']])} repeat-x; }
    #holiday-lights i + i { background-image: ${garland(false, [[45, 11, '#ffb91d'], [105, 6, '#2f7de1']])}; }
    .leaflet-tile-pane { transition: filter .6s; }
    .holiday-christmas .leaflet-tile-pane { filter: grayscale(.85) sepia(.35) hue-rotate(175deg) saturate(1.7) brightness(.86); }
    .holiday-newyear .leaflet-tile-pane { filter: grayscale(1) brightness(.55) sepia(1) hue-rotate(182deg) saturate(1.5); }
    .holiday-christmas .leaflet-top, .holiday-christmas #tl { margin-top: 20px; }
    #holiday-chip { display: flex; align-items: center; box-sizing: border-box; height: 34px; border: 1px solid #aaa; border-radius: 6px; background: #fff; color: #a3142a; font: bold 13px sans-serif; white-space: nowrap; box-shadow: 0 1px 6px rgba(0,0,0,.2); pointer-events: auto; }
    #holiday-chip.ny { color: #1d2f6f; }
    #holiday-chip.floating { position: fixed; top: 34px; left: 50%; transform: translateX(-50%); z-index: 1001; animation: holidayIn .6s 1.8s backwards; }
    #holiday-chip span { padding-left: 10px; font-variant-numeric: tabular-nums; }
    #holiday-chip button { min-width: 34px; height: 100%; padding: 0; border: none; background: none; color: #777; font-size: 13px; cursor: pointer; }
    #holiday-chip.off span { display: none; }
    @keyframes holidayIn { from { opacity: 0; } }
    @media (prefers-reduced-motion: no-preference) {
      #holiday-lights i { animation: holidayGlow 3s ease-in-out infinite; }
      #holiday-lights i + i { animation-delay: -1.5s; }
      @keyframes holidayGlow { 50% { filter: brightness(.72) saturate(.8); } }
    }`;

  // Sits in the row of controls named by data-mount, or floats at the top.
  const mount = document.querySelector((document.currentScript && document.currentScript.dataset.mount) || '#none');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let clockShift = 0;
  const preview = new URLSearchParams(location.search).get('holiday');
  if (preview) {
    const target = Date.parse(preview + (preview.includes('T') ? '' : 'T12:00:00') + '+01:00');
    if (!isNaN(target)) clockShift = target - Date.now();
  }
  const now = () => Date.now() + clockShift;

  let offId = null;
  try { offId = localStorage.getItem(OFF_KEY); } catch (e) { /* storage unavailable */ }

  let pill, label, toggle, lights, canvas, ctx;
  let mode = null, frame = 0, last = 0, startedAt = 0, nextRocket = 0;
  let flakes = [], sparks = [];

  function build() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    pill = document.createElement('div');
    pill.id = 'holiday-chip';
    label = document.createElement('span');
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.addEventListener('click', function () {
      const p = phaseAt(now());
      offId = (p && offId !== p.id) ? p.id : null;
      try {
        if (offId) localStorage.setItem(OFF_KEY, offId); else localStorage.removeItem(OFF_KEY);
      } catch (e) { /* storage unavailable */ }
      tick();
    });
    pill.append(label, toggle);

    lights = document.createElement('div');
    lights.id = 'holiday-lights';
    lights.setAttribute('aria-hidden', 'true');
    lights.append(document.createElement('i'), document.createElement('i'));

    canvas = document.createElement('canvas');
    canvas.id = 'holiday-canvas';
    canvas.hidden = true;
    canvas.setAttribute('aria-hidden', 'true');
    ctx = canvas.getContext('2d');
    document.body.append(canvas, lights);
    (mount || document.body).append(pill);
    window.addEventListener('resize', resize);
  }

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (mode === 'snow') seedSnow();
  }

  function seedSnow() {
    const count = Math.min(170, Math.round(innerWidth * innerHeight / 5000));
    flakes = Array.from({ length: count }, () => {
      const near = Math.random() ** 2;
      return {
        x: Math.random() * innerWidth, y: Math.random() * innerHeight, p: Math.random() * 6.3,
        r: 1.6 + near * 4, v: 16 + near * 38, a: 0.95 - near * 0.3
      };
    });
  }

  let flakeSprite = null;
  function softFlake() {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    const fade = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    fade.addColorStop(0, '#fff');
    fade.addColorStop(0.45, 'rgba(255,255,255,.95)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 32, 32);
    return c;
  }

  function drawSnow(dt, time) {
    flakeSprite = flakeSprite || softFlake();
    for (const f of flakes) {
      f.y += f.v * dt;
      if (f.y > innerHeight + 8) { f.y = -8; f.x = Math.random() * innerWidth; }
      const size = f.r * 2.6;
      ctx.globalAlpha = f.a;
      ctx.drawImage(flakeSprite, f.x + Math.sin(time / 1800 + f.p) * 14 - size / 2, f.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  function drawFireworks(dt, time) {
    if (time >= nextRocket) {
      const x = innerWidth * (0.15 + Math.random() * 0.7), y = innerHeight * (0.15 + Math.random() * 0.4);
      const hue = Math.random() * 360;
      for (let i = 0; i < 60; i++) {
        const a = Math.random() * 6.3, v = 40 + Math.random() * 150;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.6, hue: hue + Math.random() * 40 });
      }
      // Lively for the first 30 seconds, then only an occasional burst.
      nextRocket = time + (time - startedAt < 30000 ? 500 + Math.random() * 500 : 7000);
    }
    sparks = sparks.filter(s => (s.life -= dt) > 0);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const s of sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - dt;
      s.vy += 60 * dt;
      // Streaks, so sparks never look like train markers.
      ctx.strokeStyle = 'hsla(' + s.hue + ',100%,72%,' + Math.min(1, s.life) + ')';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.14, s.y - s.vy * 0.14);
      ctx.stroke();
    }
  }

  function draw(time) {
    const dt = Math.min(0.05, (time - last) / 1000);
    last = time;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (mode === 'snow') drawSnow(dt, time); else drawFireworks(dt, time);
    frame = requestAnimationFrame(draw);
  }

  function setMode(next) {
    if (next === mode) return;
    cancelAnimationFrame(frame);
    mode = next;
    flakes = [];
    sparks = [];
    canvas.hidden = !mode;
    if (!mode) return;
    resize();
    last = startedAt = performance.now();
    nextRocket = 0;
    frame = requestAnimationFrame(draw);
  }

  function tick() {
    const p = phaseAt(now());
    if (!p && !pill) return;
    if (!pill) build();
    const on = !!p && offId !== p.id;
    pill.hidden = !p;
    pill.style.display = p ? '' : 'none';
    lights.hidden = !(on && p.kind === 'christmas');
    const effect = !on ? null : p.kind === 'christmas' ? 'snow' : p.kind === 'newyear' ? 'fireworks' : null;
    document.body.classList.toggle('holiday-christmas', on && p.kind === 'christmas');
    document.body.classList.toggle('holiday-newyear', on && p.kind === 'newyear');
    setMode(motion.matches ? null : effect);
    if (!p) return;
    const text = TEXT[document.documentElement.lang === 'en' ? 'en' : 'hu'];
    pill.className = (mount ? '' : 'floating') + (p.kind === 'christmas' ? '' : ' ny') + (on ? '' : ' off');
    label.textContent = text[p.kind](p);
    toggle.textContent = on ? '✕' : p.kind === 'christmas' ? '🎄' : '🎆';
    toggle.title = on ? text.off : text.on;
    toggle.setAttribute('aria-label', toggle.title);
  }

  tick();
  setInterval(tick, 1000);
})();
