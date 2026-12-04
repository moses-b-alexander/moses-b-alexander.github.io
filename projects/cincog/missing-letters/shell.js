(() => {
  const page = new URL(location.href);
  const path = page.pathname.split("/").pop() || "index.html";
  const isResults = path === "cases.html";
  const appearanceControls = ["theme", "font"];
  let activePanel;

  function decorate(url) {
    url.searchParams.delete("route");
    for (const id of appearanceControls) {
      const value = document.getElementById(id).value;
      if (value === "system") url.searchParams.delete(id);
      else url.searchParams.set(id, value);
    }
    return url.href;
  }
  function carryAppearance(link) {
    const raw = link.getAttribute("href");
    if (!raw || raw.startsWith("#") || link.hasAttribute("download")) return;
    const dest = new URL(link.href);
    if (dest.origin !== location.origin || !dest.pathname.endsWith(".html") || new URL(".",dest).pathname !== new URL(".",location.href).pathname) return;
    const decorated = decorate(dest);
    if (link.href !== decorated) link.href = decorated;
  }
  function activatePanel(reason = "navigation") {
    if (!isResults) return;
    const destination = document.getElementById(location.hash.slice(1));
    const next = destination?.closest("[data-panel]") || document.getElementById("bench");
    if (next === activePanel && reason !== "restore") return;
    activePanel = next;
    for (const panel of document.querySelectorAll("[data-panel]")) panel.hidden = panel !== next;
    for (const link of document.querySelectorAll(".shell-bar [data-view]")) {
      if (link.dataset.view === next.id) link.setAttribute("aria-current","page");
      else link.removeAttribute("aria-current");
    }
    next.dispatchEvent(new CustomEvent("panelenter", {detail: {reason}}));
  }
  function syncAppearanceLinks() {
    const href = decorate(new URL(location.href));
    if (href !== location.href) {
      try { history.replaceState(history.state, "", href); } catch {}
    }
    document.querySelectorAll("a[href]").forEach(carryAppearance);
  }

  function setup() {
    // Older game links can specify an appearance. Apply it through the shared controls.
    for (const id of appearanceControls) {
      const control = document.getElementById(id);
      const requested = page.searchParams.get(id);
      if (requested && control.value !== requested &&
          Array.from(control.options).some(option => option.value === requested)) {
        control.value = requested;
        control.dispatchEvent(new Event("change"));
      }
    }
    for (const id of appearanceControls) {
      document.getElementById(id).addEventListener("change", syncAppearanceLinks);
    }
    const next = document.querySelector(".shell-next");
    if (isResults || path === "word-graphs.html") {next.textContent = "Methods and hardware"; next.href = "methods.html";}
    else if (path === "methods.html") {next.textContent = "Play the Kev pilot"; next.href = "index.html";}
    else {next.textContent = "Explore the results"; next.href = "cases.html#bench";}
    window.addEventListener("pageshow", event => setTimeout(() => {
      syncAppearanceLinks();
      if (event.persisted) activatePanel("restore");
    }, 0));
    window.addEventListener("storage", syncAppearanceLinks);
    syncAppearanceLinks();
    new MutationObserver(changes => {
      for (const {target} of changes) if (target.matches("a[href]")) carryAppearance(target);
    }).observe(document.body,{subtree:true,attributes:true,attributeFilter:["href"]});
    const navigation = performance.getEntriesByType("navigation")[0];
    activatePanel(navigation?.type === "reload" || navigation?.type === "back_forward" ? "restore" : "initial");
  }
  document.addEventListener("click",event => {
    const link = event.target.closest?.("a[href]");
    if (!link) return;
    carryAppearance(link);
    if (activePanel && link.dataset.view === activePanel.id && !event.ctrlKey &&
        !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) {
      activePanel.dispatchEvent(new CustomEvent("panelenter", {detail: {reason: "navigation"}}));
    }
  },true);
  window.addEventListener("hashchange", () => activatePanel());
  window.addEventListener("popstate", () => activatePanel());
  document.addEventListener("DOMContentLoaded",setup);
})();
