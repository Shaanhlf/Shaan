// Motion-graphics reel engine: flat illustrated explainer on a dark gradient,
// a new scene for each idea, items popping in on words of the voiceover, and
// word-by-word captions. Everything is a pure function of time t.
(() => {
  const W = 1080, H = 1920;
  const FONT = "'Nunito', system-ui, sans-serif";
  const COL = {
    white: '#ffffff', yellow: '#ffd23f', red: '#ef3e5c', green: '#2ec27e', blue: '#4f8cff',
    pink: '#f27a93', ink: '#1d2340', dim: 'rgba(255,255,255,0.55)', card: '#ffffff',
  };
  const col = (c) => COL[c] || c || COL.white;
  let S = null;
  // ---------- gold theme ("theme": "gold"): black + amber, photo backgrounds, left headings ----------
  const GOLD = '#e9b44c', GOLD2 = '#ffd27a', IMGS = {};
  async function preload(scene) {
    const list = new Set();
    for (const sc of scene.scenes || []) { if (sc.img) list.add(sc.img); for (const it of sc.items || []) if (it.src) list.add(it.src); }
    await Promise.all([...list].map((src) => new Promise((res) => { const im = new Image(); im.onload = () => { IMGS[src] = im; res(); }; im.onerror = () => res(); im.src = src; })));
  }
  const gold = () => S && S.scene.theme === 'gold';

  // ---------- timing ----------
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9\-]/g, '');
  function findCue(cue, from) {
    const c = norm(cue);
    for (let i = from; i < S.words.length; i++) if (norm(S.words[i].text).startsWith(c)) return i;
    console.warn('cue not found:', cue, 'from word', from);
    return -1;
  }
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const easeBack = (x) => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

  function setup(scene, words) {
    const ws = (words.words || words).filter((w) => w.type !== 'spacing' && w.text.trim());
    S = { scene, words: ws, scenes: [] };
    let ptr = 0;
    scene.scenes.forEach((sc, k) => {
      let start = 0, wi = 0;
      if (sc.after === 'end') { wi = ws.length - 1; start = ws[wi].end + (sc.gap ?? 0.4); }
      else if (k > 0) { wi = findCue(sc.cue, ptr); if (wi < 0) wi = ptr; start = ws[wi].start - (sc.lead ?? 0.15); }
      ptr = wi;
      // every cue is looked up from the scene's first word, so items can be listed in any order;
      // the first match after the scene starts wins (use a later, unique word when a word repeats)
      const timeOf = (cue, delay = 0) => {
        if (cue == null) return start + delay;
        const i = findCue(cue, wi); return i < 0 ? 1e9 : ws[i].start + delay;
      };
      const titles = (sc.titles || (sc.title ? [sc.title] : [])).map((t) => ({ ...t, t: timeOf(t.cue, t.delay) }));
      const items = (sc.items || []).map((it) => {
        const o = { ...it, t: timeOf(it.cue, it.delay || 0) };
        for (const key of ['mark', 'dim', 'hide', 'shake']) if (it[key + 'Cue']) o[key + 'T'] = timeOf(it[key + 'Cue'], it[key + 'Delay'] || 0);
        if (it.to) o.toT = timeOf(it.to.cue, it.to.delay || 0);
        for (const key of ['pose', 'expr', 'belly']) if (it[key + 's']) o[key + 'T'] = it[key + 's'].map((e) => ({ t: timeOf(e.cue, e.delay || 0), v: e[key] }));
        return o;
      });
      S.scenes.push({ ...sc, start, titles, items });
    });
    S.scenes.forEach((sc, k) => { sc.end = k + 1 < S.scenes.length ? S.scenes[k + 1].start : 1e9; });
    S.duration = ws[ws.length - 1].end + (scene.tail ?? 1.8);
    S.captions = buildCaptions(ws);
    S.stars = Array.from({ length: 60 }, (_, i) => ({ x: (i * 397) % W, y: (i * 709) % (H * 0.8), r: 1 + (i % 3), a: 0.15 + (i % 5) * 0.06 }));
  }

  // ---------- captions ----------
  function buildCaptions(ws) {
    const groups = []; let cur = [];
    ws.forEach((w, i) => {
      cur.push(w);
      const len = cur.map((x) => x.text).join(' ').length;
      if (/[.,?!]$/.test(w.text) && len > 8 || len > 30 || i === ws.length - 1) { groups.push(cur); cur = []; }
    });
    return groups.map((g, i) => ({ words: g, start: g[0].start - 0.05, end: i + 1 < groups.length ? groups[i + 1][0].start - 0.05 : g[g.length - 1].end + 0.5 }));
  }
  function drawCaptions(ctx, t) {
    const g = S.captions.find((c) => t >= c.start && t < c.end);
    if (!g) return;
    const size = 54; ctx.font = `900 ${size}px ${FONT}`;
    const sp = ctx.measureText(' ').width * 1.15;
    const lines = [[]]; let lw = 0; const maxW = 900;
    g.words.forEach((w) => {
      const ww = ctx.measureText(w.text).width;
      if (lw + ww > maxW && lines[lines.length - 1].length) { lines.push([]); lw = 0; }
      lines[lines.length - 1].push({ w, ww }); lw += ww + sp;
    });
    const y0 = (S.scene.captionY || 1420) - (lines.length - 1) * size * 0.6;
    const p = easeOut((t - g.start) / 0.18);
    ctx.save(); ctx.globalAlpha = p; ctx.textBaseline = 'alphabetic';
    lines.forEach((ln, li) => {
      const tot = ln.reduce((a, x) => a + x.ww, 0) + sp * (ln.length - 1);
      let x = W / 2 - tot / 2; const y = y0 + li * size * 1.2 + (1 - p) * 20;
      ln.forEach(({ w, ww }) => {
        const active = t >= w.start - 0.02 && t < w.end + 0.08;
        const said = t >= w.start;
        ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
        ctx.fillStyle = active ? COL.yellow : said ? '#ffffff' : 'rgba(255,255,255,0.5)';
        ctx.fillText(w.text, x, y);
        x += ww + sp;
      });
    });
    ctx.restore();
  }

  // ---------- drawing helpers ----------
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function shadow(ctx, b = 24, y = 8, a = 0.3) { ctx.shadowColor = `rgba(0,0,0,${a})`; ctx.shadowBlur = b; ctx.shadowOffsetY = y; }
  function noShadow(ctx) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; }
  function textFit(ctx, text, maxW, size, weight = 900) {
    let s = size; ctx.font = `${weight} ${s}px ${FONT}`;
    while (ctx.measureText(text).width > maxW && s > 18) { s -= 2; ctx.font = `${weight} ${s}px ${FONT}`; }
    return s;
  }

  function drawBgGold(ctx, sc, t) {
    ctx.fillStyle = '#070605'; ctx.fillRect(0, 0, W, H);
    const im = sc.img && IMGS[sc.img];
    if (im) {
      const span = Math.max(1, Math.min(sc.end, S.duration) - sc.start), k = clamp((t - sc.start) / span);
      const z = 1.02 + (sc.imgZoom ?? 0.08) * k, sc0 = Math.max(W / im.width, H / im.height) * z;
      const w = im.width * sc0, h = im.height * sc0, px = (sc.imgPanX || 0) * k, py = (sc.imgPanY ?? -20) * k;
      ctx.save(); ctx.globalAlpha = sc.imgAlpha ?? 1; ctx.drawImage(im, (W - w) / 2 + px, (H - h) / 2 + (sc.imgY || 0) + py, w, h); ctx.restore();
      const g1 = ctx.createLinearGradient(0, 0, 0, H * 0.42); g1.addColorStop(0, 'rgba(7,6,5,0.92)'); g1.addColorStop(1, 'rgba(7,6,5,0)');
      ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H * 0.42);
      const g2 = ctx.createLinearGradient(0, H * 0.62, 0, H); g2.addColorStop(0, 'rgba(7,6,5,0)'); g2.addColorStop(1, 'rgba(7,6,5,0.9)');
      ctx.fillStyle = g2; ctx.fillRect(0, H * 0.62, W, H * 0.38);
      if (sc.imgDim) { ctx.fillStyle = `rgba(7,6,5,${sc.imgDim})`; ctx.fillRect(0, 0, W, H); }
    } else {
      const g = ctx.createRadialGradient(W / 2, H * 0.45, 40, W / 2, H * 0.45, H * 0.7);
      g.addColorStop(0, 'rgba(120,80,30,0.28)'); g.addColorStop(0.5, 'rgba(40,28,12,0.15)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // vignette + gold light sweep on each scene start
    const vg = ctx.createRadialGradient(W / 2, H * 0.5, H * 0.3, W / 2, H * 0.5, H * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    const sw = (t - sc.start) / 0.9;
    if (sw > 0 && sw < 1 && sc.start > 0.1) {
      const x = -400 + sw * (W + 800), lg = ctx.createLinearGradient(x - 220, 0, x + 220, 0);
      lg.addColorStop(0, 'rgba(255,210,122,0)'); lg.addColorStop(0.5, `rgba(255,210,122,${0.16 * Math.sin(sw * Math.PI)})`); lg.addColorStop(1, 'rgba(255,210,122,0)');
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = lg; ctx.translate(W / 2, H / 2); ctx.rotate(0.25); ctx.translate(-W / 2, -H / 2); ctx.fillRect(-400, -400, W + 800, H + 800); ctx.restore();
    }
    // drifting gold dust
    for (const st of S.stars) {
      const y = (st.y - t * 12 * (1 + st.r * 0.3)) % H, yy = y < 0 ? y + H : y;
      ctx.globalAlpha = st.a * 0.7 * (0.5 + 0.5 * Math.sin(t * 1.1 + st.x));
      ctx.fillStyle = GOLD2; ctx.beginPath(); ctx.arc(st.x, yy, st.r * 0.8, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawTitleGold(ctx, sc, t) {
    ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    // tag (top-left) + handle (top-right)
    if (sc.tag) {
      ctx.font = `800 24px ui-monospace, monospace`; const tw = ctx.measureText(sc.tag.toUpperCase()).width + 24;
      ctx.fillStyle = 'rgba(233,180,76,0.18)'; rr(ctx, 60, 64, tw, 40, 6); ctx.fill();
      ctx.fillStyle = GOLD; ctx.fillText(sc.tag.toUpperCase(), 72, 92);
    }
    ctx.textAlign = 'right'; ctx.font = `800 26px ui-monospace, monospace`; ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillText(S.scene.handle || '', W - 60, 92);
    ctx.textAlign = 'left';
    const cur = [...sc.titles].reverse().find((x) => t >= x.t);
    if (cur) {
      const lt = t - cur.t, p = easeOut(lt / 0.45), dx = (1 - p) * -40;
      ctx.globalAlpha = p;
      if (cur.kicker) { ctx.font = `800 40px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.fillText(cur.kicker.toUpperCase(), 60 + dx, 190); }
      const sz = textFit(ctx, cur.text.toUpperCase(), W - 120, cur.size || 84);
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 18;
      ctx.fillStyle = cur.style === 'gold' ? GOLD2 : '#ffffff'; ctx.fillText(cur.text.toUpperCase(), 60 + dx, 190 + sz * 1.08); noShadow(ctx);
      ctx.fillStyle = GOLD; ctx.fillRect(60, 190 + sz * 1.08 + 22, 110 * easeOut((lt - 0.15) / 0.5), 8);
    }
    ctx.restore();
  }
  function drawCaptionsGold(ctx, t) {
    const g = S.captions.find((c) => t >= c.start && t < c.end);
    if (!g) return;
    const size = 46; ctx.font = `800 ${size}px ${FONT}`;
    const sp = ctx.measureText(' ').width;
    const items = g.words.map((w) => ({ w, ww: ctx.measureText(w.text).width }));
    const lines = [[]]; let lw = 0;
    items.forEach((x) => { if (lw + x.ww > 840 && lines[lines.length - 1].length) { lines.push([]); lw = 0; } lines[lines.length - 1].push(x); lw += x.ww + sp; });
    const widths = lines.map((ln) => ln.reduce((a, x) => a + x.ww, 0) + sp * (ln.length - 1));
    const bw = Math.max(...widths) + 56, bh = lines.length * size * 1.25 + 34, y0 = (S.scene.captionY || 1560);
    const p = easeOut((t - g.start) / 0.2);
    ctx.save(); ctx.globalAlpha = p;
    ctx.fillStyle = 'rgba(12,10,8,0.78)'; rr(ctx, W / 2 - bw / 2, y0 - bh / 2, bw, bh, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(233,180,76,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    lines.forEach((ln, li) => {
      let x = W / 2 - widths[li] / 2; const y = y0 - bh / 2 + 17 + size * 0.62 + li * size * 1.25;
      ln.forEach(({ w, ww }) => {
        const active = t >= w.start - 0.02 && t < w.end + 0.08, said = t >= w.start;
        ctx.fillStyle = active ? GOLD2 : said ? '#ffffff' : 'rgba(255,255,255,0.4)';
        ctx.fillText(w.text, x, y); x += ww + sp;
      });
    });
    ctx.restore();
  }
  function drawBg(ctx, sc, t) {
    if (gold()) return drawBgGold(ctx, sc, t);
    const [a, b] = sc.bg || ['#2a2140', '#5a3550'];
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (const s of S.stars) {
      ctx.globalAlpha = s.a * (0.6 + 0.4 * Math.sin(t * 1.3 + s.x));
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- icons (drawn around 0,0, about 200 px tall at s = 1) ----------
  const ICONS = {
    shaker(ctx) {
      shadow(ctx, 30, 14, 0.35);
      // body
      ctx.fillStyle = '#eef1f7'; ctx.beginPath();
      ctx.moveTo(-62, -40); ctx.lineTo(62, -40); ctx.lineTo(50, 110); ctx.quadraticCurveTo(48, 122, 36, 122);
      ctx.lineTo(-36, 122); ctx.quadraticCurveTo(-48, 122, -50, 110); ctx.closePath(); ctx.fill(); noShadow(ctx);
      // drink inside
      ctx.save(); ctx.clip(); ctx.fillStyle = '#b07a52'; ctx.fillRect(-70, 0, 140, 130);
      ctx.fillStyle = '#c99068'; ctx.fillRect(-70, 0, 140, 10); ctx.restore();
      // label
      ctx.fillStyle = COL.yellow; rr(ctx, -48, 30, 96, 44, 10); ctx.fill();
      ctx.fillStyle = COL.ink; ctx.font = `900 28px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('WHEY', 0, 62);
      // lid + cap
      ctx.fillStyle = '#2b3150'; rr(ctx, -70, -70, 140, 36, 12); ctx.fill();
      ctx.fillStyle = '#3a4268'; rr(ctx, -30, -100, 60, 34, 10); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; rr(ctx, -48, -30, 12, 120, 6); ctx.fill();
    },
    kidney(ctx, flip = false) {
      ctx.save(); if (flip) ctx.scale(-1, 1);
      shadow(ctx, 26, 10, 0.3);
      ctx.fillStyle = '#e8576b'; ctx.beginPath();
      ctx.moveTo(10, -90);
      ctx.bezierCurveTo(-60, -100, -80, -20, -70, 30);
      ctx.bezierCurveTo(-60, 95, 20, 110, 35, 70);
      ctx.bezierCurveTo(45, 45, 5, 30, 10, 0);
      ctx.bezierCurveTo(15, -30, 60, -40, 50, -70);
      ctx.bezierCurveTo(45, -85, 30, -90, 10, -90); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.ellipse(-35, -30, 14, 34, 0.3, 0, 7); ctx.fill();
      ctx.strokeStyle = '#b93a52'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-40, 20); ctx.quadraticCurveTo(-25, 40, -10, 25); ctx.stroke();
      // ureter
      ctx.strokeStyle = '#f2b9c3'; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.moveTo(12, 5); ctx.quadraticCurveTo(50, 20, 55, 110); ctx.stroke();
      ctx.restore();
    },
    kidneys(ctx) {
      ctx.save(); ctx.translate(-80, 0); ICONS.kidney(ctx, false); ctx.restore();
      ctx.save(); ctx.translate(80, 0); ICONS.kidney(ctx, true); ctx.restore();
      ctx.strokeStyle = '#c9476a'; ctx.lineWidth = 14; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -130); ctx.lineTo(0, 150); ctx.stroke();
      ctx.strokeStyle = '#5b7fd1'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(-14, -130); ctx.lineTo(-14, 150); ctx.stroke();
    },
    milk(ctx) {
      shadow(ctx, 26, 12, 0.3);
      ctx.fillStyle = '#ffffff'; rr(ctx, -60, -40, 120, 160, 10); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#dfe6f3'; ctx.beginPath(); ctx.moveTo(-60, -40); ctx.lineTo(-40, -100); ctx.lineTo(40, -100); ctx.lineTo(60, -40); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c3cde3'; ctx.fillRect(-40, -112, 80, 14);
      ctx.fillStyle = COL.blue; ctx.fillRect(-60, 20, 120, 60);
      ctx.fillStyle = '#fff'; ctx.font = `900 32px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('SUSU', 0, 62);
    },
    chicken(ctx) {
      ctx.save(); ctx.rotate(-0.6);
      shadow(ctx, 24, 10, 0.3);
      ctx.fillStyle = '#f4efe6'; rr(ctx, -12, 30, 24, 80, 10); ctx.fill();
      ctx.beginPath(); ctx.arc(-14, 112, 16, 0, 7); ctx.arc(14, 112, 16, 0, 7); ctx.fill();
      ctx.fillStyle = '#c8742f'; ctx.beginPath(); ctx.ellipse(0, -30, 70, 85, 0, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#e0913f'; ctx.beginPath(); ctx.ellipse(-12, -45, 45, 58, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.ellipse(-30, -70, 12, 22, 0.3, 0, 7); ctx.fill();
      ctx.restore();
    },
    egg(ctx) {
      shadow(ctx, 24, 10, 0.3);
      ctx.fillStyle = '#f7ead7'; ctx.beginPath(); ctx.ellipse(0, 0, 70, 92, 0, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = 'rgba(0,0,0,0.06)'; ctx.beginPath(); ctx.ellipse(18, 14, 50, 74, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(-26, -38, 12, 24, 0.4, 0, 7); ctx.fill();
    },
    paper(ctx) {
      shadow(ctx, 18, 8, 0.3);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-60, -80); ctx.lineTo(35, -80); ctx.lineTo(60, -55); ctx.lineTo(60, 80); ctx.lineTo(-60, 80); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#d6dcea'; ctx.beginPath(); ctx.moveTo(35, -80); ctx.lineTo(35, -55); ctx.lineTo(60, -55); ctx.fill();
      ctx.fillStyle = '#c4cce0'; for (let i = 0; i < 6; i++) rr(ctx, -42, -50 + i * 20, i % 3 === 2 ? 50 : 84, 7, 3), ctx.fill();
      ctx.fillStyle = COL.blue; rr(ctx, -42, 70 - 12, 40, 8, 3); ctx.fill();
    },
    doctor(ctx) {
      shadow(ctx, 26, 12, 0.3);
      // coat body
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-80, 200); ctx.lineTo(-70, 70); ctx.quadraticCurveTo(-60, 40, -20, 36); ctx.lineTo(20, 36); ctx.quadraticCurveTo(60, 40, 70, 70); ctx.lineTo(80, 200); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#4f8cff'; ctx.beginPath(); ctx.moveTo(-20, 36); ctx.lineTo(0, 90); ctx.lineTo(20, 36); ctx.fill();
      ctx.strokeStyle = '#d6dcea'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 90); ctx.lineTo(0, 200); ctx.stroke();
      // stethoscope
      ctx.strokeStyle = '#2b3150'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-28, 40); ctx.quadraticCurveTo(-40, 120, 0, 125); ctx.quadraticCurveTo(40, 120, 28, 40); ctx.stroke();
      ctx.fillStyle = '#8a93b3'; ctx.beginPath(); ctx.arc(0, 130, 12, 0, 7); ctx.fill();
      // head
      ctx.fillStyle = '#f0b98d'; ctx.fillRect(-14, 10, 28, 30);
      ctx.beginPath(); ctx.ellipse(0, -30, 50, 56, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b2233'; ctx.beginPath(); ctx.ellipse(0, -62, 52, 30, 0, Math.PI, 0); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-44, -48, 12, 24, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b2233'; ctx.beginPath(); ctx.arc(-17, -28, 5, 0, 7); ctx.arc(17, -28, 5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, -10, 14, 0.2, Math.PI - 0.2); ctx.stroke();
      ctx.fillStyle = 'rgba(239,62,92,0.35)'; ctx.beginPath(); ctx.arc(-30, -12, 8, 0, 7); ctx.arc(30, -12, 8, 0, 7); ctx.fill();
      // cross on pocket
      ctx.fillStyle = COL.red; ctx.fillRect(38, 120, 22, 7); ctx.fillRect(45.5, 112.5, 7, 22);
    },
    drop(ctx, color = '#4fb3ff') {
      shadow(ctx, 18, 8, 0.25);
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, -60); ctx.bezierCurveTo(30, -20, 45, 5, 45, 25);
      ctx.arc(0, 25, 45, 0, Math.PI); ctx.bezierCurveTo(-45, 5, -30, -20, 0, -60); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(-16, 22, 8, 16, 0.3, 0, 7); ctx.fill();
    },
    peedrop(ctx) { ICONS.drop(ctx, '#f5c842'); },
    glass(ctx) {
      shadow(ctx, 20, 8, 0.25);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.moveTo(-55, -80); ctx.lineTo(55, -80); ctx.lineTo(42, 85); ctx.lineTo(-42, 85); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#4fb3ff'; ctx.beginPath(); ctx.moveTo(-50, -30); ctx.lineTo(50, -30); ctx.lineTo(42, 85); ctx.lineTo(-42, 85); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-55, -80); ctx.lineTo(-42, 85); ctx.lineTo(42, 85); ctx.lineTo(55, -80); ctx.stroke();
    },
    belly(ctx, flat = false) {
      // a person seen from the front with a round belly (flat: slim waist)
      const bw = flat ? 62 : 140;
      shadow(ctx, 26, 12, 0.3);
      ctx.fillStyle = '#2b3150'; rr(ctx, -50, 150, 42, 120, 16); ctx.fill(); rr(ctx, 8, 150, 42, 120, 16); ctx.fill();
      ctx.fillStyle = '#4f8cff'; ctx.beginPath(); ctx.moveTo(-62, -20);
      ctx.quadraticCurveTo(-bw - 20, 80, -58, 165); ctx.lineTo(58, 165); ctx.quadraticCurveTo(bw + 20, 80, 62, -20);
      ctx.quadraticCurveTo(0, -40, -62, -20); ctx.fill(); noShadow(ctx);
      const ax = flat ? 78 : 128;
      ctx.fillStyle = '#3f78e6'; rr(ctx, -ax - 17, -10, 34, 130, 17); ctx.fill(); rr(ctx, ax - 17, -10, 34, 130, 17); ctx.fill();
      ctx.fillStyle = '#f0b98d'; ctx.beginPath(); ctx.arc(-ax, 128, 17, 0, 7); ctx.arc(ax, 128, 17, 0, 7); ctx.fill();
      ctx.fillRect(-14, -50, 28, 30);
      ctx.beginPath(); ctx.ellipse(0, -95, 50, 56, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b2233'; ctx.beginPath(); ctx.ellipse(0, -128, 52, 28, 0, Math.PI, 0); ctx.fill();
      ctx.beginPath(); ctx.arc(-17, -92, 5, 0, 7); ctx.arc(17, -92, 5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath();
      if (flat) ctx.arc(0, -75, 13, 0.2, Math.PI - 0.2); else { ctx.moveTo(-10, -68); ctx.lineTo(10, -68); }
      ctx.stroke();
      if (!flat) { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(-30, 70, 22, 40, 0.2, 0, 7); ctx.fill(); }
    },
    slim(ctx) { ICONS.belly(ctx, true); },
    organs(ctx) {
      // cross-section of the belly: liver + intestines wrapped in yellow fat blobs
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.beginPath(); ctx.ellipse(0, 10, 190, 165, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 6; ctx.stroke();
      shadow(ctx, 16, 6, 0.25);
      ctx.fillStyle = '#a8453f'; ctx.beginPath(); ctx.moveTo(-130, -70); ctx.bezierCurveTo(-110, -130, 40, -125, 90, -95);
      ctx.bezierCurveTo(60, -40, -60, -10, -130, -70); ctx.fill();
      ctx.fillStyle = '#f2a0b0';
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { ctx.beginPath(); ctx.ellipse(-90 + c * 60, 10 + r * 48, 34, 24, 0, 0, 7); ctx.fill(); }
      noShadow(ctx);
      ctx.strokeStyle = '#d97a8e'; ctx.lineWidth = 4;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { ctx.beginPath(); ctx.ellipse(-90 + c * 60, 10 + r * 48, 16, 9, 0, 0, 7); ctx.stroke(); }
    },
    fatblobs(ctx) {
      const P = [[-150, -20], [-140, 60], [-110, 130], [-40, 150], [40, 150], [110, 125], [150, 50], [145, -30], [100, -125], [-10, -40], [-60, 45], [60, 30], [0, 100]];
      P.forEach(([x, y], i) => {
        ctx.fillStyle = i % 2 ? '#ffd23f' : '#f7c52e'; ctx.beginPath(); ctx.arc(x, y, 26 + (i % 3) * 5, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(x - 8, y - 8, 7, 0, 7); ctx.fill();
      });
    },
    heart(ctx) {
      shadow(ctx, 18, 8, 0.3); ctx.fillStyle = COL.red; ctx.beginPath(); ctx.moveTo(0, 70);
      ctx.bezierCurveTo(-90, 10, -80, -80, 0, -40); ctx.bezierCurveTo(80, -80, 90, 10, 0, 70); ctx.fill(); noShadow(ctx);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.lineJoin = 'round'; ctx.beginPath();
      ctx.moveTo(-50, -5); ctx.lineTo(-20, -5); ctx.lineTo(-8, -28); ctx.lineTo(8, 18); ctx.lineTo(20, -5); ctx.lineTo(50, -5); ctx.stroke();
    },
    tape(ctx) {
      // measuring tape: a yellow band with ticks, rolled into a case
      shadow(ctx, 18, 8, 0.3);
      ctx.fillStyle = COL.yellow; rr(ctx, -40, -26, 200, 52, 6); ctx.fill();
      ctx.fillStyle = '#e8574b'; ctx.beginPath(); ctx.arc(-60, 0, 66, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#c23f37'; ctx.beginPath(); ctx.arc(-60, 0, 30, 0, 7); ctx.fill();
      ctx.strokeStyle = COL.ink; ctx.lineWidth = 3;
      for (let i = 0; i < 14; i++) { const x = 10 + i * 11; ctx.beginPath(); ctx.moveTo(x, -26); ctx.lineTo(x, i % 5 ? -12 : 0); ctx.stroke(); }
    },
    soda(ctx) {
      shadow(ctx, 20, 8, 0.3);
      ctx.fillStyle = '#e8574b'; rr(ctx, -50, -85, 100, 170, 18); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#c9ced9'; rr(ctx, -44, -98, 88, 18, 8); ctx.fill(); rr(ctx, -44, 80, 88, 14, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `900 30px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('GULA', 0, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; rr(ctx, -38, -70, 12, 130, 6); ctx.fill();
    },
    shoe(ctx) {
      shadow(ctx, 18, 8, 0.3);
      ctx.fillStyle = '#4f8cff'; ctx.beginPath(); ctx.moveTo(-100, 30); ctx.lineTo(-90, -40); ctx.quadraticCurveTo(-60, -50, -40, -30);
      ctx.quadraticCurveTo(0, 0, 60, 5); ctx.quadraticCurveTo(110, 12, 110, 40); ctx.lineTo(-100, 40); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#fff'; rr(ctx, -106, 36, 222, 22, 10); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-45 + i * 20, -18 + i * 6); ctx.lineTo(-30 + i * 20, -30 + i * 6); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 6;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-180 + i * 10, -20 + i * 25); ctx.lineTo(-130 + i * 10, -20 + i * 25); ctx.stroke(); }
    },
    dumbbell(ctx) {
      ctx.rotate(-0.3); shadow(ctx, 18, 8, 0.3);
      ctx.fillStyle = '#8a93b3'; rr(ctx, -70, -12, 140, 24, 10); ctx.fill();
      ctx.fillStyle = '#2b3150'; rr(ctx, -120, -55, 40, 110, 12); ctx.fill(); rr(ctx, 80, -55, 40, 110, 12); ctx.fill();
      rr(ctx, -82, -38, 18, 76, 6); ctx.fill(); rr(ctx, 64, -38, 18, 76, 6); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; rr(ctx, -114, -48, 10, 90, 5); ctx.fill(); rr(ctx, 86, -48, 10, 90, 5); ctx.fill();
    },
    plate(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 0, 150, 110, 0, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.strokeStyle = '#e3e7f0'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(0, 0, 118, 84, 0, 0, 7); ctx.stroke();
      // half veg, quarter protein, quarter rice
      ctx.fillStyle = '#2ec27e'; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-70 + (i % 3) * 30, -35 + Math.floor(i / 3) * 32, 22, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#22995f'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-55 + (i % 2) * 30, -20 + Math.floor(i / 2) * 32, 12, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#d98a43'; ctx.beginPath(); ctx.ellipse(55, -28, 48, 30, -0.3, 0, 7); ctx.fill();
      ctx.fillStyle = '#f4efe6'; ctx.beginPath(); ctx.ellipse(50, 38, 46, 28, 0.2, 0, 7); ctx.fill();
    },
    moon(ctx) {
      ctx.save(); ctx.beginPath(); ctx.rect(-200, -200, 400, 400); ctx.arc(45, -35, 80, 0, 7); ctx.clip('evenodd');
      shadow(ctx, 30, 0, 0.0); ctx.fillStyle = COL.yellow; ctx.beginPath(); ctx.arc(0, 0, 90, 0, 7); ctx.fill(); ctx.restore(); noShadow(ctx);
      ctx.fillStyle = '#fff'; ctx.font = `900 54px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText('z', 70, -40); ctx.font = `900 40px ${FONT}`; ctx.fillText('z', 110, -85);
    },
    situp(ctx) {
      // a person mid sit-up on a mat
      ctx.fillStyle = '#4f8cff'; rr(ctx, -170, 90, 340, 22, 11); ctx.fill();
      ctx.strokeStyle = '#2b3150'; ctx.lineWidth = 30; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-10, 75); ctx.lineTo(70, 10); ctx.lineTo(130, 75); ctx.stroke();
      ctx.strokeStyle = '#ef3e5c'; ctx.lineWidth = 46; ctx.beginPath(); ctx.moveTo(-10, 70); ctx.lineTo(-80, -10); ctx.stroke();
      ctx.strokeStyle = '#f0b98d'; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(-70, -15); ctx.lineTo(-40, 20); ctx.stroke();
      ctx.fillStyle = '#f0b98d'; ctx.beginPath(); ctx.arc(-105, -55, 36, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b2233'; ctx.beginPath(); ctx.arc(-110, -66, 36, Math.PI * 0.85, Math.PI * 1.9); ctx.fill();
      ctx.fillStyle = '#4fb3ff'; ctx.beginPath(); ctx.arc(-60, -90, 7, 0, 7); ctx.arc(-50, -70, 5, 0, 7); ctx.fill();
    },
    scale(ctx, _f, it = {}) {
      // bathroom scale with a display; it.label (e.g. "+2 KG"), it.labelColor
      shadow(ctx, 26, 12, 0.35); ctx.fillStyle = '#eef1f7'; rr(ctx, -130, -130, 260, 260, 46); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#dfe4ee'; rr(ctx, -100, 10, 80, 100, 22); ctx.fill(); rr(ctx, 20, 10, 80, 100, 22); ctx.fill();
      ctx.fillStyle = '#1d2340'; rr(ctx, -90, -105, 180, 82, 16); ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; textFit(ctx, it.label || '0.0', 156, 48); ctx.fillStyle = col(it.labelColor || 'red');
      ctx.fillText(it.label || '0.0', 0, -62);
    },
    rice(ctx) {
      shadow(ctx, 20, 8, 0.3);
      ctx.fillStyle = '#f7f4ee'; ctx.beginPath(); ctx.arc(0, -10, 95, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#4f8cff'; ctx.beginPath(); ctx.moveTo(-120, -10); ctx.lineTo(120, -10); ctx.quadraticCurveTo(110, 90, 0, 95); ctx.quadraticCurveTo(-110, 90, -120, -10); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#3f78e6'; rr(ctx, -45, 88, 90, 18, 8); ctx.fill();
      ctx.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-80 + i * 55, 40, 10, 0, 7); ctx.fill(); }
      ctx.fillStyle = 'rgba(0,0,0,0.06)'; for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.ellipse(-70 + (i * 37) % 140, -40 - (i * 13) % 50, 7, 4, i, 0, 7); ctx.fill(); }
    },
    salt(ctx) {
      shadow(ctx, 20, 8, 0.3);
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; rr(ctx, -55, -60, 110, 150, 24); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#c9ced9'; ctx.beginPath(); ctx.moveTo(-55, -50); ctx.quadraticCurveTo(-50, -110, 0, -112); ctx.quadraticCurveTo(50, -110, 55, -50); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2b3150'; [[-15, -90], [0, -96], [15, -90], [0, -80]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fill(); });
      ctx.fillStyle = '#e6e8ef'; rr(ctx, -44, 0, 88, 82, 16); ctx.fill();
      ctx.fillStyle = COL.ink; ctx.font = `900 30px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('SALT', 0, 52);
      ctx.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { ctx.fillRect(-20 + (i * 17) % 40, -140 - i * 14, 6, 6); }
    },
    chart(ctx) {
      // 7 daily weigh-ins that zigzag, with a calm downward trend line
      const pts = [-50, 0, -40, 10, 40, 0, 55];
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; rr(ctx, -260, -150, 520, 300, 30); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-230, -100 + i * 66); ctx.lineTo(230, -100 + i * 66); ctx.stroke(); }
      const X = (i) => -210 + i * 70;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.beginPath();
      pts.forEach((y, i) => (i ? ctx.lineTo(X(i), y) : ctx.moveTo(X(i), y))); ctx.stroke();
      pts.forEach((y, i) => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(i), y, 11, 0, 7); ctx.fill(); });
      ctx.strokeStyle = COL.green; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.setLineDash([24, 16]);
      ctx.beginPath(); ctx.moveTo(X(0), -40); ctx.lineTo(X(6), 45); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = `800 24px ${FONT}`; ctx.textAlign = 'center';
      ['I', 'S', 'R', 'K', 'J', 'S', 'A'].forEach((d, i) => ctx.fillText(d, X(i), 135));
    },
    fire(ctx) {
      shadow(ctx, 30, 0, 0.0);
      const flame = (sc, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, 90 * sc);
        ctx.bezierCurveTo(-80 * sc, 80 * sc, -85 * sc, -10 * sc, -30 * sc, -60 * sc); ctx.bezierCurveTo(-30 * sc, -20 * sc, -5 * sc, -20 * sc, 0, -100 * sc);
        ctx.bezierCurveTo(40 * sc, -60 * sc, 85 * sc, -10 * sc, 70 * sc, 40 * sc); ctx.bezierCurveTo(60 * sc, 75 * sc, 30 * sc, 90 * sc, 0, 90 * sc); ctx.fill(); };
      flame(1, '#ff7a3d'); ctx.save(); ctx.translate(0, 25); flame(0.6, '#ffd23f'); ctx.restore(); noShadow(ctx);
    },
    stairs(ctx) {
      shadow(ctx, 18, 8, 0.3); ctx.fillStyle = '#c9b8f0';
      for (let i = 0; i < 5; i++) { rr(ctx, -150 + i * 60, 90 - i * 45, 300 - i * 60, 45, 4); ctx.fill(); }
      noShadow(ctx); ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 5; i++) ctx.fillRect(-150 + i * 60, 90 - i * 45, 300 - i * 60, 6);
    },
    laptop(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#c9ced9'; rr(ctx, -120, -100, 240, 160, 14); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#2b3150'; rr(ctx, -106, -86, 212, 132, 8); ctx.fill();
      ctx.fillStyle = '#4f8cff'; for (let i = 0; i < 4; i++) { rr(ctx, -86, -66 + i * 26, 60 + (i * 37) % 90, 12, 6); ctx.fill(); }
      ctx.fillStyle = '#e3e7f0'; ctx.beginPath(); ctx.moveTo(-150, 60); ctx.lineTo(150, 60); ctx.lineTo(165, 85); ctx.lineTo(-165, 85); ctx.closePath(); ctx.fill();
    },
    phone(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#2b3150'; rr(ctx, -55, -100, 110, 200, 20); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#2ec27e'; rr(ctx, -45, -82, 90, 164, 12); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `900 22px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('CALL', 0, -40);
      ctx.beginPath(); ctx.arc(0, 30, 24, 0, 7); ctx.fill(); ctx.fillStyle = '#2ec27e'; ctx.font = `900 26px ${FONT}`; ctx.fillText('☎', 0, 40);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.arc(55, -90, 18 * i, -0.9, 0.2); ctx.stroke(); }
    },
    clock(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 95, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.strokeStyle = COL.ink; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, 95, 0, 7); ctx.stroke();
      ctx.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.lineWidth = i % 3 ? 3 : 6; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 72, Math.sin(a) * 72); ctx.lineTo(Math.cos(a) * 82, Math.sin(a) * 82); ctx.stroke(); }
      ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -55); ctx.moveTo(0, 0); ctx.lineTo(40, 0); ctx.stroke();
      ctx.fillStyle = COL.red; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill();
    },
    shirt(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#2ec27e'; ctx.beginPath();
      ctx.moveTo(-45, -95); ctx.quadraticCurveTo(0, -70, 45, -95); ctx.lineTo(120, -60); ctx.lineTo(95, 0); ctx.lineTo(70, -15);
      ctx.lineTo(70, 110); ctx.lineTo(-70, 110); ctx.lineTo(-70, -15); ctx.lineTo(-95, 0); ctx.lineTo(-120, -60); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; rr(ctx, -55, -20, 14, 110, 7); ctx.fill();
    },
    camera(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#2b3150'; rr(ctx, -110, -60, 220, 140, 22); ctx.fill(); rr(ctx, -40, -85, 80, 35, 10); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#c9ced9'; ctx.beginPath(); ctx.arc(0, 10, 50, 0, 7); ctx.fill(); ctx.fillStyle = '#4f8cff'; ctx.beginPath(); ctx.arc(0, 10, 32, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(-10, 0, 9, 0, 7); ctx.fill(); ctx.fillStyle = COL.yellow; ctx.fillRect(65, -45, 24, 14);
    },
    muscle(ctx) {
      // a chunk of lean muscle: deep red, smooth, with fibre lines and a thin silver sheath
      shadow(ctx, 26, 12, 0.35);
      ctx.fillStyle = '#b8323f'; ctx.beginPath(); ctx.moveTo(-95, -40);
      ctx.bezierCurveTo(-80, -95, 60, -100, 100, -50); ctx.bezierCurveTo(125, -10, 115, 60, 80, 85);
      ctx.bezierCurveTo(30, 110, -60, 105, -95, 70); ctx.bezierCurveTo(-120, 40, -115, -10, -95, -40); ctx.fill(); noShadow(ctx);
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#d9475a'; ctx.beginPath(); ctx.ellipse(-10, -20, 95, 55, -0.15, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(120,20,35,0.55)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(-120, i * 18 - 10); ctx.bezierCurveTo(-40, i * 18 - 30, 40, i * 18 + 10, 130, i * 18 - 15); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
      for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(-90, i * 30 - 5); ctx.bezierCurveTo(-30, i * 30 - 22, 30, i * 30 + 8, 95, i * 30 - 12); ctx.stroke(); }
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-50, -50, 26, 10, -0.3, 0, 7); ctx.fill();
    },
    fatlump(ctx) {
      // a lump of body fat: pale yellow, bumpy, made of many round fat cells
      shadow(ctx, 26, 12, 0.3);
      const B = [[-70, -40, 55], [0, -65, 58], [70, -40, 55], [-90, 20, 52], [-20, 5, 62], [55, 15, 60], [95, 40, 45], [-55, 70, 50], [15, 75, 55], [-100, -10, 40]];
      ctx.fillStyle = '#f2cf6b'; B.forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }); noShadow(ctx);
      B.forEach(([x, y, r], i) => {
        const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 2, x, y, r); g.addColorStop(0, '#fff3c4'); g.addColorStop(1, i % 2 ? '#f0c95a' : '#e9bd48');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 0.92, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(190,140,40,0.45)'; ctx.lineWidth = 3; ctx.stroke();
      });
    },
    chocolate(ctx) {
      ctx.rotate(-0.15); shadow(ctx, 20, 8, 0.3);
      ctx.fillStyle = '#6b3a24'; rr(ctx, -90, -120, 180, 240, 14); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#7f4a2f'; for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) { rr(ctx, -78 + c * 84, -108 + r * 56, 72, 46, 8); ctx.fill(); }
      ctx.fillStyle = '#ef3e5c'; ctx.beginPath(); ctx.moveTo(-96, 10); ctx.lineTo(96, 10); ctx.lineTo(96, 128); ctx.lineTo(-96, 128); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `900 34px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('CHOCO', 0, 80);
    },
    donut(ctx) {
      ctx.beginPath(); ctx.arc(0, 0, 140, 0, Math.PI * 2); ctx.moveTo(30, 0); ctx.arc(0, 0, 30, 0, Math.PI * 2, true); ctx.clip('evenodd');
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#e0a15c'; ctx.beginPath(); ctx.arc(0, 0, 100, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#f27a93'; ctx.beginPath();
      for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2, r = 84 + (i % 2) * 8; i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill();
      ['#ffd23f', '#4fb3ff', '#2ec27e', '#fff'].forEach((c, k) => { ctx.fillStyle = c; for (let i = 0; i < 5; i++) { const a = (i * 1.3 + k * 0.7), r = 50 + (i * 13) % 26; ctx.save(); ctx.translate(Math.cos(a) * r, Math.sin(a) * r); ctx.rotate(a * 2); rr(ctx, -9, -3, 18, 6, 3); ctx.fill(); ctx.restore(); } });
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, 0, 32, 0, 7); ctx.stroke();
    },
    calendar(ctx, _f, it = {}) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#fff'; rr(ctx, -120, -110, 240, 230, 22); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = COL.red; rr(ctx, -120, -110, 240, 60, [22, 22, 0, 0]); ctx.fill();
      ctx.fillStyle = '#2b3150'; rr(ctx, -70, -128, 16, 40, 8); ctx.fill(); rr(ctx, 54, -128, 16, 40, 8); ctx.fill();
      for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
        const hi = (it.mark || []).includes(r * 5 + c);
        ctx.fillStyle = hi ? '#f27a93' : '#e3e7f0'; ctx.beginPath(); ctx.arc(-88 + c * 44, -18 + r * 38, 14, 0, 7); ctx.fill();
      }
    },
    coffee(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-70, -60); ctx.lineTo(70, -60); ctx.lineTo(55, 80); ctx.quadraticCurveTo(0, 95, -55, 80); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(78, 0, 30, -1.2, 1.2); ctx.stroke();
      ctx.fillStyle = '#6b3a24'; ctx.beginPath(); ctx.ellipse(0, -58, 66, 12, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 26, -80); ctx.bezierCurveTo(i * 26 - 14, -100, i * 26 + 14, -115, i * 26, -135); ctx.stroke(); }
    },
    bed(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#7c5cd6'; rr(ctx, -170, -20, 340, 90, 18); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#5a3fb0'; rr(ctx, -180, -110, 40, 200, 14); ctx.fill(); rr(ctx, 150, -50, 30, 140, 12); ctx.fill();
      ctx.fillStyle = '#fff'; rr(ctx, -135, -55, 90, 45, 20); ctx.fill();
      ctx.fillStyle = '#4f8cff'; rr(ctx, -50, -45, 215, 60, 22); ctx.fill();
      ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(-95, -50, 30, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b2233'; ctx.beginPath(); ctx.arc(-98, -62, 30, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(-85, -48, 7, 0.2, Math.PI - 0.2); ctx.stroke();
    },
    brain(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#f2a0b0';
      [[-55, -30, 55], [0, -55, 58], [55, -30, 55], [-60, 30, 50], [0, 20, 60], [60, 30, 50]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }); noShadow(ctx);
      ctx.strokeStyle = '#d97a8e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -100); ctx.lineTo(0, 70); ctx.stroke();
      [[-70, -40, -30, -10], [-80, 30, -40, 10], [70, -40, 30, -10], [80, 30, 40, 10], [-40, -80, -20, -50], [40, -80, 20, -50]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.quadraticCurveTo((a + c) / 2, b - 20, c, d); ctx.stroke(); });
    },
    hormone(ctx, _f, it = {}) {
      // a small molecule: hexagon ring + bonds, colour it.color
      const c = col(it.color || 'pink'); ctx.strokeStyle = c; ctx.lineWidth = 10; ctx.lineJoin = 'round'; shadow(ctx, 14, 4, 0.25);
      const hex = (cx, cy) => { ctx.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; ctx.lineTo(cx + Math.cos(a) * 42, cy + Math.sin(a) * 42); } ctx.stroke(); };
      hex(-40, 0); hex(32, -42); hex(32, 42); noShadow(ctx);
      ctx.fillStyle = '#fff'; [[-110, 0], [100, -80], [100, 80]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.fill(); });
    },
    tehtarik(ctx, _f, it = {}) {
      if (it.tehO) { shadow(ctx, 20, 8, 0.3); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.moveTo(-80, -130); ctx.lineTo(80, -130); ctx.lineTo(62, 130); ctx.lineTo(-62, 130); ctx.closePath(); ctx.fill(); noShadow(ctx); ctx.fillStyle = '#b4522a'; ctx.beginPath(); ctx.moveTo(-74, -90); ctx.lineTo(74, -90); ctx.lineTo(62, 125); ctx.lineTo(-62, 125); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(ctx, -60, -80, 16, 180, 8); ctx.fill(); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(60, -100, 34, 0, 7); ctx.fill(); return; }
      shadow(ctx, 20, 8, 0.3);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.moveTo(-80, -130); ctx.lineTo(80, -130); ctx.lineTo(62, 130); ctx.lineTo(-62, 130); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#c98a4b'; ctx.beginPath(); ctx.moveTo(-74, -70); ctx.lineTo(74, -70); ctx.lineTo(62, 125); ctx.lineTo(-62, 125); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f5e2c4'; ctx.beginPath(); ctx.moveTo(-78, -112); ctx.lineTo(78, -112); ctx.lineTo(75, -70); ctx.lineTo(-75, -70); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff4e2'; [[-50, -112], [-15, -118], [25, -114], [58, -110]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 18, 0, 7); ctx.fill(); });
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(ctx, -60, -60, 16, 160, 8); ctx.fill();
    },
    boba(ctx) {
      ctx.fillStyle = '#ff7aa8'; rr(ctx, 10, -230, 22, 120, 10); ctx.fill();
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#f2f2f7'; ctx.beginPath(); ctx.ellipse(0, -128, 92, 26, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.moveTo(-86, -120); ctx.lineTo(86, -120); ctx.lineTo(66, 140); ctx.lineTo(-66, 140); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#d9a47a'; ctx.beginPath(); ctx.moveTo(-82, -95); ctx.lineTo(82, -95); ctx.lineTo(66, 136); ctx.lineTo(-66, 136); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a2418'; for (let i = 0; i < 14; i++) { const x = -52 + (i % 5) * 26 + (Math.floor(i / 5) % 2) * 12, y = 118 - Math.floor(i / 5) * 24; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#7c5cd6'; rr(ctx, -70, -40, 140, 50, 12); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `900 28px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('BOBA', 0, -14);
    },
    spoon(ctx, _f, it = {}) {
      // teaspoon heaped with sugar
      ctx.rotate(-0.5); shadow(ctx, 14, 6, 0.3);
      ctx.fillStyle = '#c9d1e0'; rr(ctx, 30, -10, 170, 20, 10); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-20, 0, 60, 40, 0, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-20, -10, 54, 30, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#e8ecf3'; for (let i = 0; i < 9; i++) { ctx.fillRect(-60 + i * 10, -22 - (i % 3) * 6, 7, 7); }
    },
    nasilemak(ctx) {
      shadow(ctx, 22, 8, 0.3); ctx.fillStyle = '#3f9b48'; ctx.beginPath(); ctx.ellipse(0, 20, 190, 110, 0, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.strokeStyle = '#2e7a37'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-170, 20); ctx.lineTo(170, 20); ctx.stroke();
      ctx.fillStyle = '#fbfaf4'; ctx.beginPath(); ctx.arc(-30, 0, 80, Math.PI, 0); ctx.lineTo(50, 30); ctx.lineTo(-110, 30); ctx.fill();
      ctx.fillStyle = '#c4361e'; ctx.beginPath(); ctx.ellipse(80, -10, 50, 30, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(70, 55, 40, 26, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffc53d'; ctx.beginPath(); ctx.arc(70, 55, 14, 0, 7); ctx.fill();
      ctx.fillStyle = '#d9a35c'; [[-110, 60], [-90, 70], [-70, 62], [-100, 80]].forEach(([x, y]) => { ctx.beginPath(); ctx.ellipse(x, y, 10, 7, 0.4, 0, 7); ctx.fill(); });
      ctx.fillStyle = '#9fd36a'; [[-20, 70], [10, 75]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 16, 0, 7); ctx.fill(); });
    },
    oil(ctx) {
      shadow(ctx, 18, 6, 0.3); ctx.fillStyle = 'rgba(255,214,80,0.85)';
      ctx.beginPath(); ctx.moveTo(-30, -150); ctx.lineTo(30, -150); ctx.lineTo(30, -90); ctx.quadraticCurveTo(80, -60, 80, 0); ctx.lineTo(80, 130); ctx.quadraticCurveTo(80, 150, 60, 150); ctx.lineTo(-60, 150); ctx.quadraticCurveTo(-80, 150, -80, 130); ctx.lineTo(-80, 0); ctx.quadraticCurveTo(-80, -60, -30, -90); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#2ec27e'; rr(ctx, -36, -190, 72, 44, 10); ctx.fill();
      ctx.fillStyle = '#fff'; rr(ctx, -62, 10, 124, 80, 14); ctx.fill(); ctx.fillStyle = '#c98a1a'; ctx.font = `900 34px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('OIL', 0, 52);
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; rr(ctx, -64, -20, 14, 140, 7); ctx.fill();
    },
    desk(ctx) {
      // office desk with laptop and a mug
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#a77b52'; rr(ctx, -220, 40, 440, 34, 10); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#8a6040'; ctx.fillRect(-200, 74, 24, 120); ctx.fillRect(176, 74, 24, 120);
      ctx.fillStyle = '#2b3150'; rr(ctx, -120, -120, 200, 140, 12); ctx.fill(); ctx.fillStyle = '#4fb3ff'; rr(ctx, -108, -108, 176, 112, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; for (let i = 0; i < 4; i++) { rr(ctx, -96, -96 + i * 24, 80 + (i % 2) * 50, 10, 5); ctx.fill(); }
      ctx.fillStyle = '#c9d1e0'; rr(ctx, -140, 20, 240, 22, 6); ctx.fill();
      ctx.fillStyle = '#fff'; rr(ctx, 130, -30, 56, 70, 10); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(190, 5, 16, -1.3, 1.3); ctx.stroke();
      ctx.fillStyle = '#6b3a24'; ctx.fillRect(136, -24, 44, 10);
    },
    lunchbox(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#4f8cff'; rr(ctx, -170, -40, 340, 150, 26); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#fff'; rr(ctx, -150, -25, 300, 120, 18); ctx.fill();
      ctx.fillStyle = '#e3e7f0'; ctx.fillRect(-2, -25, 6, 120); ctx.fillRect(4, 32, 146, 6);
      ctx.fillStyle = '#fbfaf4'; ctx.beginPath(); ctx.ellipse(-75, 40, 60, 40, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2ec27e'; [[40, 0], [70, 8], [100, 0], [120, 10]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 16, 0, 7); ctx.fill(); });
      ctx.fillStyle = '#d98a3c'; ctx.beginPath(); ctx.ellipse(78, 68, 56, 22, 0.1, 0, 7); ctx.fill();
      ctx.fillStyle = '#2e6bd6'; rr(ctx, -170, -70, 340, 36, 14); ctx.fill();
    },
    karipap(ctx) {
      shadow(ctx, 18, 6, 0.3); ctx.fillStyle = '#e0a04a'; ctx.beginPath(); ctx.arc(0, 30, 110, Math.PI, 0); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.strokeStyle = '#b8752a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (let i = 0; i <= 9; i++) { const a = Math.PI + i / 9 * Math.PI; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 100, 30 + Math.sin(a) * 100); ctx.lineTo(Math.cos(a) * 116, 30 + Math.sin(a) * 116); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.ellipse(-30, -20, 30, 14, -0.4, 0, 7); ctx.fill();
    },
    cake(ctx) {
      shadow(ctx, 18, 6, 0.3); ctx.fillStyle = '#f7d9b0'; ctx.beginPath(); ctx.moveTo(-120, 60); ctx.lineTo(120, 60); ctx.lineTo(120, -30); ctx.lineTo(-120, -60); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#ef7aa1'; ctx.fillRect(-120, 0, 240, 16);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-126, -62); ctx.lineTo(126, -32); ctx.lineTo(126, -14); ctx.lineTo(-126, -44); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ef3e5c'; ctx.beginPath(); ctx.arc(30, -60, 22, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd23f'; rr(ctx, -60, -130, 12, 60, 5); ctx.fill(); ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.ellipse(-54, -144, 10, 16, 0, 0, 7); ctx.fill();
    },
    roticanai(ctx) {
      shadow(ctx, 18, 6, 0.3); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 20, 170, 80, 0, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#e8b766'; ctx.beginPath(); ctx.ellipse(-20, 10, 120, 56, 0.1, 0, 7); ctx.fill();
      ctx.strokeStyle = '#c98a3c'; ctx.lineWidth = 5; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(-20, 10, 100 - i * 22, 44 - i * 10, 0.1, 0.3, 2.6); ctx.stroke(); }
      ctx.fillStyle = '#d9822b'; ctx.beginPath(); ctx.ellipse(120, 30, 34, 22, 0, 0, 7); ctx.fill();
    },
    tosai(ctx) {
      shadow(ctx, 18, 6, 0.3); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 20, 170, 80, 0, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#e9c27a'; ctx.beginPath(); ctx.moveTo(-150, 30); ctx.quadraticCurveTo(0, -60, 150, 10); ctx.lineTo(140, 40); ctx.quadraticCurveTo(0, 0, -140, 50); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f3ead6'; ctx.beginPath(); ctx.arc(-60, 60, 24, 0, 7); ctx.fill(); ctx.fillStyle = '#d97a2b'; ctx.beginPath(); ctx.arc(10, 66, 22, 0, 7); ctx.fill();
    },
    noodles(ctx, _f, it = {}) {
      shadow(ctx, 18, 6, 0.3);
      if (it.soup) {
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 150, 0, Math.PI); ctx.closePath(); ctx.fill(); noShadow(ctx);
        ctx.fillStyle = '#e8c27a'; ctx.beginPath(); ctx.ellipse(0, 0, 140, 30, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 7; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 30 - 10, -6); ctx.quadraticCurveTo(i * 30 + 6, 8, i * 30 + 14, -4); ctx.stroke(); }
        ctx.fillStyle = '#2ec27e'; ctx.beginPath(); ctx.arc(-60, -6, 14, 0, 7); ctx.arc(70, -4, 12, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 6; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 40, -40); ctx.bezierCurveTo(i * 40 - 12, -60, i * 40 + 12, -75, i * 40, -95); ctx.stroke(); }
      } else {
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 20, 170, 80, 0, 0, 7); ctx.fill(); noShadow(ctx);
        ctx.fillStyle = '#d9822b'; ctx.beginPath(); ctx.ellipse(0, 10, 120, 54, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = '#f0a23f'; ctx.lineWidth = 7; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(-100 + i * 22, -20 + (i % 3) * 10); ctx.quadraticCurveTo(-80 + i * 22, 10, -100 + i * 24, 40); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,214,80,0.6)'; ctx.beginPath(); ctx.ellipse(60, 40, 40, 12, 0, 0, 7); ctx.fill();
      }
    },
    bottle(ctx) {
      shadow(ctx, 18, 6, 0.3); ctx.fillStyle = 'rgba(160,210,255,0.55)'; rr(ctx, -60, -140, 120, 280, 34); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#4fb3ff'; rr(ctx, -60, -40, 120, 180, [0, 0, 34, 34]); ctx.fill();
      ctx.fillStyle = '#2b3150'; rr(ctx, -40, -180, 80, 46, 12); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `900 34px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('1L', 0, 40);
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; rr(ctx, -46, -120, 14, 220, 7); ctx.fill();
    },
    fridge(ctx, _f, it = {}) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#e8ecf3'; rr(ctx, -110, -180, 220, 360, 24); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#c9d1e0'; ctx.fillRect(-110, -60, 220, 8); rr(ctx, 70, -150, 14, 60, 7); ctx.fill(); rr(ctx, 70, -30, 14, 80, 7); ctx.fill();
      if (it.open) { ctx.fillStyle = '#fff7d6'; rr(ctx, -96, -40, 150, 210, 12); ctx.fill(); ctx.fillStyle = '#ef7a8a'; ctx.beginPath(); ctx.arc(-40, 20, 22, 0, 7); ctx.fill(); ctx.fillStyle = '#6b3a24'; rr(ctx, -10, 90, 50, 40, 6); ctx.fill(); ctx.fillStyle = '#2ec27e'; ctx.beginPath(); ctx.arc(20, 10, 18, 0, 7); ctx.fill(); }
    },
    chips(ctx) {
      ctx.rotate(0.12); shadow(ctx, 18, 6, 0.3); ctx.fillStyle = '#ef3e5c';
      ctx.beginPath(); ctx.moveTo(-100, -140); ctx.lineTo(100, -140); ctx.lineTo(90, 140); ctx.lineTo(-90, 140); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#c42a46'; for (let i = 0; i < 9; i++) { ctx.fillRect(-100 + i * 22, -150, 12, 14); ctx.fillRect(-90 + i * 20, 136, 10, 12); }
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, 10, 60, 0, 7); ctx.fill();
      ctx.fillStyle = COL.ink; ctx.font = `900 30px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('KEROPOK', 0, -90);
      ctx.fillStyle = '#e8a83a'; ctx.beginPath(); ctx.ellipse(0, 10, 40, 26, 0.3, 0, 7); ctx.fill();
    },
    apple(ctx) {
      shadow(ctx, 18, 6, 0.3); ctx.fillStyle = '#ef3e5c'; ctx.beginPath(); ctx.arc(-40, 10, 80, 0, 7); ctx.arc(40, 10, 80, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#6b3a24'; rr(ctx, -6, -110, 12, 50, 6); ctx.fill();
      ctx.fillStyle = '#2ec27e'; ctx.beginPath(); ctx.ellipse(34, -92, 34, 16, -0.5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.ellipse(-60, -10, 16, 34, 0.3, 0, 7); ctx.fill();
    },
    lemon(ctx) {
      shadow(ctx, 18, 6, 0.3); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, 0, 90, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#fff6c9'; ctx.beginPath(); ctx.arc(0, 0, 74, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe36b'; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 66, i * Math.PI / 4 + 0.08, (i + 1) * Math.PI / 4 - 0.08); ctx.closePath(); ctx.fill(); }
    },
    cup(ctx, _f, it = {}) {
      // takeaway cafe cup; kind: americano | latte | caramel | frappe
      const k = it.kind || 'latte', drink = { americano: '#3b2414', latte: '#c99a6b', caramel: '#d9a05b', frappe: '#b9835a' }[k];
      shadow(ctx, 20, 8, 0.3);
      if (k === 'frappe' || k === 'caramel') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.moveTo(-70, -70); ctx.lineTo(70, -70); ctx.lineTo(52, 110); ctx.lineTo(-52, 110); ctx.closePath(); ctx.fill(); noShadow(ctx);
        ctx.fillStyle = drink; ctx.beginPath(); ctx.moveTo(-64, -50); ctx.lineTo(64, -50); ctx.lineTo(50, 102); ctx.lineTo(-50, 102); ctx.closePath(); ctx.fill();
        if (k === 'caramel') { ctx.fillStyle = '#f4e6cf'; ctx.fillRect(-60, -50, 120, 40); }
        ctx.strokeStyle = '#8a4b16'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-50, 20); ctx.quadraticCurveTo(0, 0, 50, 30); ctx.moveTo(-45, 60); ctx.quadraticCurveTo(0, 40, 45, 70); ctx.stroke();
        if (k === 'frappe') {
          ctx.fillStyle = '#fff'; [[-40, -80, 34], [0, -100, 40], [40, -80, 34], [0, -130, 26]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); });
          ctx.strokeStyle = '#8a4b16'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-30, -110); ctx.quadraticCurveTo(0, -130, 30, -100); ctx.stroke();
          ctx.strokeStyle = '#2ec27e'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(20, -60); ctx.lineTo(50, -190); ctx.stroke();
        } else { ctx.fillStyle = '#fff'; rr(ctx, -76, -88, 152, 24, 10); ctx.fill(); }
      } else {
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-68, -80); ctx.lineTo(68, -80); ctx.lineTo(52, 110); ctx.lineTo(-52, 110); ctx.closePath(); ctx.fill(); noShadow(ctx);
        ctx.fillStyle = k === 'americano' ? '#3b2414' : '#a87a52'; ctx.beginPath(); ctx.moveTo(-62, -10); ctx.lineTo(62, -10); ctx.lineTo(57, 45); ctx.lineTo(-57, 45); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#2b3150'; rr(ctx, -78, -104, 156, 30, 12); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 26, -118); ctx.bezierCurveTo(i * 26 - 14, -138, i * 26 + 14, -150, i * 26, -170); ctx.stroke(); }
      }
    },
    ring(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 26; ctx.beginPath(); ctx.arc(0, 30, 80, 0, 7); ctx.stroke(); noShadow(ctx);
      ctx.fillStyle = '#9fe3ff'; ctx.beginPath(); ctx.moveTo(-45, -60); ctx.lineTo(45, -60); ctx.lineTo(65, -90); ctx.lineTo(0, -150); ctx.lineTo(-65, -90); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.moveTo(-30, -90); ctx.lineTo(0, -140); ctx.lineTo(-5, -90); ctx.closePath(); ctx.fill();
    },
    nugget(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#d98a2b';
      [[-60, 10, 60, 44, -0.3], [55, 0, 58, 42, 0.4], [0, -50, 56, 40, 0.1]].forEach(([x, y, a, b, r]) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, r, 0, 7); ctx.fill(); }); noShadow(ctx);
      ctx.fillStyle = '#f2b84b'; [[-60, 10], [55, 0], [0, -50]].forEach(([x, y]) => { for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x - 25 + i * 12, y - 8 + (i % 2) * 14, 6, 0, 7); ctx.fill(); } });
    },
    tyre(ctx, _f, it = {}) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#2b2b33'; ctx.beginPath(); ctx.arc(0, 0, 120, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#9aa3b5'; ctx.beginPath(); ctx.arc(0, 0, 60, 0, 7); ctx.fill();
      ctx.fillStyle = '#5c6476'; for (let i = 0; i < 5; i++) { const a = i * 1.2566; ctx.beginPath(); ctx.arc(Math.cos(a) * 32, Math.sin(a) * 32, 9, 0, 7); ctx.fill(); }
      ctx.strokeStyle = '#44444f'; ctx.lineWidth = 8; for (let i = 0; i < 16; i++) { const a = i * 0.3927; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 95, Math.sin(a) * 95); ctx.lineTo(Math.cos(a) * 118, Math.sin(a) * 118); ctx.stroke(); }
      if (it.flat) { ctx.fillStyle = '#2b2b33'; ctx.beginPath(); ctx.ellipse(0, 100, 150, 34, 0, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 7; ctx.lineCap = 'round'; [[150, 40, 200, 10], [160, 80, 215, 80], [150, 120, 200, 150]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); }); }
    },
    kid(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#ffb347'; rr(ctx, -55, -10, 110, 120, 40); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#2b3150'; rr(ctx, -45, 100, 36, 60, 14); ctx.fill(); rr(ctx, 9, 100, 36, 60, 14); ctx.fill();
      ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(0, -70, 62, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b2233'; ctx.beginPath(); ctx.arc(0, -88, 62, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
      ctx.beginPath(); ctx.arc(-20, -68, 7, 0, 7); ctx.arc(20, -68, 7, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, -50, 16, 0.2, Math.PI - 0.2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,120,120,0.5)'; ctx.beginPath(); ctx.arc(-38, -50, 10, 0, 7); ctx.arc(38, -50, 10, 0, 7); ctx.fill();
    },
    tauhu(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#f6e7b8'; rr(ctx, -110, -30, 120, 100, 14); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#fff6d6'; rr(ctx, -110, -60, 120, 34, 12); ctx.fill();
      ctx.fillStyle = '#c99a4b'; rr(ctx, 20, -40, 110, 110, 16); ctx.fill(); ctx.fillStyle = '#f4dca0';
      for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.ellipse(38 + (i % 4) * 25, -20 + Math.floor(i / 4) * 32, 8, 6, 0, 0, 7); ctx.fill(); }
    },
    fish(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#6fb3e0'; ctx.beginPath(); ctx.ellipse(-10, 0, 110, 60, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(90, 0); ctx.lineTo(160, -55); ctx.lineTo(160, 55); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-70, -12, 14, 0, 7); ctx.fill(); ctx.fillStyle = '#2b2233'; ctx.beginPath(); ctx.arc(-70, -12, 7, 0, 7); ctx.fill();
      ctx.strokeStyle = '#4a8fc0'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(-35, 0, 40, -1, 1); ctx.stroke();
    },
    oats(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 20, 130, 40, 0, 0, Math.PI); ctx.fill();
      ctx.fillRect(-130, -10, 260, 30); noShadow(ctx);
      ctx.fillStyle = '#e8d3a5'; ctx.beginPath(); ctx.ellipse(0, -10, 128, 30, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#c8ad74'; for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.ellipse(-100 + (i * 37) % 200, -18 + (i % 3) * 8, 9, 5, i, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#7c5cd6'; [[-30, -24], [20, -20], [60, -14]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill(); });
    },
    veg(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#4fb3e0'; rr(ctx, -100, -120, 200, 240, 20); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; rr(ctx, -80, -100, 160, 50, 10); ctx.fill();
      ctx.fillStyle = '#2b3150'; ctx.font = '900 30px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('BEKU', 0, -74);
      ctx.fillStyle = '#2ec27e'; [[-40, 10], [30, 0], [-10, 60], [45, 60]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 26, 0, 7); ctx.fill(); });
      ctx.fillStyle = '#ff8a3d'; [[0, 20], [-50, 70]].forEach(([x, y]) => { rr(ctx, x - 8, y - 22, 16, 44, 6); ctx.fill(); });
      ctx.fillStyle = '#ffd23f'; [[60, 25], [10, 90], [-60, 40]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); });
    },
    bread(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#b5773c'; ctx.beginPath(); ctx.arc(-50, -40, 60, Math.PI, 0); ctx.arc(50, -40, 60, Math.PI, 0); ctx.lineTo(100, 100); ctx.lineTo(-100, 100); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#e8c58f'; ctx.beginPath(); ctx.arc(-45, -30, 45, Math.PI, 0); ctx.arc(45, -30, 45, Math.PI, 0); ctx.lineTo(85, 85); ctx.lineTo(-85, 85); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b5773c'; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(-55 + (i % 3) * 55, -10 + Math.floor(i / 3) * 32, 5, 0, 7); ctx.fill(); }
    },
    can(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#c9ced8'; rr(ctx, -90, -40, 180, 110, 14); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#4f8cff'; ctx.fillRect(-90, -20, 180, 70);
      ctx.fillStyle = '#fff'; ctx.font = '900 40px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('TUNA', 0, 16);
      ctx.fillStyle = '#e3e7f0'; ctx.beginPath(); ctx.ellipse(0, -40, 90, 18, 0, 0, 7); ctx.fill();
    },
    biscuit(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#d9a05b'; ctx.beginPath(); ctx.arc(-40, 10, 80, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(60, -20, 70, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#5a3420'; [[-70, -10], [-30, 40], [-10, -20], [-60, 50], [40, -40], [80, 0], [60, -60]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fill(); });
    },
    pants(ctx, _f, it = {}) {
      // work trousers with belt; it.loose shows a gap at the waist
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#3a4a78';
      ctx.beginPath(); ctx.moveTo(-100, -110); ctx.lineTo(100, -110); ctx.lineTo(115, 150); ctx.lineTo(18, 150); ctx.lineTo(0, -10); ctx.lineTo(-18, 150); ctx.lineTo(-115, 150); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#5b3a24'; ctx.fillRect(-104, -130, 208, 30);
      ctx.fillStyle = '#ffd23f'; rr(ctx, -22, -136, 44, 42, 6); ctx.fill(); ctx.fillStyle = '#5b3a24'; ctx.fillRect(-12, -126, 24, 22);
      ctx.fillStyle = '#2b2233'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(45 + i * 16, -115, 4, 0, 7); ctx.fill(); }
      if (it.loose) { ctx.strokeStyle = '#2ec27e'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-150, -115); ctx.lineTo(-120, -115); ctx.moveTo(120, -115); ctx.lineTo(150, -115); ctx.moveTo(-150, -135); ctx.lineTo(-130, -150); ctx.moveTo(150, -135); ctx.lineTo(130, -150); ctx.stroke(); }
    },
    watch(ctx) {
      shadow(ctx, 20, 8, 0.3); ctx.fillStyle = '#4f8cff'; rr(ctx, -40, -150, 80, 300, 26); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#c9ced8'; ctx.beginPath(); ctx.arc(0, 0, 78, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 64, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2b3150'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -40); ctx.moveTo(0, 0); ctx.lineTo(30, 14); ctx.stroke();
    },
    check(ctx) { badge(ctx, COL.green, (c) => { c.beginPath(); c.moveTo(-22, 2); c.lineTo(-6, 18); c.lineTo(24, -16); c.stroke(); }); },
    cross(ctx) { badge(ctx, COL.red, (c) => { c.beginPath(); c.moveTo(-17, -17); c.lineTo(17, 17); c.moveTo(17, -17); c.lineTo(-17, 17); c.stroke(); }); },
    question(ctx) { badge(ctx, COL.red, (c) => { c.fillStyle = '#fff'; c.font = `900 52px ${FONT}`; c.textAlign = 'center'; c.fillText('?', 0, 19); }); },
  };
  function badge(ctx, color, inner) {
    shadow(ctx, 14, 5, 0.3); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, 40, 0, 7); ctx.fill(); noShadow(ctx);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; inner(ctx);
  }


  // ---------- cartoon character ----------
  // origin at the hips; about 480 px tall at s = 1 (head top ≈ -300, feet ≈ +200)
  const POSES = {
    down:  { r: [[100, -30], [92, 45]],  l: [[-100, -30], [-92, 45]] },
    wave:  { r: [[150, -150], [150, -255]], l: [[-100, -30], [-92, 45]] },
    point: { r: [[150, -120], [225, -175]], l: [[-100, -30], [-92, 45]] },
    hips:  { r: [[140, -45], [82, 15]], l: [[-140, -45], [-82, 15]] },
    belly: { r: [[110, -25], [40, 10]], l: [[-110, -25], [-40, 10]] },
    head:  { r: [[150, -160], [70, -255]], l: [[-100, -30], [-92, 45]] },
    hold:  { r: [[105, -40], [40, -55]], l: [[-105, -40], [-40, -55]] },
    shrug: { r: [[140, -60], [175, -120]], l: [[-140, -60], [-175, -120]] },
  };
  const lerp = (a, b, k) => a + (b - a) * k;
  function track(list, t, def) {
    // [{cueT, v}] -> current value and the previous one with blend factor
    let cur = def, prev = def, k = 1;
    for (const e of list) { if (t >= e.t) { prev = cur; cur = e.v; k = clamp((t - e.t) / 0.28); } }
    return { cur, prev, k: easeOut(k) };
  }
  function drawPerson(ctx, it, t, lt) {
    const woman = it.gender !== 'man', hijab = woman && it.hijab !== false;
    const skin = it.skin || '#f1c27d', top = col(it.top || (woman ? '#ef7aa1' : '#4f8cff')), bottom = col(it.bottom || '#2b3150');
    const scarf = col(it.scarf || '#7c5cd6');
    const P = track(it.poseT || [], t, it.pose || 'down'), E = track(it.exprT || [], t, it.expr || 'happy');
    const B = track(it.bellyT || [], t, it.belly || 0); const belly = lerp(+B.prev, +B.cur, B.k);
    const breathe = Math.sin(t * 2.2 + (it.x || 0)) * 3;
    ctx.translate(0, breathe * 0.4);
    // exercise loop: it.ex = squat | march | push (with it.speed), active from it.t
    const ex = it.ex, ph = Math.sin(lt * (it.speed || 3)), q = ex === 'squat' ? (ph + 1) / 2 : 0;
    if (ex === 'push') { ctx.rotate(0.28); ctx.translate(-ph * 14, 0); }
    // legs + shoes
    ctx.fillStyle = bottom;
    if (it.pants || ex) {
      const drop = 60 * q;
      ctx.strokeStyle = bottom; ctx.lineWidth = 50; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const sd of [-1, 1]) {
        const lift = ex === 'march' ? Math.max(0, ph * sd) : 0;
        const hip = [sd * 32, 50 + drop], knee = [sd * (40 + 90 * q + 45 * lift), 115 + 5 * q - 45 * lift], foot = [sd * (42 + 20 * lift), 178 - 110 * lift];
        ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(knee[0], knee[1]); ctx.lineTo(foot[0], foot[1]); ctx.stroke();
        ctx.fillStyle = '#1d2340'; ctx.beginPath(); ctx.ellipse(foot[0] + sd * 4, foot[1] + 14, 38, 16, 0, 0, 7); ctx.fill();
      }
      ctx.translate(0, drop);
    } else {
      if (woman) { ctx.beginPath(); ctx.moveTo(-78, 40); ctx.lineTo(78, 40); ctx.lineTo(92, 178); ctx.lineTo(-92, 178); ctx.closePath(); ctx.fill(); }
      else { rr(ctx, -62, 30, 56, 150, 22); ctx.fill(); rr(ctx, 6, 30, 56, 150, 22); ctx.fill(); }
      ctx.fillStyle = '#1d2340'; ctx.beginPath(); ctx.ellipse(-40, 188, 38, 16, 0, 0, 7); ctx.ellipse(40, 188, 38, 16, 0, 0, 7); ctx.fill();
    }
    // body
    const bw = 82 + belly * 40;
    shadow(ctx, 22, 10, 0.25); ctx.fillStyle = top; ctx.beginPath();
    ctx.moveTo(-70, -110); ctx.quadraticCurveTo(0, -125, 70, -110);
    ctx.quadraticCurveTo(bw + 12, -30 + belly * 10, bw, 60 + (woman ? 10 : 0));
    ctx.quadraticCurveTo(0, 82 + belly * 22, -bw, 60 + (woman ? 10 : 0));
    ctx.quadraticCurveTo(-bw - 12, -30 + belly * 10, -70, -110); ctx.fill(); noShadow(ctx);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.ellipse(-30, -40, 22 + belly * 6, 58, 0.15, 0, 7); ctx.fill();
    if (belly > 0.05) { ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 8, 46 + belly * 18, 0.25, Math.PI - 0.25); ctx.stroke(); }
    // arms (blend between poses)
    let pa = POSES[P.prev] || POSES.down, pb = POSES[P.cur] || POSES.down;
    if (ex === 'squat') { pa = pb = POSES.hold; }
    if (ex === 'push') { pa = pb = { r: [[140 - ph * 20, -105], [215 - ph * 30, -120]], l: [[95 - ph * 20, -95], [190 - ph * 30, -112]] }; }
    if (ex === 'march') { const a = ph * 50; pa = pb = { r: [[95, -40 - a], [100, 30 - a * 1.6]], l: [[-95, -40 + a], [-100, 30 + a * 1.6]] }; }
    const wave = P.cur === 'wave' ? Math.sin(t * 9) * 22 : 0;
    for (const side of ['l', 'r']) {
      const sh = [side === 'r' ? 66 : -66, -100];
      const el = [lerp(pa[side][0][0], pb[side][0][0], P.k), lerp(pa[side][0][1], pb[side][0][1], P.k)];
      const hd = [lerp(pa[side][1][0], pb[side][1][0], P.k) + (side === 'r' ? wave : 0), lerp(pa[side][1][1], pb[side][1][1], P.k)];
      ctx.strokeStyle = top; ctx.lineWidth = 34; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(sh[0], sh[1]); ctx.lineTo(el[0], el[1]); ctx.lineTo(hd[0], hd[1]); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = 34; ctx.beginPath(); ctx.moveTo(el[0], el[1]); ctx.lineTo(hd[0], hd[1]); ctx.stroke();
      ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(hd[0], hd[1], 19, 0, 7); ctx.fill();
    }
    // head
    const hy = -195;
    if (hijab) {
      shadow(ctx, 18, 8, 0.25); ctx.fillStyle = scarf; ctx.beginPath();
      ctx.moveTo(-96, -92); ctx.quadraticCurveTo(-110, hy - 20, -60, hy - 78); ctx.quadraticCurveTo(0, hy - 112, 60, hy - 78);
      ctx.quadraticCurveTo(110, hy - 20, 96, -92); ctx.quadraticCurveTo(0, -60, -96, -92); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.ellipse(-50, hy - 40, 16, 50, 0.3, 0, 7); ctx.fill();
      ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(0, hy + 8, 56, 64, 0, 0, 7); ctx.fill();
      ctx.fillStyle = scarf; ctx.beginPath(); ctx.ellipse(0, hy - 52, 62, 26, 0, Math.PI, 0); ctx.fill();
    } else {
      ctx.fillStyle = skin; ctx.fillRect(-16, -130, 32, 30);
      ctx.beginPath(); ctx.ellipse(0, hy, 62, 70, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-62, hy + 6, 12, 18, 0, 0, 7); ctx.ellipse(62, hy + 6, 12, 18, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b2233'; ctx.beginPath(); ctx.ellipse(0, hy - 42, 66, 36, 0, Math.PI, 0); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-20, hy - 52, 46, 22, -0.25, 0, 7); ctx.fill();
      if (woman) { ctx.beginPath(); ctx.ellipse(-60, hy + 10, 18, 60, 0.1, 0, 7); ctx.ellipse(60, hy + 10, 18, 60, -0.1, 0, 7); ctx.fill(); }
    }
    drawFace(ctx, E.cur, t + (it.x || 0) * 0.01, hy + 10);
  }
  function drawFace(ctx, expr, t, y) {
    const ink = '#2b2233';
    const blink = ((t % 3.4) < 0.12) ? 0.12 : 1;
    ctx.fillStyle = 'rgba(239,62,92,0.25)'; ctx.beginPath(); ctx.ellipse(-34, y + 16, 12, 8, 0, 0, 7); ctx.ellipse(34, y + 16, 12, 8, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'round'; ctx.lineWidth = 5;
    const eye = (x, open) => {
      if (expr === 'sleepy') { ctx.beginPath(); ctx.arc(x, y - 8, 10, 0.2, Math.PI - 0.2); ctx.stroke(); return; }
      const r = expr === 'shock' ? 10 : 7.5;
      ctx.beginPath(); ctx.ellipse(x, y - 8, r, r * 1.25 * open, 0, 0, 7); ctx.fill();
      if (open > 0.5) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 2.5, y - 12, 2.8, 0, 7); ctx.fill(); ctx.fillStyle = ink; }
    };
    eye(-21, blink); eye(21, blink);
    // brows
    ctx.lineWidth = 4.5; ctx.beginPath();
    if (expr === 'sad' || expr === 'worried') { ctx.moveTo(-32, y - 30); ctx.lineTo(-12, y - 36); ctx.moveTo(32, y - 30); ctx.lineTo(12, y - 36); }
    else if (expr === 'shock') { ctx.moveTo(-32, y - 38); ctx.quadraticCurveTo(-21, y - 46, -10, y - 38); ctx.moveTo(32, y - 38); ctx.quadraticCurveTo(21, y - 46, 10, y - 38); }
    else if (expr === 'angry') { ctx.moveTo(-32, y - 36); ctx.lineTo(-12, y - 29); ctx.moveTo(32, y - 36); ctx.lineTo(12, y - 29); }
    else { ctx.moveTo(-31, y - 31); ctx.quadraticCurveTo(-21, y - 36, -11, y - 31); ctx.moveTo(31, y - 31); ctx.quadraticCurveTo(21, y - 36, 11, y - 31); }
    ctx.stroke();
    // mouth
    ctx.lineWidth = 5; ctx.beginPath();
    if (expr === 'happy') { ctx.arc(0, y + 14, 16, 0.25, Math.PI - 0.25); ctx.stroke(); }
    else if (expr === 'yum') { ctx.arc(0, y + 12, 16, 0.2, Math.PI - 0.2); ctx.stroke(); ctx.fillStyle = '#ef7a8a'; ctx.beginPath(); ctx.ellipse(8, y + 30, 7, 9, 0.3, 0, 7); ctx.fill(); }
    else if (expr === 'sad' || expr === 'worried') { ctx.arc(0, y + 34, 14, Math.PI + 0.45, -0.45); ctx.stroke(); }
    else if (expr === 'shock') { ctx.fillStyle = '#7a2f3a'; ctx.ellipse(0, y + 26, 12, 16, 0, 0, 7); ctx.fill(); }
    else if (expr === 'sleepy') { ctx.fillStyle = '#7a2f3a'; ctx.ellipse(0, y + 26, 8, 10, 0, 0, 7); ctx.fill(); }
    else if (expr === 'angry') { ctx.moveTo(-12, y + 26); ctx.lineTo(12, y + 26); ctx.stroke(); }
    else { ctx.moveTo(-10, y + 24); ctx.lineTo(10, y + 24); ctx.stroke(); }
  }

  // ---------- items ----------
  function drawItem(ctx, it, t, sc) {
    const lt = t - it.t; if (lt < 0) return;
    let a = easeOut(lt / 0.3);
    if (it.dimT != null && t > it.dimT) a *= 1 - 0.65 * easeOut((t - it.dimT) / 0.3);
    if (it.hideT != null && t > it.hideT) a *= 1 - easeOut((t - it.hideT) / 0.3);
    if (a <= 0.001) return;
    const sIn = it.anim === 'fade' ? 1 : it.anim === 'slide' ? 1 : 0.55 + 0.45 * easeBack(lt / 0.45);
    const dx = it.anim === 'slide' ? (1 - easeOut(lt / 0.4)) * -80 : 0;
    const bob = it.float ? Math.sin((t + it.x * 0.01) * 2) * 8 : 0;
    let X = it.x, Y = it.y;
    if (it.toT != null && t > it.toT) { const k = easeOut((t - it.toT) / (it.to.dur || 0.6)); X = lerp(it.x, it.to.x ?? it.x, k); Y = lerp(it.y, it.to.y ?? it.y, k); }
    let sx = 0; if (it.shakeT != null && t > it.shakeT && t < it.shakeT + 0.6) sx = Math.sin((t - it.shakeT) * 60) * 10 * (1 - (t - it.shakeT) / 0.6);
    const pulse = it.pulse ? 1 + Math.sin(t * 4) * 0.03 : 1;
    if (it.burst && lt < 0.7) {
      ctx.save(); ctx.translate(X, Y); const k = lt / 0.7;
      for (let i = 0; i < 10; i++) { const ang = i / 10 * Math.PI * 2, r = 60 + k * (it.burstR || 170);
        ctx.globalAlpha = (1 - k) * 0.9; ctx.fillStyle = i % 2 ? COL.yellow : '#fff';
        ctx.beginPath(); ctx.arc(Math.cos(ang) * r, Math.sin(ang) * r, 7 * (1 - k) + 2, 0, 7); ctx.fill(); }
      ctx.restore();
    }
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(X + dx + sx, Y + bob);
    if (it.rot) ctx.rotate(it.rot);
    const s = (it.s || 1) * sIn * pulse; ctx.scale(s * (it.flipX ? -1 : 1), s);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const T = TYPES[it.type]; if (T) T(ctx, it, t, lt); else console.warn('unknown item', it.type);
    ctx.restore();
  }
  const TYPES = {
    person(ctx, it, t, lt) { drawPerson(ctx, it, t, lt); },
    bridge(ctx, it, t, lt) {
      // side view: woman lying on her back doing a glute bridge; hips rise and fall
      const up = (Math.sin(lt * (it.speed || 2.5)) + 1) / 2, top = col(it.top || '#ef7aa1'), bottom = col(it.bottom || '#2b3150'), scarf = col(it.scarf || '#7c5cd6');
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(ctx, -300, 60, 600, 24, 12); ctx.fill();
      const head = [-230, 20], sh = [-160, 40], hip = [20, 40 - 110 * up], knee = [130, -60], foot = [170, 50];
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = bottom; ctx.lineWidth = 56; ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(knee[0], knee[1]); ctx.lineTo(foot[0], foot[1]); ctx.stroke();
      ctx.fillStyle = '#1d2340'; ctx.beginPath(); ctx.ellipse(foot[0] + 20, foot[1] + 4, 38, 16, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = top; ctx.lineWidth = 92; ctx.beginPath(); ctx.moveTo(sh[0], sh[1]); ctx.lineTo(hip[0], hip[1]); ctx.stroke();
      ctx.lineWidth = 32; ctx.beginPath(); ctx.moveTo(sh[0] + 20, sh[1] + 10); ctx.lineTo(sh[0] + 140, 58); ctx.stroke();
      ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(sh[0] + 150, 58, 17, 0, 7); ctx.fill();
      ctx.fillStyle = scarf; ctx.beginPath(); ctx.arc(head[0], head[1], 62, 0, 7); ctx.fill();
      ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.ellipse(head[0] + 8, head[1] - 12, 40, 44, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b2233'; ctx.beginPath(); ctx.arc(head[0] + 22, head[1] - 20, 6, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2b2233'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(head[0] + 14, head[1] - 4, 12, 0.2, Math.PI - 0.6); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,210,63,0.9)'; ctx.lineWidth = 8; const ay = hip[1] - 70; ctx.beginPath(); ctx.moveTo(hip[0], ay + 30); ctx.lineTo(hip[0], ay - 30 * up); ctx.stroke();
    },
    wall(ctx, it) {
      const h = it.h || 520; ctx.fillStyle = '#c9b8a3'; rr(ctx, -30, -h / 2, 60, h, 10); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = -h / 2 + 30; y < h / 2; y += 60) ctx.fillRect(-30, y, 60, 6);
    },
    thought(ctx, it, t) {
      // thought / speech bubble with an icon or text inside; it.w, it.h, it.tail ('left'|'right')
      const w = it.w || 300, h = it.h || 220, dir = it.tail === 'right' ? 1 : -1;
      shadow(ctx, 18, 6, 0.25); ctx.fillStyle = '#fff'; rr(ctx, -w / 2, -h / 2, w, h, h / 2.4); ctx.fill();
      ctx.beginPath(); ctx.arc(dir * w * 0.32, h / 2 + 20, 18, 0, 7); ctx.arc(dir * w * 0.42, h / 2 + 52, 10, 0, 7); ctx.fill(); noShadow(ctx);
      if (it.icon && ICONS[it.icon]) { ctx.save(); ctx.scale(it.is || 0.7, it.is || 0.7); ICONS[it.icon](ctx, false, it); ctx.restore(); }
      if (it.text) { ctx.fillStyle = COL.ink; ctx.textBaseline = 'middle'; textFit(ctx, it.text, w - 40, it.size || 44); ctx.fillText(it.text, 0, it.icon ? h / 2 - 34 : 4); }
    },
    icon(ctx, it) { const f = ICONS[it.name]; if (f) f(ctx, it.flip, it); else console.warn('unknown icon', it.name); },
    glow(ctx, it, t) {
      const r = it.r || 260, c = it.color || 'rgba(255,210,63,0.35)';
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r * 0.7 + Math.sin(t * 2) * 6, 0, 7); ctx.stroke();
    },
    pill(ctx, it) {
      const size = it.size || 34; ctx.font = `900 ${size}px ${FONT}`;
      const w = ctx.measureText(it.text).width + size * 1.1, h = size * 1.6;
      const bgc = it.bg ? col(it.bg) : '#ffffff';
      shadow(ctx, 14, 5, 0.25); ctx.fillStyle = bgc; rr(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = it.color ? col(it.color) : (it.bg && it.bg !== 'white' && it.bg !== 'yellow' ? '#fff' : COL.ink);
      ctx.textBaseline = 'middle'; ctx.fillText(it.text, 0, 2);
    },
    text(ctx, it, t, lt) {
      const size = it.size || 80; let txt = it.text;
      if (it.count) { const p = easeOut(lt / (it.count.dur || 1.5)); { const v = Math.round(it.count.from + (it.count.to - it.count.from) * p); txt = (it.count.prefix || '') + (it.count.sep ? v.toLocaleString('en-US') : v) + (it.count.suffix || ''); } }
      ctx.font = `900 ${size}px ${FONT}`; shadow(ctx, 18, 6, 0.35);
      ctx.fillStyle = col(it.color || 'white'); ctx.fillText(txt, 0, size * 0.35); noShadow(ctx);
    },
    card(ctx, it, t) {
      const w = it.w || 640, h = it.h || 96;
      const marked = it.markT != null && t >= it.markT; const mp = marked ? easeOut((t - it.markT) / 0.3) : 0;
      const kind = marked ? it.mark : it.icon || 'q';
      shadow(ctx, 18, 6, 0.28);
      ctx.fillStyle = kind === 'x' && marked ? '#ffe3e8' : kind === 'check' ? '#ffffff' : '#ffffff';
      rr(ctx, -w / 2, -h / 2, w, h, 18); ctx.fill(); noShadow(ctx);
      const bx = -w / 2 + h / 2 + 4; ctx.save(); ctx.translate(bx, 0); ctx.scale(0.62, 0.62);
      if (kind === 'x') ICONS.cross(ctx); else if (kind === 'check') ICONS.check(ctx);
      else badge(ctx, COL.yellow, (c) => { c.fillStyle = COL.ink; c.font = `900 52px ${FONT}`; c.textAlign = 'center'; c.fillText('?', 0, 19); });
      ctx.restore();
      ctx.textAlign = 'left'; const tx = bx + h / 2 + 6;
      const size = textFit(ctx, it.text, w - (tx + w / 2) - 24, it.size || 42);
      ctx.fillStyle = kind === 'x' && marked ? '#a83a4f' : COL.ink; ctx.textBaseline = 'middle'; ctx.fillText(it.text, tx, 2);
      if (marked && it.mark === 'x') {
        const tw = ctx.measureText(it.text).width;
        ctx.strokeStyle = '#a83a4f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx - 4, 2); ctx.lineTo(tx - 4 + (tw + 8) * mp, 2); ctx.stroke();
      }
    },
    flow(ctx, it, t, lt) {
      // dots travelling from (x1,y1) to (x2,y2) relative to the item's position, looping
      const n = it.n || 6, dur = it.dur || 1.6, c = col(it.color || 'yellow');
      for (let i = 0; i < n; i++) {
        const p = ((lt / dur) + i / n) % 1; if (lt < (i / n) * dur * 0.2) continue;
        const x = it.x1 + (it.x2 - it.x1) * p + Math.sin(p * 6 + i) * (it.wave || 0);
        const y = it.y1 + (it.y2 - it.y1) * p;
        ctx.globalAlpha = Math.sin(p * Math.PI);
        if (it.icon) { ctx.save(); ctx.translate(x, y); ctx.scale(it.is || 0.25, it.is || 0.25); ICONS[it.icon](ctx); ctx.restore(); }
        else { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, it.r || 12, 0, 7); ctx.fill(); }
      }
    },
    arrow(ctx, it, t, lt) {
      const p = easeOut(lt / 0.4), len = (it.len || 120) * p;
      ctx.rotate(it.angle || 0);
      ctx.strokeStyle = col(it.color || 'yellow'); ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 12; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len - 20, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(len, 0); ctx.lineTo(len - 30, -22); ctx.lineTo(len - 30, 22); ctx.closePath(); ctx.fill();
    },
    stack(ctx, it, t, lt) {
      // papers piling up one by one, count shown by a companion text item
      const n = it.n || 8, dur = it.dur || 2;
      for (let i = 0; i < n; i++) {
        const ti = (i / n) * dur; if (lt < ti) break;
        const p = easeBack((lt - ti) / 0.35);
        ctx.save(); ctx.translate(((i * 37) % 5 - 2) * 30, -i * 14 - (1 - p) * 60); ctx.rotate(((i * 53) % 7 - 3) * 0.05);
        ctx.globalAlpha *= clamp(p); ctx.scale(0.9, 0.9); ICONS.paper(ctx); ctx.restore();
      }
    },
    block(ctx, it) {
      // a soft cube: it.w size, it.color, it.text label, it.sub small line
      const w = it.w || 200, d = w * 0.22, c = col(it.color || 'yellow');
      shadow(ctx, 26, 12, 0.35); ctx.fillStyle = c; rr(ctx, -w / 2, -w / 2, w, w, 26); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; rr(ctx, -w / 2 + 14, -w / 2 + 14, w - 28, d, 14); ctx.fill();
      ctx.fillStyle = it.ink ? col(it.ink) : COL.ink; ctx.textBaseline = 'middle';
      textFit(ctx, it.text || '', w - 30, it.size || 48); ctx.fillText(it.text || '', 0, it.sub ? -10 : 6);
      if (it.sub) { ctx.font = `800 ${Math.round((it.size || 48) * 0.55)}px ${FONT}`; ctx.fillText(it.sub, 0, 38); }
    },
    bar(ctx, it, t, lt) {
      // horizontal bar that fills from 0 to it.fill (0..1), optionally range it.fill2; label on the left, value text on the right
      const w = it.w || 560, h = it.h || 56, p = easeOut(lt / (it.dur || 1.0));
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fill();
      const c = col(it.color || 'yellow');
      if (it.fill2 != null) {
        const a = -w / 2 + w * it.fill, b = -w / 2 + w * (it.fill + (it.fill2 - it.fill) * p);
        ctx.fillStyle = c; rr(ctx, -w / 2, -h / 2, Math.max(h, w * it.fill), h, h / 2); ctx.fill();
        ctx.globalAlpha *= 0.8; rr(ctx, a - h / 2, -h / 2, Math.max(h, b - a + h / 2), h, h / 2); ctx.fill(); ctx.globalAlpha /= 0.8;
      } else { ctx.fillStyle = c; rr(ctx, -w / 2, -h / 2, Math.max(h, w * it.fill * p), h, h / 2); ctx.fill(); }
      ctx.textBaseline = 'middle';
      if (it.label) { ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = `900 ${it.size || 38}px ${FONT}`; ctx.fillText(it.label, -w / 2, -h / 2 - 34); }
      if (it.value) { ctx.textAlign = 'right'; ctx.fillStyle = c; ctx.font = `900 ${it.size || 38}px ${FONT}`; ctx.fillText(it.value, w / 2, -h / 2 - 34); }
    },
    line(ctx, it, t, lt) {
      // a line chart drawn left to right: pts [[x, y], ...] relative to the item, axis box w x h
      const w = it.w || 800, h = it.h || 400, pts = it.pts || [], p = easeOut(lt / (it.dur || 2));
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(-w / 2, h / 2); ctx.lineTo(w / 2, h / 2); ctx.stroke();
      if (it.xlabel) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = `800 28px ${FONT}`; ctx.textAlign = 'right'; ctx.fillText(it.xlabel, w / 2, h / 2 + 40); }
      if (it.ylabel) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = `800 28px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText(it.ylabel, -w / 2 + 12, -h / 2 + 4); }
      const n = pts.length - 1; if (n < 1) return; const upto = p * n;
      ctx.strokeStyle = col(it.color || 'yellow'); ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; shadow(ctx, 12, 4, 0.3);
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); let last = pts[0];
      for (let i = 1; i <= n; i++) { if (i - 1 >= upto) break; const k = Math.min(1, upto - (i - 1)); const x = lerp(pts[i - 1][0], pts[i][0], k), y = lerp(pts[i - 1][1], pts[i][1], k); ctx.lineTo(x, y); last = [x, y]; }
      ctx.stroke(); noShadow(ctx);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(last[0], last[1], 14, 0, 7); ctx.fill();
    },
    wedge(ctx, it, t, lt) {
      // pie slice from angle a0 to a1 (in turns, 0 = top, clockwise), grows in; it.r, it.color, it.text
      const r = it.r || 260, p = easeOut(lt / 0.5), a0 = (it.a0 || 0) * Math.PI * 2 - Math.PI / 2, a1 = a0 + ((it.a1 || 0.25) - (it.a0 || 0)) * Math.PI * 2 * p;
      shadow(ctx, 14, 5, 0.25); ctx.fillStyle = col(it.color || 'green'); ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, a0, a1); ctx.closePath(); ctx.fill(); noShadow(ctx);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.stroke();
      if (it.text && p > 0.6) { const m = (a0 + a1) / 2; ctx.fillStyle = it.ink ? col(it.ink) : '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; textFit(ctx, it.text, r * 0.7, it.size || 44); ctx.fillText(it.text, Math.cos(m) * r * 0.52, Math.sin(m) * r * 0.52); }
    },
    cubes(ctx, it, t, lt) {
      // sugar cubes popping in one by one: it.n, it.cols, it.size, it.dur; cubes past it.limit turn red at markCue
      const n = it.n || 6, cols = it.cols || 6, sz = it.size || 48, gap = sz * 0.28, dur = it.dur || 1.5;
      const rows = Math.ceil(n / cols), W2 = cols * sz + (cols - 1) * gap, H2 = rows * sz + (rows - 1) * gap;
      const red = it.limit != null && it.markT != null && t >= it.markT ? easeOut((t - it.markT) / 0.4) : 0;
      for (let i = 0; i < n; i++) {
        const ti = (i / n) * dur, k = (lt - ti) / 0.25; if (k <= 0) continue;
        const sc = 0.4 + 0.6 * easeBack(Math.min(1, k));
        const x = -W2 / 2 + (i % cols) * (sz + gap) + sz / 2, y = -H2 / 2 + Math.floor(i / cols) * (sz + gap) + sz / 2;
        ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
        const over = it.limit != null && i >= it.limit;
        shadow(ctx, 8, 3, 0.25); ctx.fillStyle = over && red ? `rgba(239,62,92,${0.25 + 0.75 * red})` : '#ffffff'; rr(ctx, -sz / 2, -sz / 2, sz, sz, sz * 0.18); ctx.fill(); noShadow(ctx);
        if (!(over && red > 0.5)) { ctx.fillStyle = 'rgba(29,35,64,0.12)'; rr(ctx, -sz / 2, sz * 0.12, sz, sz * 0.38, sz * 0.15); ctx.fill(); }
        ctx.restore();
      }
    },
    num(ctx, it) {
      shadow(ctx, 16, 6, 0.3); ctx.fillStyle = col(it.bg || 'yellow'); ctx.beginPath(); ctx.arc(0, 0, it.r || 56, 0, 7); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = COL.ink; ctx.font = `900 ${(it.r || 56) * 1.15}px ${FONT}`; ctx.textBaseline = 'middle'; ctx.fillText(it.text, 0, 4);
    },
    sunburst(ctx, it, t) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2 + t * 0.15, r1 = 230, r2 = 330 + (i % 2) * 40;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); ctx.stroke();
      }
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 260); g.addColorStop(0, 'rgba(255,210,63,0.35)'); g.addColorStop(1, 'rgba(255,210,63,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 260, 0, 7); ctx.fill();
    },
    gpanel(ctx, it, t, lt) {
      // outlined dark card: it.w, it.h, it.label (mono, top-left), it.title / it.sub (header with gold icon it.icon)
      const w = it.w || 640, h = it.h || 420, p = easeOut(lt / 0.5);
      ctx.fillStyle = 'rgba(14,12,9,0.82)'; rr(ctx, -w / 2, -h / 2, w, h, 18); ctx.fill();
      ctx.strokeStyle = `rgba(233,180,76,${0.25 + 0.3 * p})`; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.textAlign = 'left'; let y = -h / 2 + 30;
      if (it.icon) { ctx.save(); ctx.translate(-w / 2 + 70, -h / 2 + 70); ctx.scale(it.is || 0.32, it.is || 0.32); ctx.filter = 'grayscale(1) sepia(1) saturate(3.2) brightness(1.15)'; ICONS[it.icon] && ICONS[it.icon](ctx, false, it); ctx.restore(); }
      if (it.title) { ctx.fillStyle = '#fff'; ctx.font = `900 ${it.tsize || 44}px ${FONT}`; ctx.fillText(it.title, -w / 2 + (it.icon ? 130 : 36), -h / 2 + 72); y = -h / 2 + 110; }
      if (it.sub) { ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.font = `800 26px ${FONT}`; ctx.fillText(it.sub, -w / 2 + (it.icon ? 130 : 36), -h / 2 + 108); y = -h / 2 + 140; }
      if (it.label) { ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.font = `800 22px ui-monospace, monospace`; ctx.fillText(it.label.toUpperCase(), -w / 2 + 36, y + 20); }
      if (it.big) { ctx.textAlign = 'center'; ctx.fillStyle = GOLD2; ctx.shadowColor = 'rgba(233,180,76,0.6)'; ctx.shadowBlur = 30; ctx.font = `900 ${it.bigSize || 150}px ${FONT}`; ctx.fillText(it.big, 0, (it.bigY || 40) + (it.bigSize || 150) * 0.35); noShadow(ctx); }
      if (it.foot) { ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = `900 ${it.fsize || 38}px ${FONT}`; ctx.fillText(it.foot, 0, h / 2 - 40); }
    },
    gcurve(ctx, it, t, lt) {
      // glowing gold line chart with faint axes: it.pts in local px, it.w, it.h, it.dur
      const w = it.w || 520, h = it.h || 260;
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(-w / 2, h / 2); ctx.lineTo(w / 2, h / 2); ctx.stroke();
      const pts = it.pts || [], n = pts.length - 1, upto = clamp(lt / (it.dur || 1.5)) * n; if (n < 1) return;
      ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(233,180,76,0.9)'; ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i <= n; i++) { if (i - 1 >= upto) break; const k = Math.min(1, upto - (i - 1)); ctx.lineTo(lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)); }
      ctx.stroke(); noShadow(ctx);
    },
    gtag(ctx, it, t) {
      // gold block label (dark text) or outlined (it.outline)
      const sz = it.size || 34; ctx.font = `900 ${sz}px ${FONT}`; const txt = (it.text || '').toUpperCase();
      const w = ctx.measureText(txt).width + sz * 1.1, h = sz * 1.7;
      if (it.outline) { ctx.fillStyle = 'rgba(12,10,8,0.8)'; rr(ctx, -w / 2, -h / 2, w, h, 8); ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = it.ink || '#fff'; }
      else { ctx.shadowColor = 'rgba(233,180,76,0.5)'; ctx.shadowBlur = 20; ctx.fillStyle = it.bg || GOLD; rr(ctx, -w / 2, -h / 2, w, h, 8); ctx.fill(); noShadow(ctx); ctx.fillStyle = '#16120c'; }
      ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, 2);
    },
    gtext(ctx, it) {
      ctx.font = `900 ${it.size || 120}px ${FONT}`; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(233,180,76,0.7)'; ctx.shadowBlur = it.glow ?? 30; ctx.fillStyle = it.color || GOLD2; ctx.fillText(it.text, 0, 0); noShadow(ctx);
    },
    gicon(ctx, it) {
      // existing icon, tinted gold with glow
      ctx.shadowColor = 'rgba(233,180,76,0.55)'; ctx.shadowBlur = 40;
      ctx.filter = it.natural ? 'none' : 'grayscale(1) sepia(1) saturate(3.2) brightness(1.15)';
      const f = ICONS[it.name]; if (f) f(ctx, false, it); ctx.filter = 'none'; noShadow(ctx);
    },
    gcount(ctx, it, t, lt) {
      // number counting up: it.from, it.to, it.dur, it.prefix, it.suffix, it.decimals, it.size, it.label (small under)
      const k = easeOut(clamp(lt / (it.dur || 1.2))), v = lerp(it.from || 0, it.to, k);
      const txt = (it.prefix || '') + v.toFixed(it.decimals || 0) + (it.suffix || '');
      const sz = it.size || 170; ctx.font = `900 ${sz}px ${FONT}`; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(233,180,76,0.85)'; ctx.shadowBlur = 40; ctx.fillStyle = it.color || GOLD2; ctx.fillText(txt, 0, 0); noShadow(ctx);
      if (it.label) { ctx.font = `800 ${it.lsize || 34}px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText(it.label.toUpperCase(), 0, sz * 0.62 + 10); }
    },
    gbars(ctx, it, t, lt) {
      // horizontal comparison bars: it.bars [{label, value, text, hi}], it.max, it.w, it.bh, it.gap, it.dur
      const bars = it.bars || [], w = it.w || 820, bh = it.bh || 70, gap = it.gap || 70, max = it.max || Math.max(...bars.map((b) => b.value));
      const tot = bars.length * (bh + gap) - gap; ctx.textBaseline = 'alphabetic';
      bars.forEach((b, i) => {
        const y = -tot / 2 + i * (bh + gap), k = easeOut(clamp((lt - i * 0.35) / (it.dur || 0.9)));
        ctx.textAlign = 'left'; ctx.font = `800 32px ${FONT}`; ctx.fillStyle = b.hi ? GOLD2 : 'rgba(255,255,255,0.75)'; ctx.fillText(b.label.toUpperCase(), -w / 2, y - 14);
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; rr(ctx, -w / 2, y, w, bh, bh / 2); ctx.fill();
        const bw = Math.max(bh, w * (b.value / max) * k);
        if (b.hi) { const g = ctx.createLinearGradient(-w / 2, 0, -w / 2 + bw, 0); g.addColorStop(0, '#b9822c'); g.addColorStop(1, GOLD2); ctx.fillStyle = g; ctx.shadowColor = 'rgba(233,180,76,0.7)'; ctx.shadowBlur = 24; }
        else ctx.fillStyle = 'rgba(255,255,255,0.35)';
        rr(ctx, -w / 2, y, bw, bh, bh / 2); ctx.fill(); noShadow(ctx);
        if (k > 0.5) { ctx.globalAlpha *= (k - 0.5) * 2; ctx.font = `900 ${bh * 0.5}px ${FONT}`; const inside = bw > 200; ctx.textAlign = inside ? 'right' : 'left'; ctx.fillStyle = b.hi && inside ? '#16120c' : '#fff'; ctx.fillText(b.text || String(b.value), inside ? -w / 2 + bw - 24 : -w / 2 + bw + 20, y + bh * 0.68); ctx.globalAlpha /= (k - 0.5) * 2 || 1; }
      });
    },
    gring(ctx, it, t, lt) {
      // progress ring: it.pct (0-1), it.r, it.text (centre), it.sub, it.dur
      const r = it.r || 190, k = easeOut(clamp(lt / (it.dur || 1.2))), a0 = -Math.PI / 2;
      ctx.lineCap = 'round'; ctx.lineWidth = it.lw || 30; ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
      ctx.strokeStyle = GOLD; ctx.shadowColor = 'rgba(233,180,76,0.9)'; ctx.shadowBlur = 26; ctx.beginPath(); ctx.arc(0, 0, r, a0, a0 + Math.PI * 2 * (it.pct || 0.5) * k); ctx.stroke(); noShadow(ctx);
      ctx.textBaseline = 'middle'; if (it.text) { ctx.fillStyle = GOLD2; textFit(ctx, it.text, r * 1.5, it.size || 110); ctx.fillText(it.text, 0, it.sub ? -16 : 0); }
      if (it.sub) { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = `800 30px ${FONT}`; ctx.fillText(it.sub.toUpperCase(), 0, 58); }
    },
    gdots(ctx, it, t, lt) {
      // a row/grid of little hijab figures, it.hi of them light up gold: it.n, it.cols, it.hi, it.gapX, it.gapY
      const n = it.n || 10, cols = it.cols || 5, gx = it.gapX || 150, gy = it.gapY || 190, rows = Math.ceil(n / cols), hiT = it.markT ?? (it.t + 1.0);
      for (let i = 0; i < n; i++) {
        const k = easeBack(clamp((lt - i * 0.07) / 0.35)); if (k <= 0) continue;
        const x = (i % cols - (cols - 1) / 2) * gx, y = (Math.floor(i / cols) - (rows - 1) / 2) * gy, hi = i < (it.hi || 1) && t >= hiT;
        ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
        if (hi) { ctx.shadowColor = 'rgba(233,180,76,0.95)'; ctx.shadowBlur = 34; }
        ctx.fillStyle = hi ? GOLD2 : 'rgba(255,255,255,0.28)';
        ctx.beginPath(); ctx.arc(0, -40, 30, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-34, -30); ctx.quadraticCurveTo(0, -95, 34, -30); ctx.lineTo(48, 70); ctx.quadraticCurveTo(0, 82, -48, 70); ctx.closePath(); ctx.fill();
        noShadow(ctx); ctx.fillStyle = hi ? '#3a2a10' : 'rgba(7,6,5,0.55)'; ctx.beginPath(); ctx.ellipse(0, -38, 17, 20, 0, 0, 7); ctx.fill();
        ctx.restore();
      }
    },
    gphoto(ctx, it, t, lt) {
      // framed inset photo (cover-cropped) with gold border + optional chip label: it.src, it.w, it.h, it.label, it.zoom
      const im = IMGS[it.src], w = it.w || 420, h = it.h || 560;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 40; ctx.fillStyle = '#0c0a08'; rr(ctx, -w / 2, -h / 2, w, h, 22); ctx.fill(); noShadow(ctx);
      rr(ctx, -w / 2, -h / 2, w, h, 22); ctx.clip();
      if (im) { const z = 1.04 + (it.zoom ?? 0.06) * clamp(lt / 6), sc0 = Math.max(w / im.width, h / im.height) * z, iw = im.width * sc0, ih = im.height * sc0; ctx.drawImage(im, -iw / 2 + (it.ox || 0), -ih / 2 + (it.oy || 0), iw, ih); }
      if (it.dim) { ctx.fillStyle = `rgba(7,6,5,${it.dim})`; ctx.fillRect(-w / 2, -h / 2, w, h); }
      const g = ctx.createLinearGradient(0, h * 0.1, 0, h / 2); g.addColorStop(0, 'rgba(7,6,5,0)'); g.addColorStop(1, 'rgba(7,6,5,0.85)'); ctx.fillStyle = g; ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();
      ctx.strokeStyle = it.grey ? 'rgba(255,255,255,0.35)' : GOLD; ctx.lineWidth = 3; rr(ctx, -w / 2, -h / 2, w, h, 22); ctx.stroke();
      if (it.label) { ctx.font = `900 ${it.lsize || 36}px ${FONT}`; ctx.textBaseline = 'middle'; ctx.fillStyle = it.grey ? '#fff' : GOLD2; ctx.fillText(it.label.toUpperCase(), 0, h / 2 - 44); }
      if (it.badge) { ctx.font = `900 30px ${FONT}`; const bw = ctx.measureText(it.badge.toUpperCase()).width + 36; ctx.fillStyle = it.grey ? 'rgba(239,62,92,0.95)' : GOLD; rr(ctx, -bw / 2, -h / 2 - 24, bw, 50, 10); ctx.fill(); ctx.fillStyle = it.grey ? '#fff' : '#16120c'; ctx.textBaseline = 'middle'; ctx.fillText(it.badge.toUpperCase(), 0, -h / 2 + 1); }
    },
    gline(ctx, it, t, lt) {
      // animated gold divider / arrow: it.w, it.arrow
      const w = it.w || 300, k = easeOut(clamp(lt / 0.6));
      ctx.strokeStyle = GOLD; ctx.lineWidth = it.lw || 6; ctx.lineCap = 'round'; ctx.shadowColor = 'rgba(233,180,76,0.8)'; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(-w / 2 + w * k, 0); ctx.stroke();
      if (it.arrow && k > 0.9) { ctx.beginPath(); ctx.moveTo(w / 2 - 26, -20); ctx.lineTo(w / 2, 0); ctx.lineTo(w / 2 - 26, 20); ctx.stroke(); }
      noShadow(ctx);
    },
    handle(ctx, it) {
      shadow(ctx, 24, 8, 0.35); ctx.fillStyle = '#fff'; rr(ctx, -330, -80, 660, 160, 40); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = COL.ink; ctx.font = `900 56px ${FONT}`; ctx.textBaseline = 'middle'; ctx.fillText(S.scene.handle, 0, -8);
      ctx.fillStyle = '#8a93b3'; ctx.font = `800 28px ${FONT}`; ctx.fillText(it.text || 'fakta fitness tanpa mitos', 0, 44);
    },
  };

  function drawTitle(ctx, sc, t) {
    if (gold()) return drawTitleGold(ctx, sc, t);
    const cur = [...sc.titles].reverse().find((x) => t >= x.t); if (!cur) return;
    const lt = t - cur.t, p = easeOut(lt / 0.3);
    ctx.save(); ctx.globalAlpha *= p; ctx.textAlign = 'center';
    const y = (sc.titleY || 190) + (1 - p) * -20, size = cur.size || 66;
    if (cur.style === 'red' || cur.style === 'green') {
      const sz = textFit(ctx, cur.text, 900, size); const w = ctx.measureText(cur.text).width + 60, h = sz * 1.5;
      shadow(ctx, 14, 5, 0.3); ctx.fillStyle = cur.style === 'red' ? COL.red : COL.green; rr(ctx, W / 2 - w / 2, y - h / 2 - sz * 0.33, w, h, h / 2); ctx.fill(); noShadow(ctx);
      ctx.fillStyle = '#fff'; ctx.fillText(cur.text, W / 2, y);
    } else {
      textFit(ctx, cur.text, 960, size); shadow(ctx, 16, 5, 0.35);
      ctx.fillStyle = cur.style === 'yellow' ? COL.yellow : '#fff'; ctx.fillText(cur.text, W / 2, y); noShadow(ctx);
    }
    ctx.restore();
  }

  function drawScene(ctx, sc, t) {
    drawBg(ctx, sc, t);
    const z = sc.zoom ?? S.scene.zoom ?? 0; const cam = z ? 1 + z * clamp((t - sc.start) / Math.max(1, Math.min(sc.end, S.duration) - sc.start)) : 1;
    ctx.save(); ctx.translate(W / 2, H * 0.4); ctx.scale(cam, cam); ctx.translate(-W / 2, -H * 0.4);
    for (const it of sc.items) drawItem(ctx, it, t, sc);
    ctx.restore();
    drawTitle(ctx, sc, t);
  }

  function render(ctx, t) {
    const k = S.scenes.findIndex((sc) => t >= sc.start && t < sc.end);
    const sc = S.scenes[Math.max(0, k)];
    drawScene(ctx, sc, t);
    // short cross-fade into each new scene
    const prev = S.scenes[k - 1], fade = 0.25;
    if (prev && t - sc.start < fade) { ctx.save(); ctx.globalAlpha = 1 - (t - sc.start) / fade; drawScene(ctx, prev, t); ctx.restore(); }
    if (gold()) {
      drawCaptionsGold(ctx, t);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(0, H - 8, W, 8); ctx.fillStyle = GOLD; ctx.fillRect(0, H - 8, W * clamp(t / S.duration), 8);
      ctx.save(); ctx.font = `italic 400 40px Georgia, 'Times New Roman', serif`; ctx.fillStyle = 'rgba(233,180,76,0.75)'; ctx.textAlign = 'left'; ctx.fillText(S.scene.sig || 'Shaan Fit Trainer', 60, H - 60); ctx.restore();
    } else drawCaptions(ctx, t);
    if (S.scene.progress && !gold()) { ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(0, 0, W, 10); ctx.fillStyle = COL.yellow; ctx.fillRect(0, 0, W * clamp(t / S.duration), 10); }
    // anti-crop watermark: lower-middle, drifting slowly
    if (S.scene.handle) {
      const x = W / 2 + Math.sin(t * 0.35) * 150, y = H * 0.66 + Math.sin(t * 0.23 + 1) * 40;
      ctx.save(); ctx.textAlign = 'center'; ctx.font = `900 42px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillText(S.scene.handle, x, y); ctx.restore();
    }
  }

  window.Motion = { W, H, setup, render, preload, get duration() { return S ? S.duration : 0; } };
})();
