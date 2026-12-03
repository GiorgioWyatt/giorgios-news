// Giorgio's News: tabs for Weather, Did You Know and the Daily Rundown.
// Relies on helpers from the main page script: el(), safeUrl(), and the #overlay / #report elements.
(function () {
  const PLACE = { name: "Chandler's Ford", county: "Hampshire", lat: 50.984, lon: -1.385 };
  const TAB_KEY = "gn-tab";
  const ICONS = {
    news: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="15" height="16" rx="1"/><path d="M18 8h3v10a2 2 0 0 1-2 2H5"/><path d="M6 8h9M6 12h9M6 16h6"/></svg>',
    weather: '<svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="3"/><path d="M8 2v1.5M2 8h1.5M3.8 3.8l1 1M12.2 3.8l-1 1"/><path d="M7 19h10a4 4 0 0 0 0-8 5 5 0 0 0-9.6 1.5A3.3 3.3 0 0 0 7 19z"/></svg>',
    facts: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>',
    rundown: '<svg viewBox="0 0 24 24"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1"/><rect x="17" y="14" width="4" height="6" rx="1"/></svg>'
  };

  // ── Tab switching ─────────────────────────────────────────────
  const newsParts = [document.querySelector("nav.rail"), document.getElementById("front"), document.querySelector(".foot")];
  const picker = document.getElementById("editionPick");
  const sheet = document.querySelector("body > .sheet");
  const views = {};
  ["weather", "facts", "rundown"].forEach(k => {
    const v = el("section", "view"); v.id = "view-" + k; v.hidden = true; sheet.append(v); views[k] = v;
  });
  const bar = el("nav", "tabbar"); bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "Sections of the app");
  const tabs = {};
  [["news", "News"], ["weather", "Weather"], ["facts", "Did You Know"], ["rundown", "Rundown"]].forEach(([k, label]) => {
    const b = el("button", "tab"); b.type = "button"; b.setAttribute("role", "tab");
    b.innerHTML = ICONS[k]; b.append(el("span", null, label));
    b.onclick = () => showTab(k, true);
    bar.append(b); tabs[k] = b;
  });
  document.body.append(bar);
  const loaded = {};
  function showTab(k, user) {
    Object.entries(tabs).forEach(([n, b]) => b.setAttribute("aria-selected", n === k));
    newsParts.forEach(p => { if (p) p.hidden = k !== "news"; });
    if (picker) picker.closest("label").hidden = k !== "news";
    Object.entries(views).forEach(([n, v]) => v.hidden = n !== k);
    try { localStorage.setItem(TAB_KEY, k); } catch (e) {}
    if (user) window.scrollTo({ top: 0 });
    if (k === "weather") loadWeather(!user && loaded.weather);
    if (k === "facts" && !loaded.facts) loadFacts();
    if (k === "rundown" && !loaded.rundown) loadRundown();
  }
  let start = "news";
  try { start = localStorage.getItem(TAB_KEY) || "news"; } catch (e) {}
  if (location.hash.startsWith("#fact-")) start = "facts";
  showTab(tabs[start] ? start : "news", false);

  function head(title, sub) {
    const h = el("div", "view-head"); h.append(el("h2", null, title));
    const p = el("p", null, sub || ""); h.append(p); return { h, p };
  }

  // ── Weather (Met Office UK model via Open-Meteo) ─────────────
  const WX = {
    0: ["Clear", "sun"], 1: ["Mostly clear", "sun"], 2: ["Partly cloudy", "part"], 3: ["Overcast", "cloud"],
    45: ["Fog", "fog"], 48: ["Freezing fog", "fog"], 51: ["Light drizzle", "drizzle"], 53: ["Drizzle", "drizzle"], 55: ["Heavy drizzle", "drizzle"],
    56: ["Freezing drizzle", "drizzle"], 57: ["Freezing drizzle", "drizzle"], 61: ["Light rain", "rain"], 63: ["Rain", "rain"], 65: ["Heavy rain", "rain"],
    66: ["Freezing rain", "rain"], 67: ["Freezing rain", "rain"], 71: ["Light snow", "snow"], 73: ["Snow", "snow"], 75: ["Heavy snow", "snow"], 77: ["Snow grains", "snow"],
    80: ["Light showers", "showers"], 81: ["Showers", "showers"], 82: ["Heavy showers", "showers"], 85: ["Snow showers", "snow"], 86: ["Heavy snow showers", "snow"],
    95: ["Thunderstorm", "thunder"], 96: ["Thunderstorm with hail", "thunder"], 99: ["Thunderstorm with hail", "thunder"]
  };
  const SUN = "#c8952c", RAIN = "var(--rain)";
  const cloudPath = '<path d="M14 40h22a8 8 0 0 0 0-16 11 11 0 0 0-21 3 6.5 6.5 0 0 0-1 13z" fill="var(--mount)" stroke="var(--ink)" stroke-width="2.2" stroke-linejoin="round"/>';
  function sunSvg(cx, cy, r) {
    let rays = ""; for (let a = 0; a < 360; a += 45) { const t = a * Math.PI / 180; rays += `<line x1="${cx + Math.cos(t) * (r + 3)}" y1="${cy + Math.sin(t) * (r + 3)}" x2="${cx + Math.cos(t) * (r + 7)}" y2="${cy + Math.sin(t) * (r + 7)}"/>`; }
    return `<g stroke="${SUN}" stroke-width="2.2" stroke-linecap="round">${rays}</g><circle cx="${cx}" cy="${cy}" r="${r}" fill="${SUN}" stroke="var(--ink)" stroke-width="1.5"/>`;
  }
  const moonSvg = (cx, cy) => `<path d="M${cx + 4} ${cy - 10}a10 10 0 1 0 8 14 8 8 0 0 1-8-14z" fill="#e8d9a8" stroke="var(--ink)" stroke-width="1.6"/>`;
  function icon(code, isDay) {
    const kind = (WX[code] || ["", "cloud"])[1];
    let s = "";
    const drops = n => Array.from({ length: n }, (_, i) => `<line x1="${18 + i * 7}" y1="43" x2="${15 + i * 7}" y2="50" stroke="${RAIN}" stroke-width="2.4" stroke-linecap="round"/>`).join("");
    if (kind === "sun") s = isDay ? sunSvg(24, 24, 9) : moonSvg(24, 24);
    else if (kind === "part") s = (isDay ? sunSvg(18, 18, 7) : moonSvg(18, 18)) + cloudPath;
    else if (kind === "cloud") s = cloudPath;
    else if (kind === "fog") s = cloudPath.replace('fill="var(--mount)"', 'fill="var(--paper-deep)"') + '<g stroke="var(--ink-soft)" stroke-width="2" stroke-linecap="round"><line x1="10" y1="45" x2="38" y2="45"/><line x1="14" y1="50" x2="34" y2="50"/></g>';
    else if (kind === "drizzle") s = cloudPath + drops(2);
    else if (kind === "rain") s = cloudPath + drops(3);
    else if (kind === "showers") s = (isDay ? sunSvg(17, 17, 6) : "") + cloudPath + drops(2);
    else if (kind === "snow") s = cloudPath + '<g fill="var(--ink)"><circle cx="18" cy="46" r="1.8"/><circle cx="25" cy="49" r="1.8"/><circle cx="32" cy="46" r="1.8"/></g>';
    else if (kind === "thunder") s = cloudPath + `<path d="M24 40l-4 7h5l-3 6" fill="none" stroke="${SUN}" stroke-width="2.4" stroke-linejoin="round"/>`;
    return `<svg class="ic" viewBox="0 0 48 54" aria-hidden="true">${s}</svg>`;
  }
  const arrow = dir => `<svg viewBox="0 0 16 16" aria-hidden="true" style="transform:rotate(${(dir + 180) % 360}deg)"><path d="M8 2v12M8 2l-4 4M8 2l4 4" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const compass = d => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(d / 45) % 8];
  const hh = t => t.slice(11, 13) + ":00";
  let wxAt = 0;
  async function loadWeather(onlyIfStale) {
    if (onlyIfStale && Date.now() - wxAt < 15 * 60 * 1000) return;
    const v = views.weather;
    const { h, p } = head("The Weather", `${PLACE.name}, ${PLACE.county}`);
    if (!loaded.weather) { v.replaceChildren(h); p.textContent = "Fetching the latest Met Office forecast…"; }
    const url = "https://api.open-meteo.com/v1/forecast?latitude=" + PLACE.lat + "&longitude=" + PLACE.lon +
      "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day" +
      "&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day" +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset" +
      "&wind_speed_unit=mph&timezone=Europe%2FLondon&forecast_days=7&models=ukmo_seamless";
    let d;
    try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); d = await r.json(); }
    catch (e) {
      if (!loaded.weather) { p.textContent = "The forecast couldn't be loaded. Check your connection and open this tab again."; }
      return;
    }
    loaded.weather = true; wxAt = Date.now();
    const c = d.current;
    p.textContent = `${PLACE.name}, ${PLACE.county} · updated ${c.time.slice(11, 16)}`;
    const now = el("div", "wx-now");
    const big = el("div", "big"); big.innerHTML = icon(c.weather_code, c.is_day); big.append(Math.round(c.temperature_2m) + "°");
    const right = el("div");
    right.append(el("div", "cond", (WX[c.weather_code] || ["Cloudy"])[0]),
      el("div", "meta", `Feels like ${Math.round(c.apparent_temperature)}° · Wind ${Math.round(c.wind_speed_10m)} mph ${compass(c.wind_direction_10m)}, gusts ${Math.round(c.wind_gusts_10m)} mph`),
      el("div", "meta", `Today: high ${Math.round(d.daily.temperature_2m_max[0])}°, low ${Math.round(d.daily.temperature_2m_min[0])}° · Sunrise ${d.daily.sunrise[0].slice(11)} · Sunset ${d.daily.sunset[0].slice(11)}`));
    now.append(big, right);

    // Hour by hour, from this hour for the next 48 hours.
    const H = d.hourly;
    const startIdx = Math.max(0, H.time.findIndex(t => t.slice(0, 13) === c.time.slice(0, 13)));
    const scroll = el("div", "wx-scroll"); const strip = el("div", "wx-strip");
    const legend = el("div", "wx-legend");
    ["Time", "", "Temp", "Rain", "mm", "Wind mph", "Gust"].forEach(t => legend.append(el("div", null, t)));
    strip.append(legend);
    const dayName = t => new Date(t + ":00").toLocaleDateString("en-GB", { weekday: "short" });
    for (let i = startIdx; i < Math.min(H.time.length, startIdx + 48); i++) {
      const col = el("div", "wx-hour" + (i > startIdx && H.time[i].endsWith("T00:00") ? " newday" : ""));
      const t = el("div", "t", i === startIdx ? "Now" : hh(H.time[i]));
      if (i === startIdx || H.time[i].endsWith("T00:00")) t.append(el("small", null, dayName(H.time[i])));
      const ic = el("div"); ic.innerHTML = icon(H.weather_code[i], H.is_day[i]);
      const w = el("div", "wind"); w.innerHTML = arrow(H.wind_direction_10m[i]); w.append(String(Math.round(H.wind_speed_10m[i])));
      col.append(t, ic, el("div", "temp", Math.round(H.temperature_2m[i]) + "°"),
        el("div", "pp", (H.precipitation_probability[i] ?? 0) + "%"),
        el("div", "mm", (H.precipitation[i] ?? 0).toFixed(1)),
        w, el("div", "gust", "g " + Math.round(H.wind_gusts_10m[i])));
      col.title = `${hh(H.time[i])}: ${(WX[H.weather_code[i]] || ["Cloudy"])[0]}`;
      strip.append(col);
    }
    scroll.append(strip);

    // The week ahead.
    const D = d.daily; const tbl = el("table", "wx-week"); const tb = el("tbody");
    D.time.forEach((day, i) => {
      const tr = el("tr", "wx-day");
      const dt = new Date(day + "T12:00:00");
      const dn = el("td", "d", i === 0 ? "Today" : dt.toLocaleDateString("en-GB", { weekday: "long" }));
      dn.append(el("small", null, dt.toLocaleDateString("en-GB", { day: "numeric", month: "short" })));
      const ic = el("td"); ic.innerHTML = icon(D.weather_code[i], 1);
      const temps = el("td"); temps.append(el("span", "hi", Math.round(D.temperature_2m_max[i]) + "°"), " ", el("span", "lo", Math.round(D.temperature_2m_min[i]) + "°"));
      const rain = el("td", "rain", (D.precipitation_probability_max[i] ?? 0) + "%");
      rain.title = (D.precipitation_sum[i] ?? 0).toFixed(1) + " mm";
      const wind = el("td"); const wd = el("div", "wind"); wd.innerHTML = arrow(D.wind_direction_10m_dominant[i]); wd.append(`${Math.round(D.wind_speed_10m_max[i])} mph`); wind.append(wd);
      tr.append(dn, ic, temps, rain, wind, el("td", "desc", (WX[D.weather_code[i]] || ["Cloudy"])[0]));
      tb.append(tr);
    });
    tbl.append(tb);
    v.replaceChildren(h, now, el("h3", "wx-section", "Hour by hour"), el("p", "wx-hint", "Swipe sideways to see the rest of today and tomorrow."), scroll,
      el("h3", "wx-section", "The week ahead"), tbl,
      el("p", "wx-credit", "Forecast from the Met Office UK models, delivered by Open-Meteo. Rain shows the chance of rain; mm is the expected amount."));
  }

  // ── Did You Know (30 facts a day) ─────────────────────────────
  let factsDay = null;
  async function loadFacts() {
    const v = views.facts;
    const { h, p } = head("Did You Know?", "");
    v.replaceChildren(h);
    try {
      const r = await fetch("facts/today.json", { cache: "no-cache" }); if (!r.ok) throw new Error(r.status);
      factsDay = await r.json();
    } catch (e) { p.textContent = "Today's facts couldn't be loaded. Check your connection and try again."; return; }
    loaded.facts = true;
    const day = new Date(factsDay.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
    p.textContent = `${(factsDay.facts || []).length} things worth knowing for ${day}. Tap any one for the full story.`;
    const list = el("div", "facts");
    (factsDay.facts || []).forEach((f, i) => {
      const a = el("article", "fact"); a.tabIndex = 0;
      a.append(el("div", "n", String(i + 1)), el("div", "cat", f.category || "Curiosity"), el("h3", null, f.title || ""), el("p", null, f.fact || ""));
      const open = () => { location.hash = "fact-" + f.id; };
      a.onclick = open; a.onkeydown = e => { if (e.key === "Enter") open(); };
      list.append(a);
    });
    v.append(list);
    if (location.hash.startsWith("#fact-")) window.dispatchEvent(new HashChangeEvent("hashchange"));
  }
  // Called by the main page's report view for "#fact-<id>" links; fills the report and returns true.
  window.gnFactReport = function (id, r) {
    const f = factsDay && (factsDay.facts || []).find(x => x.id === id);
    if (!f) { if (!loaded.facts) loadFacts(); return false; }
    const k = el("div", "kicker"); k.append(el("span", null, "Did You Know · " + (f.category || "Curiosity")));
    const hd = el("h2", "hl", f.title || ""); hd.id = "repHed";
    r.append(k, hd, el("p", "fact-lede", f.fact || ""));
    (f.sections || []).forEach(sec => {
      if (sec.heading) r.append(el("h3", "fact-sub", sec.heading));
      (sec.paragraphs || []).forEach(t => r.append(el("p", null, t)));
    });
    if (f.sources && f.sources.length) {
      const src = el("p", "sources"); src.append("Sources: ");
      f.sources.forEach((x, n) => {
        const u = safeUrl(x.url);
        if (u) { const l = el("a", null, x.name || "link"); l.href = u; l.target = "_blank"; l.rel = "noopener"; src.append(l); } else src.append(x.name || "");
        if (n < f.sources.length - 1) src.append(" · ");
      });
      r.append(src);
    }
    return true;
  };

  // ── Daily Rundown (spoken on the device) ──────────────────────
  let rd = null, queue = [], pos = 0, speaking = false, rate = 1;
  const synth = window.speechSynthesis;
  function pickVoice() {
    const vs = synth ? synth.getVoices() : [];
    const pref = ["Daniel", "Arthur", "Serena", "Martha", "Kate", "Oliver", "Google UK English Male", "Google UK English Female", "Microsoft Ryan", "Microsoft Sonia", "Microsoft George", "Microsoft Libby"];
    for (const n of pref) { const v = vs.find(x => x.name.includes(n) && x.lang.startsWith("en")); if (v) return v; }
    return vs.find(x => x.lang === "en-GB") || vs.find(x => x.lang.startsWith("en")) || null;
  }
  async function loadRundown() {
    const v = views.rundown;
    const { h, p } = head("The Daily Rundown", "");
    v.replaceChildren(h);
    try { const r = await fetch("rundown/latest.json", { cache: "no-cache" }); if (!r.ok) throw new Error(r.status); rd = await r.json(); }
    catch (e) { p.textContent = "The rundown couldn't be loaded. Check your connection and try again."; return; }
    loaded.rundown = true;
    const words = (rd.paragraphs || []).join(" ").split(/\s+/).length;
    p.textContent = `${rd.title || ""} · about ${Math.max(1, Math.round(words / 160))} minute${words > 240 ? "s" : ""} · written ${rd.writtenAt ? new Date(rd.writtenAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : ""}`;
    const player = el("div", "rd-player");
    const play = el("button", "rd-play"); play.type = "button"; play.setAttribute("aria-label", "Play the rundown");
    const status = el("p", "rd-status", synth ? "Tap to listen" : "Listening isn't supported on this device, but you can read it below.");
    const barEl = el("div", "rd-bar"); const fill = el("span"); barEl.append(fill);
    const controls = el("div", "rd-controls");
    const stop = el("button", "rd-btn", "Start again"); stop.type = "button";
    const speeds = [1, 1.15, 1.3].map(s => { const b = el("button", "rd-btn", s + "×"); b.type = "button"; b.setAttribute("aria-pressed", s === rate); b.onclick = () => { rate = s; speeds.forEach(x => x.setAttribute("aria-pressed", x === b)); if (speaking) { synth.cancel(); speakFrom(pos); } }; return b; });
    controls.append(stop, ...speeds);
    player.append(play, status, barEl, controls);
    const text = el("div", "rd-text");
    const paras = [];
    (rd.paragraphs || []).forEach(t => { const pp = el("p", null, t); paras.push(pp); text.append(pp); });
    queue = rd.paragraphs || [];
    const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
    play.innerHTML = PLAY;

    // Recorded audio (preferred): keeps playing with the screen locked or in other apps,
    // and shows on the lock screen like a podcast.
    const audioUrl = typeof rd.audio === "string" && /^rundown\/[A-Za-z0-9._-]+\.mp3(\?v=\d+)?$/.test(rd.audio) ? rd.audio : null;
    if (audioUrl) {
      const au = new Audio(); au.preload = "auto"; au.setAttribute("playsinline", ""); au.src = audioUrl;
      status.textContent = "Tap to listen. It keeps playing with your screen locked.";
      const timeEl = el("span", "rd-time", "");
      status.after(timeEl);
      // Paragraph highlighting by share of words spoken.
      const counts = queue.map(t => t.split(/\s+/).length); const total = counts.reduce((a, b) => a + b, 0) || 1;
      const bounds = []; counts.reduce((acc, c) => { bounds.push((acc + c) / total); return acc + c; }, 0);
      const fmt = s => isFinite(s) ? Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0") : "0:00";
      let lastIdx = -1;
      function paintA() {
        play.innerHTML = au.paused ? PLAY : PAUSE;
        const known = isFinite(au.duration) && au.duration > 0;
        const frac = known ? au.currentTime / au.duration : 0;
        fill.style.width = Math.round(frac * 100) + "%";
        timeEl.textContent = known ? `${fmt(au.currentTime)} / ${fmt(au.duration)}` : (au.currentTime ? fmt(au.currentTime) : "");
        const idx = au.paused && au.currentTime === 0 ? -1 : bounds.findIndex(b => frac <= b);
        if (idx !== lastIdx) { paras.forEach((pp, i) => pp.classList.toggle("speaking", i === idx)); if (idx >= 0 && !au.paused) paras[idx].scrollIntoView({ block: "center", behavior: "smooth" }); lastIdx = idx; }
      }
      ["timeupdate", "play", "pause", "loadedmetadata"].forEach(ev => au.addEventListener(ev, paintA));
      au.addEventListener("ended", () => { status.textContent = "That's the rundown. Tap to hear it again."; au.currentTime = 0; paintA(); });
      au.addEventListener("error", () => { status.textContent = "The recording couldn't be played. Check your connection."; });
      play.onclick = () => { if (au.paused) { au.playbackRate = rate; au.play().catch(() => { status.textContent = "Tap play again to start."; }); status.textContent = "Playing"; } else { au.pause(); status.textContent = "Paused"; } };
      stop.onclick = () => { au.currentTime = 0; au.pause(); status.textContent = "Tap to listen"; paintA(); };
      speeds.forEach((b, i) => { b.onclick = () => { rate = [1, 1.15, 1.3][i]; au.playbackRate = rate; speeds.forEach(x => x.setAttribute("aria-pressed", x === b)); }; });
      barEl.style.cursor = "pointer";
      barEl.onclick = e => { if (!au.duration) return; const r = barEl.getBoundingClientRect(); au.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * au.duration; };
      paras.forEach((pp, i) => { pp.style.cursor = "pointer"; pp.onclick = () => { if (!au.duration) return; au.currentTime = (i ? bounds[i - 1] : 0) * au.duration + 0.05; if (au.paused) play.onclick(); }; });
      if ("mediaSession" in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: "Daily Rundown · " + (rd.title || ""), artist: "Giorgio's News", album: "Daily Rundown",
          artwork: [{ src: "icons/icon-512-v2.png", sizes: "512x512", type: "image/png" }] });
        navigator.mediaSession.setActionHandler("play", () => au.play());
        navigator.mediaSession.setActionHandler("pause", () => au.pause());
        navigator.mediaSession.setActionHandler("seekbackward", () => { au.currentTime = Math.max(0, au.currentTime - 15); });
        navigator.mediaSession.setActionHandler("seekforward", () => { au.currentTime = Math.min(au.duration || 0, au.currentTime + 15); });
      }
      v.append(player, text);
      return;
    }
    function paint() {
      play.innerHTML = speaking && !synth.paused ? PAUSE : PLAY;
      fill.style.width = queue.length ? Math.round(pos / queue.length * 100) + "%" : "0";
      paras.forEach((pp, i) => pp.classList.toggle("speaking", speaking && i === pos));
    }
    function speakFrom(i) {
      if (!synth) return;
      pos = i; if (pos >= queue.length) { speaking = false; status.textContent = "That's the rundown. Tap to hear it again."; pos = 0; paint(); return; }
      const u = new SpeechSynthesisUtterance(queue[pos]);
      const voice = pickVoice(); if (voice) u.voice = voice; u.lang = voice ? voice.lang : "en-GB"; u.rate = rate;
      u.onend = () => { if (speaking) speakFrom(pos + 1); };
      u.onerror = () => { speaking = false; status.textContent = "Playback stopped."; paint(); };
      speaking = true; status.textContent = "Playing…"; synth.speak(u); paint();
      paras[pos].scrollIntoView({ block: "center", behavior: "smooth" });
    }
    play.onclick = () => {
      if (!synth) return;
      if (speaking && !synth.paused) { synth.pause(); status.textContent = "Paused"; }
      else if (speaking && synth.paused) { synth.resume(); status.textContent = "Playing…"; }
      else { synth.cancel(); speakFrom(pos); }
      paint();
    };
    stop.onclick = () => { if (!synth) return; speaking = false; synth.cancel(); pos = 0; status.textContent = "Tap to listen"; paint(); };
    v.append(player, text);
  }
  // Stop speaking if the reader leaves the Rundown tab.
  Object.entries(tabs).forEach(([k, b]) => b.addEventListener("click", () => { if (k !== "rundown" && synth && speaking) { speaking = false; synth.cancel(); } }));
})();
