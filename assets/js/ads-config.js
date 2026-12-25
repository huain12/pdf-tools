/* NumberPick central Adsterra configuration.
   Real existing publisher codes reused from huain12 sites.
   10 banner slots per page + 1 Popunder + 1 Social Bar (separate).
   Each banner loads inside its own isolated iframe (srcdoc) so the
   global atOptions of one slot cannot collide with another slot that
   reuses the same size key. Lower slots lazy-load on scroll into view. */
window.ADS_CONFIG = {
  enabled: true,
  popunder: { enabled: true, src: "https://abscloud.org/1/fd4664c3eddba4a34bbea98b428331d5" },
  socialBar: { enabled: true, src: "https://bauval.org/14/88e8881042755d8248bdf68f71172ccb" },
  keys: {
    "728x90":  { key: "6755d3ffc65410494851128eed08e20b", width: 728, height: 90 },
    "300x250": { key: "be7ffe4332e1e87ba5976d1004d75a06", width: 300, height: 250 },
    "468x60":  { key: "73de99ec7568f3a08118aeb1ed71efd3", width: 468, height: 60 },
    "320x50":  { key: "d90710f9bdbdefa067ce5533aef09953", width: 320, height: 50 },
    "160x600": { key: "3e3b26fb7e9cc0a75297592d825a96c0", width: 160, height: 600 }
  },
  /* slot number -> desktop size; mobile swaps wide banners for 320x50 */
  slots: {
    1: "728x90", 2: "320x50", 3: "300x250", 4: "468x60", 5: "300x250",
    6: "728x90", 7: "320x50", 8: "300x250", 9: "468x60", 10: "728x90"
  },
  slotEnabled: {1:true,2:true,3:true,4:true,5:true,6:true,7:true,8:true,9:true,10:true}
};
(function () {
  var cfg = window.ADS_CONFIG;
  if (!cfg.enabled) return;
  function sizeFor(slot) {
    var s = cfg.slots[slot] || "300x250";
    if (window.innerWidth < 760 && (s === "728x90" || s === "468x60")) s = "320x50";
    return cfg.keys[s];
  }
  function loadSlot(el) {
    if (el.dataset.loaded) return;
    el.dataset.loaded = "1";
    var slot = el.getAttribute("data-ad-slot");
    if (!cfg.slotEnabled[slot]) { el.style.display = "none"; return; }
    var a = sizeFor(slot);
    el.style.minHeight = (a.height + 18) + "px";
    var f = document.createElement("iframe");
    f.width = a.width; f.height = a.height;
    f.style.cssText = "border:0;max-width:100%;display:block;margin:0 auto";
    f.setAttribute("scrolling", "no");
    f.title = "Advertisement";
    f.srcdoc = "<!DOCTYPE html><html><head><meta charset='utf-8'><style>body{margin:0;text-align:center}</style></head><body>" +
      "<script>atOptions={'key':'" + a.key + "','format':'iframe','height':" + a.height + ",'width':" + a.width + ",'params':{}};<\/script>" +
      "<script src='https://www.highperformanceformat.com/" + a.key + "/invoke.js'><\/script></body></html>";
    el.appendChild(f);
  }
  function init() {
    var slots = document.querySelectorAll(".ad-slot[data-ad-slot]");
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) { loadSlot(e.target); io.unobserve(e.target); } });
      }, { rootMargin: "300px" });
      slots.forEach(function (el, i) { if (i < 2) loadSlot(el); else io.observe(el); });
    } else { slots.forEach(loadSlot); }
    if (cfg.popunder.enabled) {
      var p = document.createElement("script");
      p.setAttribute("data-cfasync", "false"); p.src = cfg.popunder.src;
      document.body.appendChild(p);
    }
    if (cfg.socialBar.enabled) {
      var s = document.createElement("script");
      s.setAttribute("data-cfasync", "false"); s.src = cfg.socialBar.src;
      document.body.appendChild(s);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
