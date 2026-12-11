/* Image requests begin when the visitor opens the section. */
(() => {
  const scriptLocation = document.currentScript?.src || document.baseURI;
  const sourceGuide = "https://tutorial.microns-explorer.org/static-repositories.html";

  function sectionURL(nativeNm, rootId) {
    const source = "precomputed://https://storage.googleapis.com/iarpa_microns/minnie/minnie65/em";
    const state = {
      dimensions: { x: [8e-9, "m"], y: [8e-9, "m"], z: [40e-9, "m"] },
      position: nativeNm.map((n, k) => n / [8, 8, 40][k] + (k === 2 ? 0.5 : 0)),
      crossSectionScale: 4,
      layout: "xy",
      showAxisLines: false,
      layers: [
        {
          type: "image",
          source,
          name: "MICrONS EM",
          shader:
            "#uicontrol invlerp normalized(range=[110,145])\nvoid main() { emitGrayscale(normalized()); }",
        },
      ],
    };
    if (rootId) {
      state.layers.push({
        type: "segmentation",
        source: "precomputed://https://storage.googleapis.com/iarpa_microns/minnie/minnie65/seg_m1300",
        name: "Selected cell body · v1300",
        visible: false,
        segments: [String(rootId)],
        selectedAlpha: 0.3,
        notSelectedAlpha: 0,
      });
    }
    return "https://spelunker.cave-explorer.org/#!" + encodeURIComponent(JSON.stringify(state));
  }

  function mount(container, options = {}) {
    const rows = options.meta?.meta || options.meta || [];
    // The single-file viewer may run at a blob URL without any relative base.
    const assetURL = (name) => {
      const base = options.base ? new URL(options.base, document.baseURI) : new URL("em/", scriptLocation);
      return new URL(name, base).href;
    };
    const details = document.createElement("section");
    details.className = "cohort-em";
    details.innerHTML = `
      <figure hidden>
        <div class="cohort-em-frame">
          <img width="256" height="256" decoding="async" alt="">
          <span class="cohort-em-scale" aria-label="Scale bar, 5 micrometers">5 µm</span>
        </div>
        <figcaption></figcaption>
        <a class="cohort-em-source" target="_blank" rel="noopener noreferrer"></a>
        <small>Electron microscopy by the <a href="https://www.microns-explorer.org/" target="_blank" rel="noopener noreferrer">MICrONS Consortium</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></small>
      </figure>
      <p class="cohort-em-status" role="status" hidden></p>`;
    container.replaceChildren(details);
    const figure = details.querySelector("figure");
    const status = details.querySelector(".cohort-em-status");
    const link = figure.querySelector(".cohort-em-source");
    const frame = figure.querySelector(".cohort-em-frame");
    const caption = figure.querySelector("figcaption");
    let index = 0,
      generation = 0,
      displayed = "",
      loading = "",
      active = false,
      pendingManifest;
    const manifest = () => {
      if (options.manifest) return Promise.resolve(options.manifest);
      if (options.getImageUrl) return Promise.resolve(null);
      if (!pendingManifest) {
        pendingManifest = fetch(assetURL("manifest.json"))
          .then((response) => {
            if (!response.ok) throw Error("Image index unavailable");
            return response.json();
          })
          .catch((error) => {
            pendingManifest = undefined;
            throw error;
          });
      }
      return pendingManifest;
    };
    function selectedID() {
      const row = rows[index];
      return row && String(Array.isArray(row) ? row[0] : (row.nucleusId ?? row.nucleus_id ?? ""));
    }
    function feedback(message = "") {
      status.textContent = message;
      status.hidden = !message;
    }
    async function show() {
      const id = selectedID();
      if (!id || !active || displayed === id || loading === id) return;
      loading = id;
      const token = ++generation;
      const live = () => token === generation && active;
      figure.hidden = true;
      feedback("Loading microscope image…");
      try {
        const catalog = await manifest();
        if (!live()) return;
        const entry = catalog?.nuclei?.[id];
        if (catalog && !entry) throw Error("Unknown cell");
        const src = options.getImageUrl ? await options.getImageUrl(id) : assetURL(entry.file);
        if (!live()) return;
        if (!src) throw Error("Image unavailable");
        const image = new Image(256, 256);
        image.decoding = "async";
        image.title = "20.48 micrometers across · 80 nanometers per pixel";
        image.alt = "Electron micrograph through the cell body of MICrONS neuron " + id;
        await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = reject;
          image.src = src;
        });
        if (!live()) return;
        frame.querySelector("img").replaceWith(image);
        caption.textContent =
          "Neuron " + id + "’s cell body is at the center of this thin slice of mouse brain tissue.";
        const url =
          options.getSourceUrl?.(id) || (entry ? sectionURL(entry.nativeNm, entry.rootId) : sourceGuide);
        link.href = url;
        link.textContent =
          entry || options.getSourceUrl ? "Open full microscope view" : "Explore MICrONS microscope images";
        link.setAttribute("aria-label", link.textContent + " (opens in a new tab)");
        displayed = id;
        feedback();
        figure.hidden = false;
      } catch {
        if (live()) feedback("The microscope image could not load. Reopen this tab to try again.");
      } finally {
        if (token === generation) loading = "";
      }
    }
    function activate() {
      active = true;
      show();
    }
    function deactivate() {
      active = false;
      generation++;
      loading = "";
    }
    function select(nextIndex) {
      if (!Number.isInteger(nextIndex) || nextIndex < 0 || !rows[nextIndex]) return;
      if (nextIndex !== index) {
        index = nextIndex;
        loading = "";
        generation++;
        figure.hidden = true;
        displayed = "";
        feedback();
      }
      if (active) show();
    }
    return { select, activate, deactivate };
  }
  window.cohortEM = { mount, sectionURL };
})();
