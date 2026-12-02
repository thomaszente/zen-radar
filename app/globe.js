/* ZEN RADAR — lightweight dotted globe (canvas, no libraries). Land mask: 2° grid from Natural Earth-derived data. */
(function () {
  const LAND_B64 = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHwAfvAAAAAAAAAAAAAAAAAAAAAAAAx37///+AAAAAGoABAAAAAAAAAAAAAIe8P///wAA8AAAAAA0AAAAAAAAAAAwADw////4AAIAAAAAAHAAAAAAAAAAALivwAf//wAAAAADAAP/wAHIAAAAAADsj38AH/+gAAAAAEAH///OAAAAgBgAAfw3/gB/+gAAAgAMHe///+/9gBAP/7/nbdrwD/+AAAH/Ag7H////////8H//////g8H/gAAAf/6//f////////Mf/////9H4D4A+AA+ev///////////AP/////4A0B4AAAD5/////////////Af1////gHgA4AAAP5///////////LwAHgD///gH0AAAAAG4/////////+AMAABAC///4D+AAAAGCx/////////4A4AAAAB////n/gAAAOCR/////////4A4AAAAAf///3/wAAAbH//////////9AgAAAAAP/////gAAADf//////////9AAAAAAAF////0YAAAB///////////8AAAAAAAD////8EAAAB///v///////5AAAAAAAD////+AAAAB/f5f///////wAAAAAAAD////gAAAAfxnwP///////jgAAAAAAD///+AAAAAPCb3///////+AAAAAAAAD///8AAAAAfCJf//////+ECAAAAAAAB///8AAAAAGDRf///////mMAAAAAAAA///8AAAAAH+Ai///////E8AAAAAAAAf//wAAAAAP/AA///////BgAAAAAAAAP//gAAAAAf/73///////gAAAAAAAAAD/AQAAAAAf//9/f/////gAAAAAAAAAF+AQAAAAB///+/n/////AAAAAAAAAAC+AAAAAAB///+fwH///+AAAAAAAAAAAeAwAAAAD////f/D///8gAAAAAAAAAAeGEAAAAD////v+B/j/AAAAAAAAAAAAPMAwAAAD////n+AfB+gAAAAAAAAAAAD8AAAAAD////34AeBfAgAAAAAAAAAAAPAAAAAH////3gAcAfAgAAAAAAAAAAADAAAAAD////6AAcAfgwAAAAAAAAAAABBwAAAD////8wAMATAIAAAAAAAAAAAAr/AAAB/////gAIASAAAAAAAAAAAAAAH/gAAA/////gACAAAIAAAAAAAAAAAAH/8AAAYH///AAAAsGAAAAAAAAAAAAAH/+AAAAB//+AAAAUOAAAAAAAAAAAAAP/+AAAAB//8AAAAc+gAAAAAAAAAAAAP//gAAAD//4AAAAMeBgAAAAAAAAAAAP//8AAAB//wAAAAGdCuAAAAAAAAAAAf///AAAA//wAAAACAAHgAAAAAAAAAAP///gAAA//wAAAAB4AHggAAAAAAAAAH///AAAAf/wAAAAACIDQIAAAAAAAAAH//+AAAAf/wAAAAAAAAAAAAAAAAAAAD//+AAAA//wgAAAAABxAAAAAAAAAAAD//8AAAA//wgAAAAAHxgBAAAAAAAAAA//8AAAA//zgAAAAAf/gAAAAAAAAAAAf/8AAAA//DgAAAAAf/gAAAAAAAAAAAf/8AAAAf/DAAAAAD//4CAAAAAAAAAAf/wAAAAf/DAAAAAH//4AAAAAAAAAAAf/AAAAAf+DAAAAAH//8AAAAAAAAAAAf/AAAAAP8AAAAAAH//+AAAAAAAAAAA/+AAAAAP8AAAAAAH//+AAAAAAAAAAA/8AAAAAH4AAAAAAD//+AAAAAAAAAAA/8AAAAAHwAAAAAADwf8AAAAAAAAAAA/gAAAAAAAAAAAAACAP4AAAAAAAAAAB/wAAAAAAAAAAAAAAAD4AEAAAAAAAAB+AAAAAAAAAAAAAAAAAAAGAAAAAAAAB6AAAAAAAAAAAAAAAAAwAMAAAAAAAAA8AAAAAAAAAAAAAAAAAQAYAAAAAAAAB4AAAAAAAAAAAAAAAAAAAwAAAAAAAAB4AAAAAAAAAAAAAAAAAAAAAAAAAAAABwAAAAAAAAAACAAAAAAAAAAAAAAAAADgAAAAAAAAAAAAAAAAAAAAAAAAAAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAAAAA8AAf/8d/AAAAAAAAAAAAkAAAAAAACP/+H//////AAAAAAAAAAA+AAAAIf////+////////AAAAAAAOMKPAAAB///////////////gAAAH/8D//8AAAH//////////////4AAAF/////8AAAP///////////////4AAIf/////gwBwf///////////////4AAAH//////AAD////////////////wAAA///////+f//////////////////A/wH///////////////////////////////////////////////////////////////////////////////////////", W = 180, H = 90;
  const bytes = Uint8Array.from(atob(LAND_B64), c => c.charCodeAt(0));
  const isLand = (r, c) => (bytes[(r * W + c) >> 3] >> (7 - ((r * W + c) & 7))) & 1;
  const pts = [];
  for (let r = 0; r < H; r++) { const lat = 89 - r * 2, step = Math.max(1, Math.round(1 / Math.max(.2, Math.cos(lat * Math.PI / 180))));
    for (let c = 0; c < W; c += step) if (isLand(r, c)) pts.push([lat * Math.PI / 180, (-179 + c * 2) * Math.PI / 180]); }
  const rad = d => d * Math.PI / 180;

  function Globe(canvas) {
    const ctx = canvas.getContext("2d"); let w = 0, h = 0, dpr = 1;
    const st = { lon: rad(97), lat: rad(28), tLon: rad(97), tLat: rad(28), markers: [], active: null, spin: true, t: 0 };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function size() { dpr = Math.min(2, devicePixelRatio || 1); const b = canvas.getBoundingClientRect(); w = b.width; h = b.height; canvas.width = w * dpr; canvas.height = h * dpr; }
    function proj(lat, lon, R, cx, cy) { // orthographic
      const cl = Math.cos(lat), x = cl * Math.sin(lon + st.lon), y = Math.sin(lat), z = cl * Math.cos(lon + st.lon);
      const y2 = y * Math.cos(st.lat) - z * Math.sin(st.lat), z2 = y * Math.sin(st.lat) + z * Math.cos(st.lat);
      return [cx + x * R, cy - y2 * R, z2];
    }
    function draw() {
      st.t += 1; if (!reduce) { st.lon += (st.tLon - st.lon) * .06; st.lat += (st.tLat - st.lat) * .06; if (st.spin) st.tLon += .0009; } else { st.lon = st.tLon; st.lat = st.tLat; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      const R = Math.min(h * .62, w * .42), cx = w - R * .92, cy = h * .62;
      // halo
      const g = ctx.createRadialGradient(cx, cy, R * .7, cx, cy, R * 1.5); g.addColorStop(0, "rgba(201,169,97,.10)"); g.addColorStop(1, "rgba(201,169,97,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.5, 0, 7); ctx.fill();
      const body = ctx.createRadialGradient(cx - R * .35, cy - R * .4, R * .1, cx, cy, R); body.addColorStop(0, "#141826"); body.addColorStop(1, "#07080d");
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(228,207,156,.16)"; ctx.lineWidth = 1; ctx.stroke();
      // graticule rings
      ctx.strokeStyle = "rgba(154,136,198,.08)";
      for (let la = -60; la <= 60; la += 30) { ctx.beginPath(); let first = true; for (let lo = -180; lo <= 180; lo += 6) { const [x, y, z] = proj(rad(la), rad(lo), R, cx, cy); if (z < 0) { first = true; continue; } first ? ctx.moveTo(x, y) : ctx.lineTo(x, y); first = false; } ctx.stroke(); }
      // land dots
      for (const [la, lo] of pts) { const [x, y, z] = proj(la, lo, R, cx, cy); if (z <= 0) continue; ctx.fillStyle = `rgba(214,205,186,${.12 + z * .5})`; ctx.fillRect(x - .8, y - .8, 1.6, 1.6); }
      // markers
      st.markers.forEach(m => { const [x, y, z] = proj(rad(m.lat), rad(m.lng), R, cx, cy); if (z <= 0) return; const on = m.id === st.active;
        if (on) { const p = (st.t % 90) / 90; ctx.strokeStyle = `rgba(228,207,156,${1 - p})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, 4 + p * 22, 0, 7); ctx.stroke(); }
        ctx.fillStyle = on ? "#f3dfa8" : "rgba(201,169,97,.75)"; ctx.beginPath(); ctx.arc(x, y, on ? 4 : 2.6, 0, 7); ctx.fill();
        if (on || w > 700) { ctx.font = (on ? "600 " : "") + "11px Inter, sans-serif"; ctx.fillStyle = on ? "#f3dfa8" : "rgba(236,235,230,.45)"; ctx.fillText(m.name, x + 8, y + 4); } });
      requestAnimationFrame(draw);
    }
    addEventListener("resize", size); size(); requestAnimationFrame(draw);
    return {
      setMarkers(m) { st.markers = m; },
      focus(m) { if (!m) return; st.active = m.id; st.spin = false; let tl = -rad(m.lng); while (tl - st.lon > Math.PI) tl -= 2 * Math.PI; while (st.lon - tl > Math.PI) tl += 2 * Math.PI; st.tLon = tl; st.tLat = rad(m.lat) * .85; setTimeout(() => st.spin = true, 2500); }
    };
  }
  window.ZRGlobe = Globe;
})();
