(async () => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const homepage = $("[data-neuron]");
  const root = homepage || document.documentElement;
  const embed = !!homepage || root.hasAttribute("data-embed") || location.hash.includes("embed");
  if (embed && !homepage) root.setAttribute("data-embed", "");
  let light = document.documentElement.dataset.theme === "light" || (!homepage && location.hash.includes("light")),
    paused = false,
    visible = true,
    startup = true,
    disposed = false;
  const stage = $("#stage"),
    hit = $("#scene"),
    tissue = $("#tissue"),
    surface = $("#fallback"),
    markers = $("#markers"),
    evoked = $("#evoked");
  let ctx = null;
  const pen = markers?.getContext("2d"),
    pulsePen = evoked.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let driftTimer = 0,
    driftClock = 0,
    lastDrift = 0,
    holdDriftUntil = 0,
    driftX = 0,
    driftY = 0;
  function applyTheme(useLight) {
    if (light === useLight) return;
    light = useLight;
    if (!homepage) root.dataset.theme = light ? "light" : "dark";
    if (!startup) requestDraw();
  }
  if (homepage) {
    const html = document.documentElement;
    new MutationObserver(() => applyTheme(html.dataset.theme === "light"))
      .observe(html, { attributes: true, attributeFilter: ["data-theme"] });
  } else if (!embed) {
    window.addEventListener("cohort:themechange", (event) => applyTheme(event.detail.light));
  }
  if (!homepage) window.addEventListener("message", (e) => {
    if (e.source !== window.parent || !e.data || typeof e.data !== "object") return;
    if (e.data.type === "cohort:theme") {
      applyTheme(!!e.data.light);
    }
    if (e.data.type === "cohort:pause" && paused !== !!e.data.paused) {
      paused = !!e.data.paused;
      if (!startup) {
        stopPulse();
        scheduleDrift();
      }
    }
    if (e.data.type === "cohort:reset" && !startup) reset();
  });
  async function loadCohort() {
    const inline = document.getElementById("data");
    let compressed;
    if (inline) {
      const bytes = Uint8Array.from(atob(inline.textContent.trim()), (c) => c.charCodeAt(0));
      compressed = new Blob([bytes]).stream();
    } else {
      const url = homepage ? $("#cohort-data").href : $('meta[name="cohort-data"]').content;
      const response = await fetch(url);
      if (!response.ok) throw new Error("Could not load cohort geometry (" + response.status + ")");
      compressed = response.body;
    }
    return new Response(compressed.pipeThrough(new DecompressionStream("gzip"))).json();
  }
  async function prepareRenderer() {
    if (location.hash.includes("software")) return null;
    if (homepage) {
      // Context creation can block compositing on a cold driver. Give the
      // browser a paint opportunity first, while the data is already in flight.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
    try {
      return window.fieldTissue.prepareNeuronGL(tissue, !!homepage);
    } catch (error) {
      console.warn("WebGL setup failed", error);
      return null;
    }
  }

  // Remember a tap on the opening frame until its exact branch can be picked.
  let pendingTap = null;
  if (homepage) {
    let start;
    hit.onpointerdown = (e) => {
      if (e.isPrimary && e.button === 0) start = { x: e.clientX, y: e.clientY };
    };
    hit.onpointercancel = () => { start = null; };
    hit.onpointerup = (e) => {
      if (!start || !e.isPrimary) return;
      const distance = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      start = null;
      if (distance < 5) pendingTap = { x: e.offsetX, y: e.offsetY };
    };
  }
  const [dataset, prepared] = await Promise.all([loadCohort(), prepareRenderer()]);
  const { scene, info, meta, edges, tuning, sites, surfaces = {}, materials = {}, camera } = dataset;
  function signalsFor(cell) {
    const soma = cell.soma,
      keys = (p) => p.x + "," + p.y + "," + p.z,
      origin = keys(soma),
      joins = new Map();
    function add(k, branch, reverse) {
      if (!joins.has(k)) joins.set(k, []);
      joins.get(k).push([branch, reverse]);
    }
    for (const br of cell.branches) {
      if (br.axon) continue;
      const p = br.points;
      let length = 0;
      for (let j = 1; j < p.length; j++)
        length += Math.hypot(p[j].x - p[j - 1].x, p[j].y - p[j - 1].y, p[j].z - p[j - 1].z);
      if (!length) continue;
      const run = { p, length };
      add(keys(p[0]), run, false);
      add(keys(p[p.length - 1]), run, true);
    }
    const visited = new Map([[origin, { travel: 0 }]]),
      queue = [origin];
    let longest = origin;
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i];
      for (const [br, rev] of joins.get(id) || []) {
        const to = keys(rev ? br.p[0] : br.p[br.p.length - 1]);
        if (visited.has(to)) continue;
        const travel = visited.get(id).travel + br.length;
        visited.set(to, { from: id, travel, br, rev });
        if (travel > visited.get(longest).travel) longest = to;
        queue.push(to);
      }
    }
    const pieces = [];
    let cursor = longest;
    while (cursor !== origin) {
      const rec = visited.get(cursor);
      pieces.push(rec.rev ? [...rec.br.p].reverse() : rec.br.p);
      cursor = rec.from;
    }
    let source = [soma];
    for (const pts of pieces.reverse()) source.push(...pts.slice(1));
    if (source.length < 2) return [];
    const route = [soma];
    let sum = 0,
      next = 4;
    for (let k = 1; k < source.length && sum < 138; k++) {
      const a = source[k - 1],
        b = source[k],
        dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z,
        len = Math.hypot(dx, dy, dz);
      while (next <= sum + len && next <= 138) {
        const f = (next - sum) / len;
        route.push({ x: a.x + dx * f, y: a.y + dy * f, z: a.z + dz * f });
        next += 4;
      }
      sum += len;
    }
    return [route];
  }
  const meshVersion2 = surfaces.format === "soma-mesh-v2";
  const meshTransport = surfaces.format === "soma-tri-walk-v1";
  const meshRecords = meshVersion2 || meshTransport ? surfaces.meshes : surfaces;
  function decodeSurface(record) {
    if (!record) return undefined;
    if (meshTransport) {
      const [quantized, indices] = window.decodeSomaTransport(record);
      const positions = new Float32Array(quantized.length);
      for (let i = 0; i < positions.length; i++) positions[i] = quantized[i] * surfaces.units;
      return { positions, indices };
    }
    if (!Array.isArray(record)) return { positions: record.positions, indices: record.indices };
    const vertices = atob(record[0]),
      faces = atob(record[1]);
    if (!meshVersion2)
      return {
        positions: Float32Array.from(vertices, (c) => (((c.charCodeAt(0) + 128) % 256) - 128) * 0.25),
        indices: Uint8Array.from(faces, (c) => c.charCodeAt(0)),
      };
    const positions = new Float32Array(vertices.length / 2),
      indices = new Uint16Array(faces.length / 2);
    for (let i = 0; i < positions.length; i++) {
      const lo = vertices.charCodeAt(2 * i),
        hi = vertices.charCodeAt(2 * i + 1);
      positions[i] = (((lo | (hi << 8)) << 16) >> 16) * surfaces.units;
    }
    for (let i = 0; i < indices.length; i++)
      indices[i] = faces.charCodeAt(2 * i) | (faces.charCodeAt(2 * i + 1) << 8);
    return { positions, indices };
  }
  function unpack(rec) {
    const bytes = atob(rec.paths),
      rads = atob(rec.radii),
      ax = atob(rec.axons);
    let u = 0,
      iRad = 0;
    function unsigned() {
      let v = 0,
        shift = 0,
        n;
      do {
        n = bytes.charCodeAt(u++);
        v += (n & 127) * 2 ** shift;
        shift += 7;
      } while (n & 128);
      return v;
    }
    function delta() {
      let n = unsigned();
      return n & 1 ? -(n + 1) / 2 : n / 2;
    }
    const branches = [];
    const soma = rec.soma;
    for (let i = 0, n = unsigned(); i < n; i++) {
      const width = unsigned() / 100,
        npt = unsigned(),
        points = [],
        radii = [];
      let x = soma.x,
        y = soma.y,
        z = soma.z;
      for (let j = 0; j < npt; j++) {
        x += delta();
        y += delta();
        z += delta();
        points.push({ x, y, z });
        radii.push(rads.charCodeAt(iRad++) / 40);
      }
      branches.push({ points, radii, width, axon: !!(ax.charCodeAt(i >> 3) & (1 << (i % 8))) });
    }
    const npaths = unsigned(),
      signals = [];
    for (let i = 0; i < npaths; i++) {
      let x = soma.x,
        y = soma.y,
        z = soma.z;
      const path = [];
      for (let n = unsigned(); n--; ) {
        x += delta();
        y += delta();
        z += delta();
        path.push({ x, y, z });
      }
      signals.push(path);
    }
    if (u !== bytes.length || iRad !== rads.length) throw Error("Incomplete packed geometry");
    const c = {
      id: rec.id,
      soma,
      radius: rec.radius,
      color: rec.color,
      branches,
      signals,
      surface: decodeSurface(meshRecords[rec.id]),
      material: materials[rec.id],
    };
    c.material = window.fieldTissue.cellMaterial(c);
    window.fieldTissue.setFocalArbor(c);
    if (!signals.length && c.material.emission > 0) c.signals = signalsFor(c);
    return c;
  }
  const cells = await window.fieldTissue.mapCells(scene, unpack),
    anchor = info.anchor_index;
  let maxPixels = 1760000;
  let w = 1,
    h = 1,
    dpr = 1,
    scale = 1,
    ox = 0,
    oy = 0,
    pivot = [0, 0, 0],
    yaw = 0,
    pitch = 0,
    zoom = 1,
    cosY = 1,
    sinY = 0,
    cosP = 1,
    sinP = 0,
    selection = anchor;
  let cosR = 1,
    sinR = 0;
  let isMobile = null,
    solo = false,
    showMarks = false,
    selectedByUser = false,
    needs = true,
    drawReq = 0,
    gpu = null,
    proj = [],
    reportedReady = false;
  let partners = new Set(),
    located = [],
    profile;
  let circuit = null,
    stimulus = null,
    emLens = null,
    following = false;
  const params = new URLSearchParams(location.search);
  const requestedId = params.get("cell");
  const requestedIndex = requestedId
    ? cells.findIndex((cell, i) => cell.id === requestedId || String(meta[i][0]) === requestedId)
    : -1;
  const firstCell = requestedIndex < 0 ? anchor : requestedIndex;

  let lastPick;
  function orient() {
    lastPick = null;
    cosY = Math.cos(yaw + driftX);
    sinY = Math.sin(yaw + driftX);
    cosP = Math.cos(pitch + driftY);
    sinP = Math.sin(pitch + driftY);
    cosR = Math.cos(profile.roll ?? 0);
    sinR = Math.sin(profile.roll ?? 0);
  }
  function project(x, y, z, result) {
    x -= pivot[0];
    y -= pivot[1];
    z -= pivot[2];
    const horizontal = x * cosY + z * sinY,
      depth = z * cosY - x * sinY,
      ry = y * cosP - depth * sinP,
      rz = depth * cosP + y * sinP,
      m = 0.98 / (1 - rz / 800),
      sx = ox + (cosR * horizontal - sinR * ry) * scale * m,
      sy = oy + (sinR * horizontal + cosR * ry) * scale * m;
    if (!result) return [sx, sy, rz, m];
    result[0] = sx;
    result[1] = sy;
    result[2] = rz;
    result[3] = m;
    return result;
  }
  function fiberWidth() {
    return profile.fiberScale ?? Math.max(0.85, Math.min(1.1, 850 / Math.max(w, h)));
  }
  function selectCamera(initial = false) {
    const mob = w < 730 || h > w,
      changed = isMobile !== mob;
    isMobile = mob;
    const key = embed ? (mob ? "embedMobile" : "embedDesktop") : mob ? "mobile" : "desktop";
    profile = camera[key] || camera[mob ? "mobile" : "desktop"];
    pivot = profile.pivot || camera.pivot || [0, 0, 0];
    if (initial || changed) {
      yaw = profile.yaw;
      pitch = profile.pitch;
      zoom = 1;
      driftClock = driftX = driftY = 0;
    }
    const fn = profile.fit === "contain" ? Math.min : Math.max;
    scale = fn(w / profile.spanX, h / profile.spanY) * zoom;
    ox = profile.anchorX * w;
    oy = profile.anchorY * h;
    if (embed && !camera[key] && !mob) {
      const p = cells[anchor].soma;
      const sy = Math.sin(profile.yaw),
        cy = Math.cos(profile.yaw),
        cp = Math.cos(profile.pitch),
        sp = Math.sin(profile.pitch);
      let x = p.x - pivot[0],
        y = p.y - pivot[1],
        z = p.z - pivot[2],
        dep = z * cy - x * sy,
        m = 0.98 / (1 - (dep * cp + y * sp) / 800);
      ox = w * 0.7 - (x * cy + z * sy) * scale * m;
      oy = h * 0.63 - (y * cp - dep * sp) * scale * m;
    }
    if (following && !solo) {
      const p = cells[selection].soma;
      pivot = [p.x, p.y, p.z];
      ox = w * 0.5;
      oy = h * 0.5;
      scale = Math.min(w / 420, h / 420) * zoom;
    }
    if (solo) {
      const p = cells[selection].soma;
      pivot = [p.x, p.y, p.z];
      ox = w * 0.5;
      oy = h * 0.53;
      scale = Math.min(w / 289, h / 387) * zoom;
    }
    if (!homepage) $("#ruler").style.width = 50 * (info.display_units_per_um || 1) * scale + "px";
    orient();
  }
  function resize(initial = false) {
    const r = stage.getBoundingClientRect();
    w = Math.max(1, r.width);
    h = Math.max(1, r.height);
    dpr = Math.max(0.56, Math.min(devicePixelRatio || 1, 1.55, Math.sqrt(maxPixels / (w * h))));
    const pw = Math.round(w * dpr),
      ph = Math.round(h * dpr);
    const canvases = [evoked];
    if (markers) canvases.push(markers);
    if (gpu) canvases.push(tissue);
    if (ctx) canvases.push(surface);
    for (const cnv of canvases) {
      if (cnv.width !== pw || cnv.height !== ph) {
        cnv.width = pw;
        cnv.height = ph;
      }
    }
    pen?.setTransform(dpr, 0, 0, dpr, 0, 0);
    pulsePen.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    selectCamera(initial);
    requestDraw();
  }
  function scheduleDrift() {
    clearTimeout(driftTimer);
    driftTimer = 0;
    lastDrift = performance.now();
    if (!reportedReady || !embed || !gpu || !visible || paused || reduced.matches || disposed || maxPixels < 1000000) return;
    const advance = () => {
      if (!embed || !gpu || !visible || paused || reduced.matches || disposed) return;
      const now = performance.now();
      if (!down && now >= holdDriftUntil && gpu.readyToDraw()) {
        driftClock += Math.min(0.25, (now - lastDrift) / 1000);
        driftX = 0.13 * Math.sin(driftClock * 0.09);
        driftY = 0.06 * Math.sin(driftClock * 0.062);
        requestDraw();
      }
      lastDrift = now;
      driftTimer = setTimeout(advance, 100);
    };
    driftTimer = setTimeout(advance, 130);
  }
  function requestDraw() {
    needs = true;
    if (!startup && !drawReq && !disposed && visible) drawReq = requestAnimationFrame(draw);
  }
  function rgb(c, f = 1, a = 1) {
    return "rgba(" + c.map((v) => Math.max(0, Math.min(255, Math.round(v * f)))).join(",") + "," + a + ")";
  }
  function smooth(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }
  function fog(z, role, sep) {
    const depth = z * (profile.fogScale ?? 1);
    const base = light
      ? 0.4 + 0.58 * smooth(-130, 150, depth)
      : Math.max(0.25, Math.min(0.995, Math.exp(-0.0049 * Math.max(0, 110 - depth))));
    const layer = (0.21 + 0.89 * smooth(-80, 115, depth)) * (0.47 + 0.53 * role);
    return Math.min(1, base * (1 + sep * (layer - 1)));
  }
  function drawMembrane(cell, projSoma, color, opacity) {
    const { positions, indices } = cell.surface;
    const [cx, cy, , pers] = projSoma;
    if (
      cx + scale * pers * 35 < 0 ||
      cy + scale * pers * 35 < 0 ||
      cx - scale * pers * 35 > w ||
      cy - scale * pers * 35 > h
    )
      return;
    const verts = [];
    for (let k = 0; k < positions.length; k += 3)
      verts.push(
        project(cell.soma.x + positions[k], cell.soma.y + positions[k + 1], cell.soma.z + positions[k + 2]),
      );
    const triangles = [];
    for (let k = 0; k < indices.length; k += 3) {
      const a = verts[indices[k]],
        b = verts[indices[k + 1]],
        c = verts[indices[k + 2]];
      const ux = (b[0] - a[0]) / (scale * pers),
        uy = (b[1] - a[1]) / (scale * pers),
        uz = b[2] - a[2];
      const vx = (c[0] - a[0]) / (scale * pers),
        vy = (c[1] - a[1]) / (scale * pers),
        vz = c[2] - a[2];
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx,
        sign = nz >= 0 ? 1 : -1;
      const lambert = Math.max(
        0,
        ((-0.49 * nx - 0.62 * ny + 0.61 * nz) * sign) / (Math.hypot(nx, ny, nz) || 1),
      );
      triangles.push({ a, b, c, depth: a[2] + b[2] + c[2], shade: 0.66 + 0.32 * lambert });
    }
    triangles.sort((a, b) => a.depth - b.depth);
    for (const t of triangles) {
      const pigment = color.map((v) =>
        light ? 255 - (255 - v) * opacity * (0.85 + 0.15 * t.shade) : v * t.shade * opacity,
      );
      ctx.fillStyle = rgb(pigment);
      ctx.beginPath();
      ctx.moveTo(t.a[0], t.a[1]);
      ctx.lineTo(t.b[0], t.b[1]);
      ctx.lineTo(t.c[0], t.c[1]);
      ctx.closePath();
      ctx.fill();
    }
  }
  function fallbackDraw() {
    ctx.fillStyle = light ? "white" : "black";
    ctx.fillRect(0, 0, w, h);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const sep = solo ? 0.18 : (profile.separation ?? 0);
    const order = proj
      .map((p, i) => i)
      .filter((i) => !solo || i === selection)
      .sort((a, b) => proj[a][2] - proj[b][2]);
    const clouds = [];
    for (const i of order) {
      const cell = cells[i],
        p = proj[i],
        mat = cell.material,
        color = light ? mat.lightPigment : mat.pigment,
        em = mat.emission * (profile.glowStrength ?? 1);
      const fiber = fiberWidth(),
        paths = new Map(),
        halo = new Path2D(),
        focalPaths = [new Path2D(), new Path2D(), new Path2D()];
      for (const br of cell.branches) {
        const pts = br.points;
        let a = project(pts[0].x, pts[0].y, pts[0].z);
        for (let j = 1; j < pts.length; j++) {
          const pt = pts[j],
            last = pts[j - 1],
            b = project(pt.x, pt.y, pt.z);
          const radius = (br.radii[j - 1] + br.radii[j]) * 0.5 || 0.11;
          const dx = (pt.x + last.x) * 0.5 - cell.soma.x,
            dy = (pt.y + last.y) * 0.5 - cell.soma.y,
            dz = (pt.z + last.z) * 0.5 - cell.soma.z;
          const ds = dx * dx + dy * dy + dz * dz;
          const role = br.axon ? 0 : ds < 22 * 22 ? 1 : ds < 69 * 69 ? 0.86 : 0.33;
          const depth = (a[2] + b[2]) * 0.5;
          const accent = br.focalArbor?.[j] ?? 0;
          if (accent > 0.05) {
            const h = focalPaths[Math.min(2, Math.floor(accent * 3))];
            h.moveTo(a[0], a[1]);
            h.lineTo(b[0], b[1]);
          }
          const width = Math.max(0.35, radius * 2 * fiber * scale * (a[3] + b[3]) * 0.5);
          const optical = br.axon ? 0.44 : ds < 69 * 69 ? 0.89 : 0.78;
          const trans = Math.max(0.015, Math.min(1, fog(depth, role, sep) * optical));
          const opacityStep = Math.max(1, Math.round(trans * 24)),
            widthStep = Math.max(1, Math.min(36, Math.round(width * 3)));
          const key = opacityStep * 64 + widthStep;
          let path = paths.get(key);
          if (!path) {
            path = new Path2D();
            paths.set(key, path);
          }
          path.moveTo(a[0], a[1]);
          path.lineTo(b[0], b[1]);
          if (em > 0.08 && !br.axon && ds < 48 * 48) {
            halo.moveTo(a[0], a[1]);
            halo.lineTo(b[0], b[1]);
          }
          a = b;
        }
      }
      for (const [key, path] of paths) {
        ctx.lineWidth = (key % 64) / 3;
        ctx.strokeStyle = rgb(color, 1, (key >> 6) / 24);
        ctx.stroke(path);
      }
      if (cell.surface)
        drawMembrane(
          cell,
          p,
          color,
          Math.min(1, (fog(p[2], 1, sep) + 0.1 + 0.05 * em) * (0.81 + 0.12 * mat.emission)),
        );
      if (em > 0.08) {
        const focus = smooth(-85, 115, p[2] * (profile.fogScale ?? 1)),
          glow = em * ((1 - sep) * (0.6 + 0.4 * focus) + sep * (0.15 + 0.85 * focus));
        clouds.push({ cell, p, color, halo, glow, focalPaths });
      }
    }
    ctx.save();
    ctx.globalCompositeOperation = light ? "multiply" : "screen";
    for (const { cell, p, color, halo, glow, focalPaths } of clouds) {
      for (let i = 0; i < 3; i++) {
        const a = (glow * (i + 1)) / 3;
        ctx.strokeStyle = rgb(color, 1, 0.22 * a);
        ctx.lineWidth = Math.max(1, scale * 2.25);
        ctx.stroke(focalPaths[i]);
        ctx.strokeStyle = rgb(color, 1, 1.13 * a);
        ctx.lineWidth = Math.max(0.7, scale * 0.82);
        ctx.stroke(focalPaths[i]);
      }
      ctx.strokeStyle = rgb(color, 1, 0.2 * glow);
      ctx.lineWidth = Math.max(0.9, scale * (2.5 - sep * 0.48));
      ctx.stroke(halo);
      const guide = cell.signals[0] || [],
        distal = guide[Math.floor(guide.length * 0.66)];
      for (const pt of [cell.soma, distal].filter(Boolean)) {
        const a = project(pt.x, pt.y, pt.z),
          r = (22 - 4 * sep) * a[3] * scale;
        const grad = ctx.createRadialGradient(a[0], a[1], 0, a[0], a[1], r);
        grad.addColorStop(0, rgb(color, 1, 0.33 * glow));
        grad.addColorStop(0.38, rgb(color, 1, 0.14 * glow));
        grad.addColorStop(1, rgb(color, 1, 0));
        ctx.fillStyle = grad;
        ctx.fillRect(a[0] - r, a[1] - r, 2 * r, 2 * r);
      }
    }
    ctx.restore();
  }
  let firstDrawTime;
  function presentFirstFrame() {
    if (reportedReady || disposed) return;
    if (homepage && gpu && !gpu.readyToDraw()) {
      // Keep the opening frame visible while the GPU finishes. If the driver
      // stalls, switch to the same fallback used for a lost WebGL context.
      firstDrawTime ??= performance.now();
      if (performance.now() - firstDrawTime > 1200) {
        const stalled = gpu;
        useSoftware();
        resize();
        stalled.dispose();
      } else {
        requestAnimationFrame(presentFirstFrame);
      }
      return;
    }
    reportedReady = true;
    root.dataset.rendered = "true";
    if (homepage) {
      homepage.classList.add("ready");
      syncPlayback();
    } else {
      $("#loading").hidden = true;
      if (embed) window.parent.postMessage({ type: "cohort:ready", renderer: root.dataset.renderer }, "*");
    }
    // A tap can build any missing groups on demand before this warm-up completes.
    requestAnimationFrame(() => {
      if (!disposed) window.fieldTissue.mapCells(cells, window.fieldPick.prepare);
    });
    if (pendingTap) {
      stimulateAt(pendingTap.x, pendingTap.y);
      pendingTap = null;
    }
    scheduleDrift();
  }

  function draw() {
    drawReq = 0;
    if (!needs || disposed || !visible) return;
    if (gpu && !gpu.readyToDraw()) {
      requestDraw();
      return;
    }
    needs = false;
    orient();
    proj = cells.map((c) => project(c.soma.x, c.soma.y, c.soma.z));
    if (gpu) {
      const s = scale * dpr;
      gpu.draw(
        yaw + driftX,
        pitch + driftY,
        s,
        ox * dpr - 320 * s,
        oy * dpr - 202.5 * s,
        fiberWidth(),
        light,
        pivot,
        solo ? selection : -1,
        profile.glowStrength ?? 1,
        profile.fogScale ?? 1,
        profile.separation ?? 0,
        profile.roll ?? 0,
      );
      tissue.hidden = false;
      surface.hidden = true;
    } else {
      fallbackDraw();
      tissue.hidden = true;
      surface.hidden = false;
    }
    drawMarkers();
    waves.repaint();
    root.dataset.renderer = gpu ? "webgl" : "software";
    if (!reportedReady) presentFirstFrame();
  }
  function drawMarkers() {
    if (!pen) return;
    pen.clearRect(0, 0, w, h);
    if (!proj.length) return;
    stimulus?.paint({ ctx: pen, proj, cells, scale, width: w, height: h, light, solo, selection });
    const drewCircuit = circuit?.draw({
      ctx: pen,
      projected: proj,
      scale,
      width: w,
      height: h,
      light,
      selected: selection,
      solo,
    });
    if (selectedByUser && !solo && !embed && !drewCircuit) {
      for (const i of [selection, ...partners]) {
        const p = proj[i];
        if (p[0] < 0 || p[0] > w || p[1] < 0 || p[1] > h) continue;
        pen.beginPath();
        pen.arc(p[0], p[1], Math.max(4, cells[i].radius * scale * p[3] + 3), 0, Math.PI * 2);
        pen.strokeStyle = i === selection ? "#fff9e2b8" : "#c3d6e548";
        pen.lineWidth = i === selection ? 1.5 : 0.85;
        pen.stroke();
      }
    }
    if (showMarks) {
      for (const [a, b, x, y, z] of located) {
        const p = project(x, y, z);
        pen.beginPath();
        pen.arc(p[0], p[1], 3.1, 0, Math.PI * 2);
        pen.fillStyle = a === selection ? "#ff8aaa" : "#8cf9ef";
        pen.fill();
        pen.lineWidth = 0.9;
        pen.strokeStyle = "#05090d";
        pen.stroke();
      }
    }
  }
  const waves = window.fieldTissue.createActivation(
    cells,
    edges,
    sites || [],
    evoked,
    project,
    () => ({
      w,
      h,
      scale,
      light,
      still: paused || reduced.matches,
      visible: visible && !document.hidden,
      solo,
      yaw: yaw + driftX,
      pitch: pitch + driftY,
      roll: profile.roll ?? 0,
    }),
    (value) => {
      if (!homepage) $("#pulseNote").textContent = value;
    },
  );
  let notified = false;
  function notifyInteraction() {
    if (embed && !notified) {
      notified = true;
      if (homepage) homepage.classList.add("has-interacted");
      else window.parent.postMessage({ type: "cohort:interaction" }, "*");
    }
  }
  function stopPulse() {
    waves.stop();
    waves.resetCharge();
  }
  function pulse() {
    if (!visible || !proj.length) return;
    notifyInteraction();
    if (embed) holdDriftUntil = performance.now() + 550;
    waves.start(selection, undefined, embed ? "tap" : "graph");
  }
  function focus(i, manual = true, keepWaves = false) {
    selection = i;
    selectedByUser = manual;
    if (!keepWaves) stopPulse();
    if (homepage) {
      const link = homepage.querySelector("[data-explore-neurons]");
      const url = new URL(link.href);
      if (manual) url.searchParams.set("cell", cells[i].id);
      else url.searchParams.delete("cell");
      link.href = url.href;
      return;
    }
    partners = new Set();
    let ins = 0,
      outs = 0,
      ns = 0;
    for (const [a, b, n] of edges) {
      if (a === i) {
        partners.add(b);
        outs++;
        ns += n;
      }
      if (b === i) {
        partners.add(a);
        ins++;
        ns += n;
      }
    }
    located = (sites || []).filter((s) => s[0] === i || s[1] === i);
    $("#marks").disabled = !located.length;
    $("#cells").value = i;
    const [nucleus, layer, deg, type] = meta[i],
      curve = tuning?.[i];
    const identity = $("#identity");
    identity.textContent = "Neuron " + nucleus + " · " + layer.replace(/^L/, "Layer ");
    identity.title = "MICrONS nucleus ID " + nucleus + (type ? " · Cell type " + type : "");
    $("#detail").textContent =
      ins + (ins === 1 ? " input" : " inputs") + " · " +
      outs + (outs === 1 ? " output" : " outputs") + " · " +
      ns + (ns === 1 ? " synapse" : " synapses") + " in this group" +
      (showMarks && located.length ? " · Mapped contacts: cyan for inputs, pink for outputs" : "");
    $("#curvebox").hidden = !curve?.length;
    $("#recording-missing").hidden = !!curve?.length;
    if (!curve?.length) {
      $("#curve").removeAttribute("d");
      $("#pref").textContent = "";
    }
    if (curve?.length) {
      const peak = Math.max(...curve, 1e-8),
        lo = Math.min(...curve, 0),
        ps = [...curve, curve[0]];
      $("#curve").setAttribute(
        "d",
        ps
          .map(
            (v, k) =>
              (k ? "L" : "M") +
              (2 + (124 * k) / (ps.length - 1)).toFixed(1) +
              " " +
              (36 - (32 * (v - lo)) / (peak - lo)).toFixed(1),
          )
          .join(" "),
      );
      $("#pref").textContent =
        deg !== null && deg !== "" && Number.isFinite(Number(deg))
          ? "Preferred angle " + Number(deg).toFixed(1) + "°"
          : "";
    }
    circuit?.select(i);
    stimulus?.select(i);
    emLens?.select(i);
    if (embed && manual)
      window.parent.postMessage(
        { type: "cohort:selection", rootId: cells[i].id },
        location.origin === "null" ? "*" : location.origin,
      );
    if (solo || following) {
      selectCamera();
      requestDraw();
    } else drawMarkers();
  }
  function reset() {
    circuit?.reset();
    following = false;
    solo = showMarks = selectedByUser = false;
    if (!homepage) {
      $("#solo").setAttribute("aria-pressed", "false");
      $("#marks").setAttribute("aria-pressed", "false");
    }
    selectCamera(true);
    focus(anchor, false);
  }
  const playback = homepage?.querySelector(".playback");
  function syncPlayback() {
    playback.hidden = reduced.matches || !reportedReady;
    playback.toggleAttribute("data-paused", paused);
    playback.title = paused ? "Play animation" : "Pause animation";
    playback.setAttribute("aria-label", playback.title);
  }
  if (homepage) {
    playback.onclick = () => {
      paused = !paused;
      stopPulse();
      scheduleDrift();
      syncPlayback();
    };
    reduced.addEventListener("change", syncPlayback);
  } else {
    for (const [i, c] of cells.entries()) {
      const op = document.createElement("option");
      op.value = i;
      op.textContent = "Neuron " + (meta[i][0] || c.id) + (i === anchor ? " · featured" : "");
      $("#cells").append(op);
    }
    $("#cells").onchange = () => focus(Number($("#cells").value));
    $("#pulse").onclick = $("#mobilePulse").onclick = pulse;
    $("#marks").onclick = () => {
      showMarks = !showMarks;
      $("#marks").setAttribute("aria-pressed", String(showMarks));
      focus(selection);
    };
    $("#solo").onclick = () => {
      solo = !solo;
      selectedByUser = true;
      $("#solo").setAttribute("aria-pressed", String(solo));
      selectCamera();
      requestDraw();
    };
    $("#reset").onclick = reset;
  }
  let down = null;
  hit.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch, drag: false };
    if (!embed || e.pointerType !== "touch") hit.setPointerCapture(e.pointerId);
  };
  hit.onpointermove = (e) => {
    if (!down || down.id !== e.pointerId) return;
    const dx = e.clientX - down.x,
      dy = e.clientY - down.y;
    if (!down.drag && Math.hypot(dx, dy) < 5) return;
    if (embed && e.pointerType === "touch" && !down.drag && Math.abs(dy) > Math.abs(dx)) {
      down = null;
      return;
    }
    if (!hit.hasPointerCapture(e.pointerId)) hit.setPointerCapture(e.pointerId);
    down.drag = true;
    notifyInteraction();
    yaw = down.yaw + dx * 0.0047;
    pitch = Math.max(-1.02, Math.min(1.02, down.pitch + dy * 0.004));
    requestDraw();
  };
  hit.onpointerup = (e) => {
    if (!down || down.id !== e.pointerId) return;
    const drag = down.drag;
    down = null;
    if (drag) return;
    const rect = stage.getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    // The held camera makes exact repeat taps reusable until the view changes.
    if (!reportedReady) pendingTap = { x, y };
    else stimulateAt(x, y);
  };
  function stimulateAt(x, y) {
    const contact = lastPick && lastPick.x === x && lastPick.y === y ? lastPick.contact : window.fieldPick.hit({
      x,
      y,
      cells,
      proj,
      project,
      scale,
      width: w,
      height: h,
      originX: ox,
      originY: oy,
      solo,
      selection,
      fiberScale: fiberWidth(),
    });
    if (contact) {
      lastPick = { x, y, contact };
      holdDriftUntil = performance.now() + 550;
      focus(contact.i, true, true);
      notifyInteraction();
      waves.start(contact.i, contact, "tap");
    }
  }
  hit.onpointercancel = () => {
    down = null;
  };
  hit.onkeydown = (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      pulse();
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(e.key)) return;
    e.preventDefault();
    if (e.key === "Home") {
      reset();
      return;
    }
    if (e.key === "ArrowLeft") yaw -= 0.12;
    if (e.key === "ArrowRight") yaw += 0.12;
    if (e.key === "ArrowUp") pitch = Math.max(-1.02, pitch - 0.1);
    if (e.key === "ArrowDown") pitch = Math.min(1.02, pitch + 0.1);
    requestDraw();
  };
  let inView = true;
  function syncVisibility() {
    visible = inView && !document.hidden;
    if (visible) requestDraw();
    else {
      pendingTap = null;
      stopPulse();
    }
    scheduleDrift();
  }
  document.addEventListener("visibilitychange", syncVisibility);
  if (homepage) {
    new IntersectionObserver(([entry]) => {
      if (inView === entry.isIntersecting) return;
      inView = entry.isIntersecting;
      syncVisibility();
    }).observe(homepage);
  }
  function useSoftware() {
    gpu = null;
    ctx = surface.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("No canvas renderer is available");
  }
  tissue.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    if (!gpu || disposed) return;
    useSoftware();
    resize();
  });
  window.addEventListener("pagehide", (e) => {
    if (e.persisted) return;
    disposed = true;
    clearTimeout(driftTimer);
    gpu?.dispose();
    stopPulse();
    cancelAnimationFrame(drawReq);
  });
  if (embed && !homepage) root.dataset.theme = light ? "light" : "dark";
  resize(true);
  focus(firstCell, requestedIndex >= 0);
  new ResizeObserver(() => resize()).observe(stage);
  // The hero needs only the rendering and activation code. Load scientific controls on the explorer route.
  if (!embed)
    initializeInspector().catch((error) => {
      console.error(error);
      const placeholder = document.getElementById("connection-tools");
      if (placeholder)
        placeholder.textContent = "The inspection controls could not be loaded. Reload to try again.";
    });
  async function initializeInspector() {
    if (!window.cohortInspector) await import("./inspector.js?v=2");
    if (!window.cohortCircuit || !window.FieldOrientation || !window.cohortEM) {
      await Promise.all([import("./circuit.js"), import("./orientation.js"), import("./em.js")]);
    }
    circuit = window.cohortCircuit.mount({
      container: document.getElementById("connection-tools"),
      meta,
      edges,
      cells,
      initialIndex: selection,
      onPick: (i) => focus(i),
      onFollow: (value) => {
        following = value;
        selectCamera();
        requestDraw();
      },
      onHighlight: drawMarkers,
    });
    stimulus = window.FieldOrientation.mount({
      root: document.getElementById("orientation-tools"),
      tuning,
      directions: info.tuning_directions_deg,
      meta,
      selected: selection,
      requestDraw,
    });
    emLens = window.cohortEM.mount(document.getElementById("em-tools"), {
      meta,
      cells,
      base: new URL("./em/", location.href).href,
      ...window.offlineEM,
    });
    emLens.select(selection);
    function displayTab(key) {
      if (key === "orientation") stimulus.activate();
      else stimulus.deactivate();
      if (key === "em") emLens.activate?.();
      else emLens.deactivate?.();
      requestDraw();
    }
    window.addEventListener("cohort:tab", (event) => displayTab(event.detail.key));
    displayTab(window.cohortInspector.active);
  }
  if (prepared) {
    try {
      gpu = await window.fieldTissue.initNeuronGL(tissue, cells, prepared);
    } catch (error) {
      console.warn("WebGL initialization failed", error);
    }
    if (disposed) {
      gpu?.dispose();
      return;
    }
    if (gpu && prepared.software) maxPixels = 540000;
  }
  // A pending WebGL initialization is not a software-only device.
  if (!gpu) useSoftware();
  startup = false;
  resize();
  reduced.addEventListener("change", () => {
    stopPulse();
    scheduleDrift();
  });
})().catch((err) => {
  const loading = document.querySelector("#loading");
  if (loading) {
    loading.hidden = false;
    loading.textContent = "The neuron field could not be decoded. Open the file in a current desktop or mobile browser.";
  }
  console.error(err);
});
