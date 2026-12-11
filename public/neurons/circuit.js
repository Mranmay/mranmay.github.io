/* Explore measured, directed synapse counts within the displayed cohort. */
window.cohortCircuit = (() => {
  "use strict";
  function mount({ container, cells, meta, edges, initialIndex, onPick, onFollow, onHighlight }) {
    if (!container) return null;
    const incoming = cells.map(() => new Map());
    const outgoing = cells.map(() => new Map());
    for (const [pre, post, count] of edges) {
      if (pre === post || count <= 0 || !outgoing[pre] || !incoming[post]) continue;
      outgoing[pre].set(post, (outgoing[pre].get(post) || 0) + count);
      incoming[post].set(pre, (incoming[post].get(pre) || 0) + count);
    }
    const el = (tag, cls, text) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const button = (cls, label) => {
      const node = el("button", cls, label);
      node.type = "button";
      return node;
    };
    const idText = (i) => "Neuron " + (meta[i][0] || cells[i].id);
    const layerText = (i) => (meta[i][1] || "").replace(/^L(?=\d)/, "Layer ");
    const plural = (n, term) => n + " " + term + (n === 1 ? "" : "s");
    let index = initialIndex,
      direction = "in",
      hovered = null,
      following = false;
    let active = incoming[index],
      localNavigation = false,
      history = [];
    container.classList.add("cc-circuit");
    const actions = el("div", "cc-actions"),
      follow = button("cc-follow", "Keep neuron centered");
    const back = button("cc-back", "Previous neuron");
    back.setAttribute("aria-label", "Return to the previous cell");
    follow.setAttribute("aria-pressed", "false");
    follow.title = "Keep each neuron in the middle of the view as you select connections";
    actions.append(follow, back);
    const directions = el("div", "cc-directions");
    directions.setAttribute("role", "group");
    directions.setAttribute("aria-label", "Direction of connections");
    const input = button("cc-direction", ""),
      output = button("cc-direction", "");
    input.dataset.direction = "in";
    output.dataset.direction = "out";
    input.title = "Neurons that send signals to this neuron";
    output.title = "Neurons that receive signals from this neuron";
    directions.append(input, output);
    const summary = el("p", "cc-summary");
    summary.setAttribute("aria-live", "polite");
    summary.setAttribute("aria-atomic", "true");
    const list = el("ul", "cc-partners");
    const panel = container.closest('[role="tabpanel"]');
    const prompt = el("p", "cc-prompt", "Select a neuron below to follow the connection.");
    container.append(directions, summary, actions, prompt, list);

    function paint() {
      if (onHighlight) onHighlight();
    }
    function hover(i) {
      if (hovered === i) return;
      hovered = i;
      paint();
    }
    function select(next) {
      if (!Number.isInteger(next) || !cells[next] || index === next) return;
      if (!localNavigation) history = [];
      index = next;
      render();
    }
    function navigate(next, reverse) {
      if (next === index || !cells[next]) return;
      if (!reverse) history.push(index);
      localNavigation = true;
      try {
        onPick(next);
        select(next);
      } finally {
        localNavigation = false;
      }
      // A chosen row is replaced by the next cell's list. Preserve a useful
      // keyboard target after forward and reverse navigation.
      if ((reverse || history.length) && !back.hidden) back.focus({ preventScroll: true });
      else (direction === "in" ? input : output).focus({ preventScroll: true });
    }
    function setFollow(value) {
      value = !!value;
      if (following === value) return;
      following = value;
      follow.setAttribute("aria-pressed", String(value));
      onFollow(value);
    }
    function choose(value) {
      if (direction === value) return;
      direction = value;
      render();
    }
    function render() {
      hovered = null;
      active = (direction === "in" ? incoming : outgoing)[index];
      const isInput = direction === "in";
      input.textContent = "Inputs " + incoming[index].size;
      output.textContent = "Outputs " + outgoing[index].size;
      input.setAttribute("aria-pressed", String(isInput));
      output.setAttribute("aria-pressed", String(!isInput));
      back.hidden = !history.length;
      const total = [...active.values()].reduce((a, b) => a + b, 0);
      prompt.hidden = !active.size;
      if (active.size) {
        const neurons = plural(active.size, "neuron");
        const verb = active.size === 1 ? "sends" : "send";
        const relationship = isInput
          ? neurons + " in this view " + verb + " signals to this neuron"
          : "This neuron sends signals to " + neurons + " in this view";
        summary.textContent =
          relationship +
          " through " +
          plural(total, "synapse") +
          " (contact " +
          (total === 1 ? "point)." : "points).");
      } else {
        summary.textContent = isInput
          ? "No incoming connections from the other neurons in this view were found."
          : "No outgoing connections to the other neurons in this view were found.";
      }
      list.setAttribute(
        "aria-label",
        isInput
          ? "Neurons sending signals here, most contacts first"
          : "Neurons receiving signals from here, most contacts first",
      );
      list.replaceChildren();
      const ordered = [...active].sort(
        (a, b) =>
          b[1] - a[1] ||
          String(meta[a[0]][0] || cells[a[0]].id).localeCompare(
            String(meta[b[0]][0] || cells[b[0]].id),
            undefined,
            { numeric: true },
          ),
      );
      for (const [other, n] of ordered) {
        const item = el("li", ""),
          row = button("cc-partner", ""),
          name = el("span", "cc-cell-name", idText(other));
        const layer = layerText(other),
          title = el("span", "cc-cell-title");
        title.append(name);
        if (layer) title.append(el("span", "cc-type", layer));
        if (meta[other][3]) row.title = layer + " · MICrONS cell type " + meta[other][3];
        row.dataset.cell = String(other);
        row.setAttribute("aria-label", "Select " + idText(other).toLowerCase() + ", " + plural(n, "synapse"));
        row.append(title, el("span", "cc-count", plural(n, "synapse")));
        item.append(row);
        list.append(item);
      }
      if (panel) panel.scrollTop = 0;
      paint();
    }
    follow.addEventListener("click", () => setFollow(!following));
    back.addEventListener("click", () => {
      if (history.length) navigate(history.pop(), true);
    });
    input.addEventListener("click", () => choose("in"));
    output.addEventListener("click", () => choose("out"));
    const rowAt = (e) => (e.target instanceof Element ? e.target.closest("button[data-cell]") : null);
    list.addEventListener("click", (e) => {
      const row = rowAt(e);
      if (row) navigate(Number(row.dataset.cell), false);
    });
    list.addEventListener("pointerover", (e) => {
      const row = rowAt(e);
      if (row && e.pointerType !== "touch") hover(Number(row.dataset.cell));
    });
    list.addEventListener("pointerleave", () => hover(null));
    list.addEventListener("focusin", (e) => {
      const row = rowAt(e);
      if (row) hover(Number(row.dataset.cell));
    });
    list.addEventListener("focusout", (e) => {
      if (!list.contains(e.relatedTarget)) hover(null);
    });
    function isVisible() {
      return (
        !!container.getClientRects().length && (!container.checkVisibility || container.checkVisibility())
      );
    }
    function draw({ ctx, projected, scale, width, height, light, selected, solo }) {
      if (!isVisible() || !projected.length || selected !== index) return false;
      const ink = direction === "in" ? (light ? "#006d78" : "#72f3ed") : light ? "#97305a" : "#ff93ba";
      const outline = light ? "#fff" : "#081119";
      ctx.save();
      const ring = (i, own) => {
        const p = projected[i];
        if (!p || p[3] <= 0) return;
        const radius = Math.max(4, cells[i].radius * scale * p[3] + 3.2);
        if (p[0] < -radius || p[0] > width + radius || p[1] < -radius || p[1] > height + radius) return;
        const strong = i === hovered || own;
        ctx.globalAlpha = strong ? 1 : 0.73;
        ctx.setLineDash(!own && direction === "in" ? [4, 2.4] : []);
        ctx.beginPath();
        ctx.arc(p[0], p[1], radius, 0, Math.PI * 2);
        ctx.strokeStyle = outline;
        ctx.lineWidth = strong ? 3.4 : 2.7;
        ctx.stroke();
        ctx.strokeStyle = own ? (light ? "#18212b" : "#fffae9") : ink;
        ctx.lineWidth = strong ? 1.8 : 1.1;
        ctx.stroke();
      };
      if (!solo) for (const partner of active.keys()) ring(partner, false);
      ring(index, true);
      ctx.restore();
      return true;
    }
    function reset() {
      history = [];
      direction = "in";
      setFollow(false);
      render();
    }
    render();
    return { select, reset, draw, isVisible, setFollow };
  }
  return { mount };
})();
