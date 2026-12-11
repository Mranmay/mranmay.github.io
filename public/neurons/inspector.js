(() => {
  "use strict";
  const root = document.documentElement;
  const toggle = document.getElementById("inspector-toggle");
  const template = document.getElementById("inspector-template");
  if (root.hasAttribute("data-embed") || location.hash.includes("embed")) {
    root.setAttribute("data-embed", "");
    toggle.remove();
    template.remove();
    return;
  }
  document.getElementById("workbench").prepend(template.content.cloneNode(true));
  template.remove();
  const inspector = document.getElementById("inspector");
  const grow = document.getElementById("inspector-grow");
  const closeButton = document.getElementById("inspector-close");
  const tabs = [...inspector.querySelectorAll("[role=tab]")];
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute("aria-controls")));
  const themeButton = document.getElementById("theme-toggle");
  function setTheme(light) {
    root.dataset.theme = light ? "light" : "dark";
    themeButton.setAttribute("aria-pressed", String(light));
    const label = light ? "Switch to dark theme" : "Switch to light theme";
    themeButton.setAttribute("aria-label", label);
    themeButton.title = label;
    window.dispatchEvent(new CustomEvent("cohort:themechange", { detail: { light } }));
  }
  setTheme(root.dataset.theme === "light");
  themeButton.hidden = false;
  themeButton.addEventListener("click", () => {
    setTheme(root.dataset.theme !== "light");
    try { localStorage.setItem("theme", root.dataset.theme); } catch {}
  });
  window.addEventListener("storage", (event) => {
    if (event.key === "theme" || event.key === null) {
      setTheme(event.newValue === "light");
    }
  });
  let active = null;
  let last = "connections";
  function announce(key) {
    document.dispatchEvent(new CustomEvent("cohort:tab", { bubbles: true, detail: { key } }));
  }
  function open(key = last, moveFocus = false) {
    const index = tabs.findIndex((tab) => tab.dataset.section === key);
    if (index < 0) return;
    document.querySelectorAll(".controls[open]").forEach((details) => {
      details.open = false;
    });
    root.setAttribute("data-inspector-open", "");
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-label", "Hide cell details");
    inspector.hidden = false;
    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-selected", String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    const changed = active !== key;
    active = last = key;
    if (moveFocus) tabs[index].focus({ preventScroll: true });
    if (changed) {
      inspector.scrollTop = 0;
      panels[index].scrollTop = 0;
      announce(active);
    }
  }
  function close(moveFocus = false) {
    if (active === null) return;
    active = null;
    inspector.hidden = true;
    root.removeAttribute("data-inspector-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Show cell details");
    if (moveFocus) toggle.focus({ preventScroll: true });
    announce(null);
  }
  toggle.addEventListener("click", () => (active === null ? open(last, true) : close(true)));
  closeButton.addEventListener("click", () => close(true));
  grow.addEventListener("click", () => {
    const enlarged = root.toggleAttribute("data-inspector-enlarged");
    grow.setAttribute("aria-pressed", String(enlarged));
    const label = enlarged ? "Reduce cell details" : "Enlarge cell details";
    grow.setAttribute("aria-label", label);
    grow.title = label;
  });
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => open(tab.dataset.section));
    tab.addEventListener("keydown", (event) => {
      let i;
      switch (event.key) {
        case "ArrowRight":
          i = (index + 1) % tabs.length;
          break;
        case "ArrowLeft":
          i = (index + tabs.length - 1) % tabs.length;
          break;
        case "Home":
          i = 0;
          break;
        case "End":
          i = tabs.length - 1;
          break;
        default:
          return;
      }
      event.preventDefault();
      open(tabs[i].dataset.section, true);
    });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const options = document.querySelector(".controls[open]");
    if (options) {
      event.preventDefault();
      options.open = false;
      options.querySelector("summary").focus();
    } else if (active !== null) {
      event.preventDefault();
      close(true);
    }
  });
  const selection = document.getElementById("identity");
  const title = document.getElementById("inspector-identity");
  const type = document.getElementById("inspector-type");
  const showIdentity = () => {
    const [name, ...description] = selection.textContent.split(" · ");
    if (name && title.textContent !== name) {
      inspector.scrollTop = 0;
      const panel = panels.find((item) => !item.hidden);
      if (panel) panel.scrollTop = 0;
    }
    title.textContent = name || "Selected neuron";
    type.textContent = description.join(" · ");
  };
  new MutationObserver(showIdentity).observe(selection, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  showIdentity();
  window.cohortInspector = Object.freeze({
    open,
    close,
    get active() {
      return active;
    },
  });
  announce(null);
})();
