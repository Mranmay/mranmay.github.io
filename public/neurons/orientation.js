/* The field overlay is off until the orientation tab is opened. */
(() => {
  "use strict";
  const angles = Object.freeze([0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5]);
  const palette = [
    [76, 61, 128],
    [61, 111, 153],
    [32, 148, 139],
    [116, 190, 115],
    [251, 222, 113],
  ];
  const angleLabel = (index) => angles[index] + "°";
  let instance = 0;

  // Direction pairs use the metadata rather than assuming a direction-column order.
  function directionPairs(directions) {
    if (!Array.isArray(directions) || directions.length !== 16) {
      throw new Error("Orientation stimulus requires 16 direction bins.");
    }
    const indices = new Map();
    for (let i = 0; i < directions.length; i++) {
      const d = directions[i];
      if (!Number.isFinite(d)) throw new Error("Invalid stimulus direction.");
      const deg = ((d % 360) + 360) % 360;
      const bin = Math.round(deg / 22.5) % 16;
      const residual = Math.abs(deg - bin * 22.5);
      if (Math.min(residual, 360 - residual) > 1e-5 || indices.has(bin)) {
        throw new Error("Direction metadata must give sixteen distinct 22.5° bins.");
      }
      indices.set(bin, i);
    }
    return angles.map((_, bin) => [indices.get(bin), indices.get(bin + 8)]);
  }

  function foldResponses(row, pairs) {
    if (!Array.isArray(row) || row.length !== 16) return null;
    return pairs.map(([a, b]) => {
      // A missing value is not a recorded zero. Folding does not renormalize the result.
      return Number.isFinite(row[a]) && Number.isFinite(row[b]) ? (row[a] + row[b]) / 2 : null;
    });
  }

  function responseColor(value) {
    const t = Math.max(0, Math.min(1, value)) * (palette.length - 1);
    const i = Math.min(Math.floor(t), palette.length - 2);
    return (
      "rgb(" + palette[i].map((v, k) => Math.round(v + (palette[i + 1][k] - v) * (t - i))).join(",") + ")"
    );
  }

  function mount({ root, tuning, directions, meta, selected = 0, requestDraw = () => {} }) {
    if (!root || !Array.isArray(tuning) || !Array.isArray(meta) || meta.length !== tuning.length) {
      throw new Error("Orientation stimulus requires a region and aligned cells and tuning rows.");
    }
    const pairs = directionPairs(directions);
    const rows = tuning.map((row) => foldResponses(row, pairs));
    const colors = rows.map((row) => row?.map((v) => (Number.isFinite(v) ? responseColor(v) : null)) ?? null);
    const matched = angles.map((_, k) => rows.reduce((n, row) => n + (Number.isFinite(row?.[k]) ? 1 : 0), 0));
    const group = "field-direction-" + ++instance;
    let angle = 0,
      pick = selected,
      active = false,
      timer = null;
    root.setAttribute("data-field-orientation", "");
    root.innerHTML = `
      <fieldset class="fo-stimulus">
        <legend>Angle of motion</legend>
        <p class="fo-intro">Choose an angle to see how strongly each neuron responded when the mouse saw a pattern moving along that axis.</p>
        <div class="fo-setting">
          <div class="fo-dial" aria-hidden="true"><i></i></div>
          <div class="fo-angle"></div>
          <button type="button" class="fo-cycle" aria-pressed="false">Cycle angles</button>
        </div>
        <div class="fo-options"></div>
      </fieldset>
      <div class="fo-key">
        <div class="fo-label">Recorded response</div>
        <div class="fo-ramp" role="img" aria-label="Color scale from purple at zero through teal to yellow at one"></div>
        <div class="fo-range"><span>0 · no response</span><span>1 · neuron’s peak</span></div>
        <div class="fo-coverage"></div>
      </div>
      <div class="fo-cell">
        <div class="fo-cell-header"><span class="fo-id"></span><strong class="fo-value" title="Fraction of this neuron’s strongest recorded response"></strong></div>
        <svg class="fo-bars" viewBox="0 0 240 44" preserveAspectRatio="none" role="img"><title></title></svg>
        <div class="fo-chart-axis" aria-hidden="true"><span>0°</span><span>157.5°</span></div>
      </div>
      <details class="fo-method"><summary>How to read the measurements</summary>
        <p>Each angle averages the recorded responses for motion in two opposite directions. The colors and bars show that average on a scale from 0 to 1. A value of 1 is the strongest response measured for that neuron across all 16 directions.</p>
      </details>`;
    const get = (name) => root.querySelector(".fo-" + name);
    const dial = get("dial"),
      value = get("value"),
      id = get("id"),
      cycle = get("cycle");
    const chart = get("bars"),
      svg = "http://www.w3.org/2000/svg",
      title = chart.querySelector("title");
    const style = root.ownerDocument.defaultView;
    const reduceMotion = style.matchMedia?.("(prefers-reduced-motion: reduce)");
    const options = get("options"),
      radios = [],
      bars = [];

    function stopCycle() {
      if (timer !== null) style.clearInterval(timer);
      timer = null;
      cycle.textContent = "Cycle angles";
      cycle.setAttribute("aria-pressed", "false");
    }
    function display() {
      radios.forEach((radio, i) => {
        radio.checked = angle === i;
      });
      dial.style.setProperty("--fo-angle", "-" + angles[angle] + "deg");
      get("angle").textContent = angleLabel(angle);
      const n = matched[angle];
      get("coverage").innerHTML =
        '<span class="fo-open" aria-hidden="true"></span>' +
        (rows.length - n) +
        " gray circles lack a recording · " +
        n +
        " measured";
      const cell = meta[pick];
      id.textContent = cell?.[0] != null ? "Neuron " + cell[0] : "Selected neuron";
      const row = rows[pick],
        v = row?.[angle],
        found = Number.isFinite(v);
      value.textContent = found ? Math.round(100 * v) + "% of peak" : "No matched recording";
      const hasRecording = Boolean(row?.some(Number.isFinite));
      chart.toggleAttribute("hidden", !hasRecording);
      get("chart-axis").hidden = !hasRecording;
      if (hasRecording) {
        title.textContent =
          "Mean responses at eight orientations. " +
          angles
            .map((a, k) => a + "°, " + (Number.isFinite(row[k]) ? row[k].toFixed(2) : "unavailable"))
            .join(". ");
        for (let i = 0; i < angles.length; i++) {
          const y = row[i];
          const h = Number.isFinite(y) ? Math.max(0, Math.min(1, y)) * 37 : 0;
          bars[i].setAttribute("y", String(40 - h));
          bars[i].setAttribute("height", String(h));
          bars[i].setAttribute("fill", i === angle && Number.isFinite(y) ? responseColor(y) : "currentColor");
          bars[i].setAttribute("opacity", i === angle ? "1" : ".38");
          bars[i].setAttribute("stroke", i === angle && Number.isFinite(y) ? "currentColor" : "none");
        }
      }
    }
    function setAngle(index) {
      angle = (index + angles.length) % angles.length;
      display();
      if (active) requestDraw();
    }
    angles.forEach((a, i) => {
      const label = root.ownerDocument.createElement("label");
      const radio = root.ownerDocument.createElement("input");
      radio.type = "radio";
      radio.name = group;
      radio.value = String(a);
      radio.addEventListener("change", () => {
        if (radio.checked) {
          stopCycle();
          setAngle(i);
        }
      });
      const text = root.ownerDocument.createElement("span");
      text.textContent = angleLabel(i);
      label.append(radio, text);
      options.append(label);
      radios.push(radio);
      const rect = root.ownerDocument.createElementNS(svg, "rect");
      rect.setAttribute("x", String(3 + 30 * i));
      rect.setAttribute("width", "24");
      rect.setAttribute("rx", "1.5");
      chart.append(rect);
      bars.push(rect);
    });
    function visibility() {
      if (root.ownerDocument.hidden) stopCycle();
    }
    cycle.addEventListener("click", () => {
      if (timer !== null) {
        stopCycle();
        return;
      }
      if (!active || root.ownerDocument.hidden) return;
      cycle.textContent = "Stop cycling";
      cycle.setAttribute("aria-pressed", "true");
      timer = style.setInterval(() => setAngle(angle + 1), reduceMotion?.matches ? 1800 : 1250);
    });
    root.ownerDocument.addEventListener("visibilitychange", visibility);
    display();

    function paint({
      ctx,
      proj,
      cells,
      scale,
      width,
      height,
      light = false,
      solo = false,
      selection = pick,
    }) {
      if (!active || !proj?.length || !ctx) return;
      ctx.save();
      const clipped = [];
      for (let i = 0; i < proj.length; i++) {
        const p = proj[i];
        if (
          (solo && i !== selection) ||
          !p ||
          p[0] < -18 ||
          p[1] < -18 ||
          p[0] > width + 18 ||
          p[1] > height + 18
        )
          continue;
        clipped.push(i);
      }
      clipped.sort((a, b) => proj[a][2] - proj[b][2]);
      // Keep anatomy visible and mark only mapped somas. Hues encode recorded response.
      ctx.fillStyle = light ? "rgba(255,255,255,.46)" : "rgba(3,6,12,.48)";
      ctx.fillRect(0, 0, width, height);
      ctx.lineWidth = 1.15;
      for (const i of clipped) {
        const p = proj[i],
          c = cells[i];
        if (!c) continue;
        const radius = Math.max(2.4, Math.min(8, c.radius * scale * p[3] * 0.8));
        const color = colors[i]?.[angle];
        ctx.beginPath();
        ctx.arc(p[0], p[1], radius, 0, Math.PI * 2);
        if (color) {
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = light ? "rgba(25,34,41,.85)" : "rgba(218,231,236,.68)";
          ctx.stroke();
        } else {
          ctx.fillStyle = light ? "rgba(239,240,240,.72)" : "rgba(20,25,32,.78)";
          ctx.fill();
          ctx.strokeStyle = light ? "#676e75" : "#a6aeb7";
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    return {
      activate() {
        if (active) return;
        active = true;
        display();
        requestDraw();
      },
      deactivate() {
        stopCycle();
        if (!active) return;
        active = false;
        requestDraw();
      },
      select(index) {
        if (Number.isInteger(index) && index >= 0 && index < rows.length) {
          pick = index;
          display();
        }
      },
      paint,
      destroy() {
        stopCycle();
        active = false;
        root.ownerDocument.removeEventListener("visibilitychange", visibility);
        root.replaceChildren();
        root.removeAttribute("data-field-orientation");
        requestDraw();
      },
    };
  }
  window.FieldOrientation = Object.freeze({ mount, directionPairs, foldResponses });
})();
