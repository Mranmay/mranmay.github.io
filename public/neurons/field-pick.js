/* Pick the measured soma surface first, then the frontmost cable under the
   pointer. A click between fibers targets the closest visible cable. */
window.fieldPick = (() => {
  const meshRadii = new WeakMap();

  function maxMeshRadius(cell) {
    if (meshRadii.has(cell)) return meshRadii.get(cell);
    const v = cell.surface?.positions || [];
    let squared = cell.radius * cell.radius;
    for (let i = 0; i < v.length; i += 3) {
      squared = Math.max(squared, v[i] ** 2 + v[i + 1] ** 2 + v[i + 2] ** 2);
    }
    const radius = Math.sqrt(squared);
    meshRadii.set(cell, radius);
    return radius;
  }

  function somaDepth(cell, p, x, y, scale, project, width, height) {
    if (!p || p[3] <= 0) return -Infinity;
    const r = maxMeshRadius(cell);
    const near = Math.max(1, 800 - p[2] - r);
    // The projected bound includes perspective magnification at the near side.
    const screenBound = (r * (784 * scale + Math.abs(p[0]) + Math.abs(p[1]) + width + height)) / near;
    const dist = Math.hypot(p[0] - x, p[1] - y);
    if (dist > screenBound) return -Infinity;
    const mesh = cell.surface;
    if (!mesh || !mesh.indices.length) {
      return dist <= cell.radius * scale * p[3] ? p[2] : -Infinity;
    }

    const vertices = [];
    for (let k = 0; k < mesh.positions.length; k += 3) {
      vertices.push(
        project(
          cell.soma.x + mesh.positions[k],
          cell.soma.y + mesh.positions[k + 1],
          cell.soma.z + mesh.positions[k + 2],
        ),
      );
    }
    let depth = -Infinity;
    for (let k = 0; k < mesh.indices.length; k += 3) {
      const a = vertices[mesh.indices[k]],
        b = vertices[mesh.indices[k + 1]],
        c = vertices[mesh.indices[k + 2]];
      const bx = b[0] - a[0],
        by = b[1] - a[1],
        cx = c[0] - a[0],
        cy = c[1] - a[1];
      const det = bx * cy - by * cx;
      if (Math.abs(det) < 1e-8) continue;
      const u = ((x - a[0]) * cy - (y - a[1]) * cx) / det;
      const v = (bx * (y - a[1]) - by * (x - a[0])) / det;
      if (u >= 0 && v >= 0 && u + v <= 1) {
        depth = Math.max(depth, a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]));
      }
    }
    return depth;
  }

  function hit({ x, y, cells, proj, project, scale, width, height, solo, selection, fiberScale = 1 }) {
    if (!proj.length || x < 0 || y < 0 || x > width || y > height) return null;
    const first = solo ? selection : 0,
      end = solo ? selection + 1 : cells.length;
    let best = null,
      front = -Infinity;
    for (let i = first; i < end; i++) {
      const depth = somaDepth(cells[i], proj[i], x, y, scale, project, width, height);
      if (depth > front) {
        front = depth;
        best = { i, branch: -1, segment: -1, fraction: 0, point: cells[i].soma, onSoma: true };
      }
    }
    if (best) return best;

    let nearest = Infinity,
      covered = false;
    for (let i = first; i < end; i++) {
      const cell = cells[i];
      for (let j = 0; j < cell.branches.length; j++) {
        const br = cell.branches[j],
          pts = br.points;
        if (pts.length < 2) continue;
        const diameterGain = br.axon ? 1 : 1.18 + 0.14 * cell.material.emission;
        const gain = scale * fiberScale * diameterGain;
        let a = project(pts[0].x, pts[0].y, pts[0].z);
        for (let k = 1; k < pts.length; k++) {
          const start = pts[k - 1],
            stop = pts[k];
          const b = project(stop.x, stop.y, stop.z);
          if (a[3] > 0 && b[3] > 0) {
            const dx = b[0] - a[0],
              dy = b[1] - a[1];
            const t = Math.max(
              0,
              Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)),
            );
            const sx = a[0] + t * dx,
              sy = a[1] + t * dy;
            const size = a[3] + t * (b[3] - a[3]);
            const r1 = br.radii?.[k - 1] ?? br.width / 2,
              r2 = br.radii?.[k] ?? br.width / 2;
            const radius = gain * size * (r1 + t * (r2 - r1));
            if (sx >= -radius && sx <= width + radius && sy >= -radius && sy <= height + radius) {
              const distance = Math.hypot(x - sx, y - sy) - radius;
              const fraction = (t * a[3]) / ((1 - t) * b[3] + t * a[3]);
              const depth = a[2] + fraction * (b[2] - a[2]);
              if (distance <= 0 ? !covered || depth > front : !covered && distance < nearest) {
                covered = distance <= 0;
                nearest = distance;
                front = depth;
                best = {
                  i,
                  branch: j,
                  segment: k - 1,
                  fraction,
                  onSoma: false,
                  point: {
                    x: start.x + fraction * (stop.x - start.x),
                    y: start.y + fraction * (stop.y - start.y),
                    z: start.z + fraction * (stop.z - start.z),
                  },
                };
              }
            }
          }
          a = b;
        }
      }
    }
    return best;
  }
  return { hit, pick: (options) => hit(options)?.i ?? null };
})();
