(() => {
  let activePanel;

  function activatePanel(reason = "navigation") {
    const destination = document.getElementById(location.hash.slice(1));
    const next = destination?.closest("[data-panel]") || document.getElementById("bench");
    if (next === activePanel && reason !== "restore") return;
    activePanel = next;
    for (const panel of document.querySelectorAll("[data-panel]")) panel.hidden = panel !== next;
    for (const link of document.querySelectorAll(".shell-bar [data-view]")) {
      if (link.dataset.view === next.id) link.setAttribute("aria-current","page");
      else link.removeAttribute("aria-current");
    }
    const onward = document.querySelector(".shell-next");
    const nextLink = document.querySelector('.shell-bar [aria-current="page"]').nextElementSibling;
    onward.textContent = nextLink.textContent;
    onward.href = nextLink.href;
    next.dispatchEvent(new CustomEvent("panelenter", {detail: {reason}}));
  }

  function setup() {
    window.addEventListener("pageshow", event => {
      if (event.persisted) setTimeout(() => activatePanel("restore"), 0);
    });
    const navigation = performance.getEntriesByType("navigation")[0];
    activatePanel(navigation?.type === "reload" || navigation?.type === "back_forward" ? "restore" : "initial");
  }
  document.addEventListener("click",event => {
    const link = event.target.closest?.("a[href]");
    if (!link) return;
    if (activePanel && link.dataset.view === activePanel.id && !event.ctrlKey &&
        !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) {
      activePanel.dispatchEvent(new CustomEvent("panelenter", {detail: {reason: "navigation"}}));
    }
  },true);
  window.addEventListener("hashchange", () => activatePanel());
  window.addEventListener("popstate", () => activatePanel());
  document.addEventListener("DOMContentLoaded",setup);
})();
