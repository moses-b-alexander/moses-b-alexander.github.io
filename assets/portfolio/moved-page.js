// Keep existing bookmarks, including scored rows and section links, on their new pages.
(() => {
  const canonical = document.querySelector('link[rel="canonical"]');
  const hash = location.hash;
  const atlasBookmark = /^#(?:atlas(?:$|-)|a2-)/.test(hash);
  const destination = new URL(atlasBookmark && canonical.dataset.atlas ? canonical.dataset.atlas : canonical.href, location.origin);
  destination.search = location.search;
  destination.hash = canonical.dataset.atlas && (hash === '#bench' || hash === '#atlas') ? '' : hash;
  location.replace(destination.href);
})();
