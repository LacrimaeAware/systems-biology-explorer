(function () {
  "use strict";
  const catalog = BioFigures.catalog,
    $ = (id) => document.getElementById(id),
    safe = BioCharts.safe;
  const repository = "https://github.com/LacrimaeAware/systems-biology-explorer";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let entry,
    preset,
    view,
    settings,
    figure,
    chartGeometry,
    data,
    failed = false,
    angle = -0.52;
  let filter = "All",
    query = "",
    playing = false,
    frame = 0,
    prevTick = 0,
    drawFrame = 0,
    drag = null;
  const archive = new Set(["lactose", "variability", "histograms"]);
  const viewsWithTime = new Set(["original", "pooled", "snapshot", "conversion", "snapshots"]);
  const $chart = $("chart"),
    dialog = $("index-dialog"),
    directory = $("directory");
  const narrow = matchMedia("(max-width: 749px)");
  let cell = [0, 0],
    lastLocation = null;

  const dataReady = fetch("data/observations.json")
    .then((r) => {
      if (!r.ok) throw Error(String(r.status));
      return r.json();
    })
    .then((d) => {
      data = d;
      if (entry && archive.has(entry.id)) render();
    })
    .catch(() => {
      failed = true;
      if (entry && archive.has(entry.id)) render();
    });
  void dataReady;
  function available(c) {
    if (entry.id === "variability" && c.key === "time" && view === "original")
      return [20, 50, 100, 200, 500].map((v) => [String(v), String(v)]);
    return c.choices;
  }
  function clean(c, val) {
    if (c.choices) {
      const a = available(c);
      return a.some(([v]) => String(v) === String(val))
        ? String(val)
        : a.some(([v]) => String(v) === String(c.value))
          ? String(c.value)
          : String(a[0][0]);
    }
    const v = Number(val);
    return Number(
      Math.max(
        c.min,
        Math.min(c.max, c.min + Math.round(((Number.isFinite(v) ? v : c.value) - c.min) / c.step) * c.step),
      ).toFixed(4),
    );
  }
  function setPreset(id) {
    preset = BioFigures.presetFor(entry, id) || entry.presets[0];
    settings = BioFigures.settingsFor(entry, id);
    view = preset.view;
    angle = -0.52;
  }
  function parseRoute() {
    const [id, raw] = location.hash.slice(1).split("?"),
      p = new URLSearchParams(raw);
    entry = catalog.find((e) => e.id === id) || catalog.find((e) => e.id === "s-curve");
    setPreset(p.get("preset"));
    if (Object.hasOwn(entry.views, p.get("view"))) view = p.get("view");
    for (const c of entry.controls) settings[c.key] = clean(c, p.has(c.key) ? p.get(c.key) : settings[c.key]);
    if (view === "basin" && !p.has("trace") && (p.has("x0") || p.has("y0"))) settings.trace = "on";
    if (view === "space" && p.has("angle") && Number.isFinite(Number(p.get("angle"))))
      angle = Number(p.get("angle"));
  }
  function writeRoute() {
    const q = new URLSearchParams(),
      defaults = BioFigures.settingsFor(entry, preset.id);
    if (preset.id !== entry.presets[0].id) q.set("preset", preset.id);
    if (view !== preset.view) q.set("view", view);
    for (const c of entry.controls)
      if (String(settings[c.key]) !== String(defaults[c.key])) q.set(c.key, settings[c.key]);
    if (view === "space" && Math.abs(angle + 0.52) > 0.001) q.set("angle", angle.toFixed(3));
    history.replaceState(null, "", "#" + entry.id + (q.size ? "?" + q : ""));
    lastLocation = location.hash;
  }
  function stop() {
    playing = false;
    cancelAnimationFrame(frame);
    frame = 0;
    prevTick = 0;
    const btn = $("sweep");
    if (btn) {
      btn.textContent = "▷ Sweep";
      btn.setAttribute("aria-pressed", "false");
    }
  }
  function showLab() {
    stop();
    parseRoute();
    cell = [0, 0];
    document.title = entry.title + " · Systems Biology Lab";
    $("experiment-title").innerHTML =
      entry.id === "s-curve" ? "The <i>lac</i> operon S-curve" : safe(entry.title);
    $("description").textContent = entry.description;
    $("preset-select").innerHTML = entry.presets
      .map((p) => '<option value="' + p.id + '">' + safe(p.label) + "</option>")
      .join("");
    $("view-select").innerHTML = Object.entries(entry.views)
      .map(([id, name]) => '<option value="' + id + '">' + safe(name) + "</option>")
      .join("");
    $("view-select").hidden = entry.id === "s-curve" || Object.keys(entry.views).length === 1;
    $("preset-row").hidden = entry.presets.length === 1;
    $("method").open = false;
    $("method-link").setAttribute("aria-expanded", "false");
    renderAll();
    lastLocation = location.hash;
    $("notice").textContent = entry.title + ", " + preset.label;
  }
  function controls() {
    const meetingLabel = view === "outcomes" ? "Three-input comparison" : preset.label.split(" · ")[0];
    $("meeting-context").textContent = meetingLabel + "  /  " + entry.family;
    $("preset-select").value = preset.id;
    $("view-select").value = view;
    const tabs = $("curve-tabs");
    tabs.hidden = entry.id !== "s-curve";
    tabs.innerHTML = tabs.hidden
      ? ""
      : [
          ["curve", "2D curve"],
          ["space", "3D slice"],
          ["polynomial", "Polynomial"],
        ]
          .map(
            ([v, label]) =>
              '<button data-view="' + v + '" aria-pressed="' + (view === v) + '">' + label + "</button>",
          )
          .join("");
    tabs.querySelectorAll("button").forEach(
      (b) =>
        (b.onclick = () => {
          changeView(b.dataset.view);
          tabs.querySelector('[aria-pressed="true"]').focus();
        }),
    );
    $("controls").innerHTML = "";
    for (const c of entry.controls) {
      if (c.key === "time" && !viewsWithTime.has(view)) continue;
      if (c.key === "gap" && view !== "pulses") continue;
      if (c.key === "trace" && view !== "basin") continue;
      if (c.key === "comparison" && view !== "outcomes") continue;
      if (view === "outcomes" && c.key !== "comparison") continue;
      const div = document.createElement("div");
      div.className = "control";
      if (c.key === "comparison") div.classList.add("compact-comparison");
      const name =
        entry.id === "enzyme" && view === "rate"
          ? c.key === "inhibitor"
            ? "Free inhibitor, I"
            : "Free substrate, S"
          : c.name;
      if (c.choices) {
        div.innerHTML =
          '<div class="choice"><label for="p-' +
          c.key +
          '">' +
          safe(c.name) +
          '</label><select id="p-' +
          c.key +
          '">' +
          available(c)
            .map(([v, n]) => '<option value="' + safe(v) + '">' + safe(n) + "</option>")
            .join("") +
          "</select></div>";
      } else {
        div.innerHTML =
          '<div class="control-head"><label for="p-' +
          c.key +
          '">' +
          safe(name) +
          (c.symbol ? ", <i>" + safe(c.symbol) + "</i>" : "") +
          '</label><output for="p-' +
          c.key +
          '" id="v-' +
          c.key +
          '"></output></div><input type="range" id="p-' +
          c.key +
          '" min="' +
          c.min +
          '" max="' +
          c.max +
          '" step="' +
          c.step +
          '"><div class="ends"><span>' +
          c.min +
          (c.unit ? " " + safe(c.unit) : "") +
          "</span><span>" +
          c.max +
          (c.unit ? " " + safe(c.unit) : "") +
          "</span></div>";
      }
      $("controls").append(div);
      const input = $("p-" + c.key);
      input.value = settings[c.key];
      input.addEventListener(c.choices ? "change" : "input", () => {
        stop();
        settings[c.key] = clean(c, input.value);
        if (view === "basin" && (c.key === "x0" || c.key === "y0")) settings.trace = "on";
        updateOutputs();
        writeRoute();
        if (c.key === "order") methods();
        else updateCommand();
        scheduleDraw();
      });
    }
    updateOutputs();
  }
  function updateOutputs() {
    for (const c of entry.controls) {
      const n = $("p-" + c.key);
      if (!n) continue;
      n.value = settings[c.key];
      if (c.choices) continue;
      n.style.setProperty("--fraction", (100 * (settings[c.key] - c.min)) / (c.max - c.min) + "%");
      $("v-" + c.key).value = BioFigures.fmt(settings[c.key], 2) + (c.unit ? " " + c.unit : "");
    }
  }
  function scheduleDraw() {
    cancelAnimationFrame(drawFrame);
    drawFrame = requestAnimationFrame(render);
  }
  function renderAll() {
    controls();
    methods();
    render();
    markCurrent();
  }
  function render() {
    if (archive.has(entry.id) && !data) {
      const msg = failed
        ? "Reference data could not be loaded. Reload the page to try again."
        : "Loading reference runs…";
      $("figure-title").textContent = entry.views[view];
      $chart.textContent = msg;
      $("legend").replaceChildren();
      $("plot-tools").replaceChildren();
      $("readings").replaceChildren();
      $("figure-note").textContent = "";
      figure = null;
      $("cell-inspector").hidden = true;
      $chart.removeAttribute("tabindex");
      return;
    }
    figure = BioFigures.compute(entry.id, view, settings, data);
    $("figure-title").textContent = figure.title;
    const panel = $chart.closest(".plot-panel");
    panel.classList.toggle("map-panel", !!(figure.heat || figure.panels));
    const isCV = figure.heat?.kind === "cv";
    $("cell-inspector").hidden = !isCV;
    if (isCV) {
      $chart.setAttribute("tabindex", "0");
      $chart.setAttribute("role", "group");
      $chart.setAttribute("aria-label", "Product CV heatmap. Use arrow keys to read cells.");
      $chart.setAttribute("aria-describedby", "cell-readout");
    } else {
      for (const attr of ["tabindex", "role", "aria-label", "aria-describedby"]) $chart.removeAttribute(attr);
    }
    drawGraph();
    const keys = figure.legend || figure.lines.map(({ label, color, dash }) => ({ label, color, dash }));
    if (isCV && figure.heat.z.some((row) => row.some((v) => v === null)))
      keys.push({ label: "Undefined CV", color: "#d1d1d1", swatch: true });
    $("legend").innerHTML = keys
      .map(
        (k) =>
          '<span class="key"><i class="' +
          (k.swatch ? "swatch" : k.dash ? "dash" : "") +
          '" style="--color:' +
          safe(k.color) +
          '"></i>' +
          safe(k.label) +
          "</span>",
      )
      .join("");
    $("readings").innerHTML = figure.readings
      .map(
        (r) =>
          '<div class="reading"><span>' +
          safe(r.label) +
          "</span><strong>" +
          safe(r.value) +
          "</strong></div>",
      )
      .join("");
    $chart.classList.toggle(
      "is-interactive",
      (entry.id === "s-curve" && view === "curve") || view === "basin",
    );
    $chart.classList.toggle("is-spatial", view === "space");
    const tools = $("plot-tools"),
      state = entry.id === "s-curve" && view !== "polynomial" ? (view === "space" ? "space" : "sweep") : "";
    if (tools.dataset.state !== state) {
      tools.dataset.state = state;
      tools.innerHTML =
        (state === "space"
          ? '<button id="rotate-l" aria-label="Rotate left">↶</button><button id="rotate-r" aria-label="Rotate right">↷</button>'
          : "") +
        (state
          ? '<button id="sweep" aria-pressed="false" title="Sweep through external TMG levels">▷ Sweep</button>'
          : "");
      if ($("rotate-l"))
        for (const [id, d] of [
          ["rotate-l", -0.24],
          ["rotate-r", 0.24],
        ])
          $(id).onclick = () => {
            angle += d;
            writeRoute();
            render();
          };
      if ($("sweep")) $("sweep").onclick = toggleSweep;
    }
    if ($("sweep")) {
      $("sweep").textContent = playing ? "Ⅱ Pause" : "▷ Sweep";
      $("sweep").setAttribute("aria-pressed", String(playing));
    }
  }
  function toggleSweep() {
    if (playing) {
      stop();
      return;
    }
    const step = reduced.matches ? 2 : 0.2;
    if (reduced.matches) {
      settings.tmg = clean(entry.controls[0], settings.tmg >= 40 ? 0 : settings.tmg + step);
      updateOutputs();
      writeRoute();
      render();
      return;
    }
    if (settings.tmg >= 40) settings.tmg = 0;
    playing = true;
    const tick = (t) => {
      if (!playing) return;
      if (!prevTick || t - prevTick >= 90) {
        prevTick = t;
        settings.tmg = clean(entry.controls[0], settings.tmg + step);
        updateOutputs();
        writeRoute();
        render();
      }
      if (settings.tmg >= 40) {
        stop();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  function methods() {
    const refs = entry.sources
      .map(([name, url]) => '<a href="' + safe(url) + '">' + safe(name) + " ↗</a>")
      .join(" ");
    const formula =
      view === "polynomial"
        ? "ρβy − β²y² + β³y³"
        : entry.id === "binding" && settings.order === "ordered"
          ? "v / (kcat E₀) = AB / (K₁K₂ + K₂A + AB)"
          : entry.formula;
    const equilibrium = entry.id === "s-curve" || entry.id === "repression";
    const source = equilibrium
      ? "lac_equilibria.py"
      : archive.has(entry.id)
        ? "reference_runs.py"
        : "models.js";
    const files =
      '<a href="' +
      repository +
      "/blob/main/experiments/" +
      source +
      '">Model code ↗</a>' +
      '<a href="' +
      repository +
      '/archive/refs/heads/main.zip">Download project ZIP ↓</a>' +
      (equilibrium ? '<a href="experiments/lac_equilibria.m" download>MATLAB script ↓</a>' : "");
    $("method-content").innerHTML =
      "<div><p>" +
      safe(entry.method) +
      '</p><p class="formula">' +
      safe(formula) +
      '</p><div class="method-links">' +
      refs +
      '</div></div><div><p>Export the plotted values with <code id="command"></code></p><div class="method-links">' +
      files +
      '<button class="text-button" id="export">Download current graph data ↓</button></div></div>';
    $("export").onclick = () => {
      if (!figure) return;
      const blob = new Blob(
        [JSON.stringify({ experiment: entry.id, view, preset: preset.id, settings, figure }, null, 2)],
        { type: "application/json" },
      );
      const href = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = href;
      a.download = entry.id + "-" + view + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    };
    updateCommand();
  }
  function updateCommand() {
    if (!$("command")) return;
    const defaults = BioFigures.settingsFor(entry, preset.id);
    const args = entry.controls
      .filter((c) => String(defaults[c.key]) !== String(settings[c.key]))
      .map((c) => " --" + c.key + " " + settings[c.key])
      .join("");
    $("command").textContent =
      "node experiments/run.cjs " + entry.id + " --preset " + preset.id + " --view " + view + args;
  }
  const glyphs = {
    enzyme: "M2 19 Q8 6 16 5 T39 3",
    binding: "M2 20 Q10 8 38 4 M2 20 Q13 12 38 8",
    feedback: "M2 20 Q13 18 22 9 T38 2 M2 19 L8 16 M35 3 L36 9",
    lactose: "M2 12 Q13 14 20 15 T38 16 M2 11 Q15 13 22 5 T38 2",
    reactions: "M2 18 L6 18 6 13 12 13 12 9 17 9 17 6 23 6 23 11 30 11 30 14 38 14",
    variability: "M2 4h8v7H2z M13 4h8v7h-8z M24 4h8v7h-8z M2 14h8v6H2z M13 14h8v6h-8z M24 14h8v6h-8z",
    paths: "M2 17 L6 10 9 15 14 8 17 11 20 4 24 10 27 6 31 9 35 2 38 6",
    "s-curve": "M2 19 C8 19 19 20 25 17 C34 13 10 11 16 7 C20 3 29 3 38 3",
    histograms: "M2 21V8h5v13m2 0V13h5v8m2 0v-5h5v5m2 0V7h5v14m2 0V3h5v18",
    repression: "M2 3 C15 2 38 2 31 8 C25 13 9 12 13 17 C18 20 30 19 38 20",
  };
  function markCurrent() {
    for (const a of $("experiment-list").querySelectorAll("a")) {
      if (a.dataset.experiment === entry.id) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
  }
  function list() {
    const term = query
      .trim()
      .toLowerCase()
      .replace(/september/g, "sep")
      .replace(/october/g, "oct")
      .replace(/november/g, "nov")
      .replace(/december/g, "dec")
      .replace(/(\d)(?:st|nd|rd|th)\b/g, "$1");
    const visible = catalog.filter(
      (e) =>
        (filter === "All" || filter === e.family) &&
        [
          e.title,
          e.description,
          e.graph,
          e.family,
          e.date,
          ...e.presets.map((p) => p.label),
          ...Object.values(e.aliases || {}).map((a) => a.search),
        ]
          .join(" ")
          .toLowerCase()
          .includes(term),
    );
    $("experiment-list").innerHTML = visible
      .map((e) => {
        const hit = term ? e.presets.find((p) => p.label.toLowerCase().includes(term)) : null;
        const alias = term
          ? Object.entries(e.aliases || {}).find(([, a]) => a.search.toLowerCase().includes(term))
          : null;
        const id = alias ? alias[0] : hit?.id,
          date = alias ? alias[1].search : hit ? hit.label.split(" · ")[0] : e.date;
        const href = "#" + e.id + (id ? "?preset=" + id : "");
        return (
          '<li><a data-experiment="' +
          e.id +
          '" href="' +
          href +
          '"><svg class="glyph" aria-hidden="true" viewBox="0 0 40 24"><path d="' +
          glyphs[e.id] +
          '" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/></svg><span class="entry-copy"><span class="entry-name">' +
          safe(e.title) +
          '</span><span class="entry-date">' +
          safe(date) +
          "</span></span></a></li>"
        );
      })
      .join("");
    $("empty").hidden = visible.length > 0;
    $("row-count").textContent =
      visible.length === catalog.length ? String(catalog.length) : visible.length + " / " + catalog.length;
    if (entry) markCurrent();
  }
  function closeIndex() {
    if (dialog.open) dialog.close();
  }
  function openIndex() {
    if (narrow.matches && !dialog.open) {
      dialog.showModal();
      $("open-index").setAttribute("aria-expanded", "true");
    }
    $("search").focus({ preventScroll: true });
  }
  function placeIndex() {
    if (narrow.matches) {
      dialog.append(directory);
    } else {
      closeIndex();
      $("index-slot").append(directory);
    }
  }
  function navigate(hash) {
    if (location.hash !== hash) history.pushState(null, "", hash);
    if (hash === "#directory") {
      openIndex();
      return;
    }
    showLab();
    closeIndex();
  }
  function routeClick(event) {
    const a = event.target.closest("a[href^='#']");
    if (
      !a ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    event.preventDefault();
    navigate(a.hash);
  }
  $("experiment-list").addEventListener("click", routeClick);
  document.querySelector(".brand").addEventListener("click", routeClick);
  $("open-index").onclick = openIndex;
  $("close-index").onclick = closeIndex;
  dialog.addEventListener("close", () => {
    $("open-index").setAttribute("aria-expanded", "false");
    if (narrow.matches) $("open-index").focus({ preventScroll: true });
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) {
      const b = dialog.getBoundingClientRect();
      if (e.clientX > b.right || e.clientX < b.left || e.clientY < b.top || e.clientY > b.bottom)
        closeIndex();
    }
  });
  narrow.addEventListener("change", placeIndex);
  $("clear-filters").onclick = () => {
    filter = "All";
    query = "";
    $("search").value = "";
    $("family-filter").value = "All";
    list();
    $("search").focus({ preventScroll: true });
  };
  $("search").oninput = (e) => {
    query = e.target.value;
    list();
  };
  $("family-filter").onchange = (e) => {
    filter = e.target.value;
    list();
  };
  function changeView(next) {
    stop();
    view = next;
    for (const c of entry.controls) settings[c.key] = clean(c, settings[c.key]);
    writeRoute();
    controls();
    methods();
    render();
  }
  $("view-select").onchange = (e) => changeView(e.target.value);
  $("preset-select").onchange = (e) => {
    stop();
    setPreset(e.target.value);
    writeRoute();
    renderAll();
  };
  $("reset").onclick = () => {
    stop();
    setPreset(preset.id);
    writeRoute();
    renderAll();
    $("notice").textContent = preset.label + " restored.";
  };
  $("method-link").onclick = (e) => {
    e.preventDefault();
    const m = $("method");
    m.open = !m.open;
    $("method-link").setAttribute("aria-expanded", String(m.open));
  };
  document.querySelector(".skip").onclick = (e) => {
    e.preventDefault();
    $("experiment-title").focus({ preventScroll: true });
  };
  $("share").onclick = async () => {
    writeRoute();
    try {
      await navigator.clipboard.writeText(location.href);
      $("share").textContent = "Link copied ✓";
      $("notice").textContent = "Link copied with the current settings.";
      setTimeout(() => {
        $("share").textContent = "Copy link ⤴";
      }, 1800);
    } catch {
      window.prompt("Copy the experiment link", location.href);
    }
  };
  function inspectCell(j, i, announce = false) {
    const h = figure?.heat;
    if (h?.kind !== "cv") return;
    j = Math.max(0, Math.min(h.xs.length - 1, j));
    i = Math.max(0, Math.min(h.ys.length - 1, i));
    cell = [j, i];
    chartGeometry?.markCell?.(j, i);
    const value = h.z[i][j];
    const caption =
      "E₀ " +
      h.xs[j] +
      "   ·   S₀ " +
      h.ys[i] +
      "   ·   CV " +
      (value === null ? "undefined" : BioFigures.fmt(value, 4)) +
      (h.detail ? "   ·   " + h.detail.samples[i][j] + " events in " + h.detail.runs[i][j] + " runs" : "");
    $("cell-readout").textContent = caption;
    if (announce) $("notice").textContent = caption;
  }
  function drawGraph() {
    if (!figure) return;
    chartGeometry = BioCharts.draw($chart, figure, { angle });
    if (figure.heat?.kind === "cv") inspectCell(...cell);
    const singlePanel = !!figure.panels && $chart.clientWidth < 535;
    $("experiment").classList.toggle("single-comparison", singlePanel);
    $("figure-note").textContent = singlePanel
      ? "Choose 1, 10 or 40 µM in the inspector. All three maps share the same final-LacY scale."
      : figure.note;
  }
  $chart.addEventListener("keydown", (e) => {
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, -1], ArrowUp: [0, 1] }[e.key];
    if (delta && figure?.heat?.kind === "cv") {
      e.preventDefault();
      inspectCell(cell[0] + delta[0], cell[1] + delta[1], true);
    }
  });
  function position(e) {
    const svg = $chart.querySelector("svg");
    if (!svg) return null;
    const r = svg.getBoundingClientRect(),
      sy = svg.viewBox.baseVal.height / r.height,
      sx = svg.viewBox.baseVal.width / r.width;
    return chartGeometry.read((e.clientX - r.left) * sx, (e.clientY - r.top) * sy);
  }
  $chart.addEventListener("click", (e) => {
    if (!figure || view === "space") return;
    const p = position(e);
    if (!p) return;
    if (figure.heat?.kind === "cv") {
      inspectCell(Math.round(p[0]), Math.round(p[1]), true);
      return;
    }
    if (entry.id === "s-curve" && view === "curve") {
      stop();
      settings.tmg = clean(entry.controls[0], p[0]);
    } else if (view === "basin") {
      settings.x0 = clean(entry.controls[1], p[0]);
      settings.y0 = clean(entry.controls[2], p[1]);
      settings.trace = "on";
    } else return;
    updateOutputs();
    writeRoute();
    render();
  });
  $chart.onpointerdown = (e) => {
    if (view !== "space") return;
    drag = { x: e.clientX, angle };
    $chart.setPointerCapture(e.pointerId);
  };
  $chart.onpointermove = (e) => {
    if (figure?.heat?.kind === "cv" && e.pointerType === "mouse") {
      const p = position(e);
      if (p) inspectCell(Math.round(p[0]), Math.round(p[1]));
    }
    if (!drag || view !== "space") return;
    angle = drag.angle + (e.clientX - drag.x) * 0.012;
    chartGeometry = BioCharts.draw($chart, figure, { angle });
  };
  $chart.onpointerup = $chart.onpointercancel = () => {
    if (drag) {
      drag = null;
      writeRoute();
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  new ResizeObserver(drawGraph).observe($chart);
  document.fonts.ready.then(drawGraph);
  function readHistory() {
    if (location.hash === lastLocation) return;
    if (location.hash === "#directory") {
      openIndex();
      lastLocation = location.hash;
      return;
    }
    showLab();
    closeIndex();
  }
  window.addEventListener("popstate", readHistory);
  window.addEventListener("hashchange", readHistory);
  const meeting = $("meeting-jump"),
    months = { Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
  const dates = catalog.flatMap((e) => e.presets.map((p) => ({ entry: e, preset: p })));
  const rank = (p) => {
    const m = p.label.match(/(Sep|Oct|Nov|Dec) (\d+)/);
    return m ? 100 * months[m[1]] + Number(m[2]) : 901;
  };
  dates.sort((a, b) => rank(a.preset) - rank(b.preset));
  for (const { entry: e, preset: p } of dates) {
    const opt = document.createElement("option");
    opt.value = "#" + e.id + "?preset=" + p.id;
    opt.textContent = p.label;
    meeting.append(opt);
  }
  meeting.onchange = () => {
    if (!meeting.value) return;
    const target = meeting.value;
    meeting.value = "";
    navigate(target);
  };
  placeIndex();
  list();
  showLab();
  if (location.hash === "#directory") openIndex();
  $("controls").addEventListener("input", updateCommand);
  $("controls").addEventListener("change", updateCommand);
  document.addEventListener("click", () => {
    if ($("method").open) updateCommand();
  });
})(globalThis);
