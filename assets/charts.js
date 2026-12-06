(function (scope) {
  "use strict";
  const safe = (v) =>
    String(v)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const num = (x) => Math.round(x * 100) / 100,
    short = (x) => Number(x.toPrecision(3)).toLocaleString("en-US", { maximumFractionDigits: 3 });
  // Sampled from the same Matplotlib colormaps used by the course figures.
  const palettes = {
    viridis:
      "#440154 #470d60 #48186a #482374 #472d7b #453781 #424086 #3e4989 #3b528b #375b8d #33638d #2f6b8e #2c728e #297a8e #26828e #23898e #21918c #1f988b #1fa088 #22a785 #28ae80 #32b67a #3fbc73 #4ec36b #5ec962 #70cf57 #84d44b #98d83e #addc30 #c2df23 #d8e219 #ece51b #fde725".split(
        " ",
      ),
    turbo:
      "#30123b #392a73 #4040a2 #4456c7 #466be3 #4680f6 #4294ff #37a8fa #28bceb #1ccdd8 #18ddc2 #1fe9af #32f298 #4ef97d #6dfe62 #8bff4b #a4fc3c #b9f635 #cdec34 #dfdf37 #eecf3a #f8be39 #fdac34 #fe962b #fb7e21 #f46617 #eb500e #df3f08 #d02f05 #be2102 #a91601 #920b01 #7a0403".split(
        " ",
      ),
  };
  const UNDEFINED = "#d1d1d1";
  function shade(name, fraction) {
    const stops = palettes[name],
      p = Math.max(0, Math.min(1, fraction)) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(p)),
      a = parseInt(stops[i].slice(1), 16),
      b = parseInt(stops[i + 1].slice(1), 16);
    const rgb = [16, 8, 0].map((shift) => {
      const v = (a >> shift) & 255;
      return Math.round(v + (((b >> shift) & 255) - v) * (p - i));
    });
    return "rgb(" + rgb.join(",") + ")";
  }
  function colorbar(name, max, x, y, length, vertical, label) {
    const id = "scale-" + name;
    const stops = palettes[name]
      .map((color, i, a) => '<stop offset="' + (100 * i) / (a.length - 1) + '%" stop-color="' + color + '"/>')
      .join("");
    const gradient =
      '<defs><linearGradient id="' +
      id +
      '" x1="0" y1="' +
      (vertical ? "1" : "0") +
      '" x2="' +
      (vertical ? "0" : "1") +
      '" y2="0">' +
      stops +
      "</linearGradient></defs>";
    const bar =
      '<rect x="' +
      x +
      '" y="' +
      y +
      '" width="' +
      (vertical ? 12 : length) +
      '" height="' +
      (vertical ? length : 10) +
      '" fill="url(#' +
      id +
      ')" stroke="#556459" stroke-width=".65"/>';
    let labels = vertical
      ? text(x + 6, y - 9, label, "scale-title")
      : text(x, y - 6, label, "scale-title", "start");
    const marks = ticks(0, max, 4).filter(
      (value) => value === 0 || ((max - value) / max) * length > (vertical ? 18 : 38),
    );
    marks.push(max);
    for (const mark of marks) {
      const value = Number(mark.toPrecision(3)).toString();
      const v = mark / max;
      labels += vertical
        ? ln(x + 12, y + (1 - v) * length, x + 16, y + (1 - v) * length, "axis") +
          text(x + 20, y + (1 - v) * length + 4, value, "scale-tick", "start")
        : ln(x + v * length, y + 10, x + v * length, y + 13, "axis") +
          text(
            x + v * length,
            y + 25,
            value,
            "scale-tick",
            mark === 0 ? "start" : mark === max ? "end" : "middle",
          );
    }
    return '<g class="scale-bar">' + gradient + bar + labels + "</g>";
  }
  const measureContext = document.createElement("canvas").getContext("2d");
  function measure(value, font) {
    measureContext.font = font;
    return Math.ceil(measureContext.measureText(value).width);
  }
  function wrapAxis(title, maxLength, font) {
    const lines = [""];
    for (const word of title.split(" ")) {
      const line = lines.at(-1);
      if (line && measure(line + " " + word, font) > maxLength) lines.push(word);
      else lines[lines.length - 1] = (line + " " + word).trim();
    }
    return lines;
  }
  const text = (x, y, str, cls = "", anchor = "middle", more = "") =>
    '<text x="' +
    num(x) +
    '" y="' +
    num(y) +
    '" text-anchor="' +
    anchor +
    '" class="' +
    cls +
    '" ' +
    more +
    ">" +
    safe(str) +
    "</text>";
  const ln = (x, y, x2, y2, cls, attrs = "") =>
    '<line x1="' +
    num(x) +
    '" y1="' +
    num(y) +
    '" x2="' +
    num(x2) +
    '" y2="' +
    num(y2) +
    '" class="' +
    cls +
    '" ' +
    attrs +
    "/>";
  function ticks(lo, hi, count) {
    const rough = (hi - lo) / count,
      pow = 10 ** Math.floor(Math.log10(rough)),
      f = rough / pow;
    const step = (f < 1.45 ? 1 : f < 2.8 ? 2 : f < 4 ? 2.5 : f < 7 ? 5 : 10) * pow;
    const vals = [];
    for (let i = Math.ceil(lo / step - 1e-9); i <= Math.floor(hi / step + 1e-9); i++)
      vals.push(Number((i * step).toPrecision(10)));
    return vals;
  }
  function axis(values, domain, log) {
    const min = domain[0],
      max = domain[1],
      first = log ? Math.log(min) : min,
      last = log ? Math.log(max) : max;
    return {
      at: (v) => ((log ? Math.log(v) : v) - first) / (last - first),
      back: (p) => (log ? Math.exp(first + p * (last - first)) : first + p * (last - first)),
    };
  }
  function continuousPath(points, px, py, step) {
    let out = "",
      started = false;
    for (const [a, b] of points) {
      const x = px(a),
        y = py(b);
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        started = false;
        continue;
      }
      out += started
        ? step
          ? "H" + num(x) + "V" + num(y)
          : "L" + num(x) + "," + num(y)
        : "M" + num(x) + "," + num(y);
      started = true;
    }
    return out;
  }
  function measuredRange(rows, k) {
    let lo = Infinity,
      hi = -Infinity;
    for (const line of rows)
      for (const p of line.points)
        if (Number.isFinite(p[k])) {
          lo = Math.min(lo, p[k]);
          hi = Math.max(hi, p[k]);
        }
    return Number.isFinite(lo) ? [lo, hi] : [0, 1];
  }
  function shape(m, x, y) {
    if (m.shape === "diamond")
      return (
        '<path d="M' +
        num(x) +
        " " +
        num(y - 5) +
        'l5 5 -5 5 -5 -5z" fill="' +
        m.color +
        '" stroke="#142e29" stroke-width="1.8"/>'
      );
    return (
      '<circle cx="' +
      num(x) +
      '" cy="' +
      num(y) +
      '" r="' +
      (m.shape === "ring" ? 5.5 : 4.6) +
      '" fill="' +
      (m.shape === "ring" ? "#142e29" : m.color) +
      '" stroke="' +
      (m.shape === "ring" ? m.color : "#17362f") +
      '" stroke-width="2"/>'
    );
  }
  function draw(container, fig, { angle = -0.52 } = {}) {
    const width = Math.max(200, Math.round(container.getBoundingClientRect().width) || 720),
      small = width < 480;
    const ordinaryHeight = small ? 263 : Math.min(385, Math.max(306, Math.round(width * 0.46)));
    if (fig.space) return drawSpace(container, fig, width, ordinaryHeight, angle);
    if (fig.panels) return drawComparison(container, fig, width);
    const hm = fig.heat,
      isCV = hm?.kind === "cv",
      isBasin = hm?.kind === "basin";
    const series = fig.lines,
      tickFont = (small ? 12 : 13) + "px Plex, sans-serif",
      titleFont = (small ? 13 : 15) + "px Baskervville, Georgia, serif";
    let xd = fig.xDomain || measuredRange(series, 0),
      yd = fig.yDomain || measuredRange(series, 1);
    if (isCV) {
      xd = [-0.5, hm.xs.length - 0.5];
      yd = [-0.5, hm.ys.length - 0.5];
    }
    if (isBasin) {
      const edges = (values) => {
        const half = Math.sqrt(values[1] / values[0]);
        return [values[0] / half, values.at(-1) * half];
      };
      xd = edges(hm.xs);
      yd = edges(hm.ys);
    }
    if (fig.bars) yd = [0, Math.max(1, ...fig.bars.map((v) => v.value)) * 1.13];
    if (!fig.yDomain && !hm && !fig.bars) {
      const span = Math.max(0.001, yd[1] - yd[0]);
      yd = [Math.min(0, yd[0] - 0.04 * span), yd[1] + 0.09 * span];
    }
    if (xd[1] <= xd[0]) xd = [xd[0], xd[0] + 1];
    if (yd[1] <= yd[0]) yd = [yd[0], yd[0] + 1];
    const ax = axis([], xd, fig.xLog),
      ay = axis([], yd, fig.yLog);
    const xt = isCV ? hm.xs.map((_, i) => i) : fig.xTicks || ticks(...xd, small ? 4 : 7);
    const yt = isCV ? hm.ys.map((_, i) => i) : fig.yTicks || ticks(...yd, 5);
    const xText = (v) => String(isCV ? hm.xs[v] : short(v)),
      yText = (v) => String(isCV ? hm.ys[v] : short(v));
    const maxTick = Math.max(0, ...yt.map((v) => measure(yText(v), tickFont)));
    const title = fig.yLog
      ? fig.yLabel === "Steady-state LacY (relative units)"
        ? "Relative LacY (log scale)"
        : fig.yLabel.endsWith(")")
          ? fig.yLabel.slice(0, -1) + ", log scale)"
          : fig.yLabel + " (log scale)"
      : fig.yLabel;
    const verticalScale = isCV && width >= 455;
    const right =
      Math.max(small ? 12 : 16, xt.length ? measure(xText(xt.at(-1)), tickFont) / 2 + 4 : 0) +
      (verticalScale ? 66 : 0);
    const top = fig.vertical ? 28 : verticalScale ? 23 : 12;
    let left, w, h, yTitleLines;
    // The title column and the widest actual tick each receive their own gutter.
    let lineCount = 1;
    for (let pass = 0; pass < 3; pass++) {
      left = 7 + (small ? 15 : 17) * lineCount + 10 + maxTick + 8;
      const available = width - left - right;
      const ratio = isBasin ? 1.1 : isCV ? hm.xs.length / hm.ys.length : 1;
      const maxMapH = Math.max(240, Math.min(425, window.innerHeight * 0.51));
      w = hm ? Math.min(available, maxMapH * ratio) : available;
      h = hm ? w / ratio : ordinaryHeight - top - 48;
      yTitleLines = wrapAxis(title, Math.max(70, h - 5), titleFont);
      const qualifier = title.indexOf(" (");
      if (yTitleLines.length > 1 && qualifier > 0 && measure(title.slice(qualifier + 1), titleFont) < h - 5)
        yTitleLines = [title.slice(0, qualifier), title.slice(qualifier + 1)];
      if (yTitleLines.length === lineCount) break;
      lineCount = yTitleLines.length;
    }
    if (hm) left += (width - left - right - w) / 2;
    const xLines = wrapAxis(fig.xLabel, w + 10, titleFont);
    const bottom = 29 + xLines.length * 16,
      scaleExtra = isCV && !verticalScale ? 51 : 0;
    const height = Math.ceil(top + h + bottom + scaleExtra + 4);
    const px = (x) => left + ax.at(x) * w,
      py = (y) => top + (1 - ay.at(y)) * h;
    const rect = (x, y, width, height, attrs) =>
      '<rect x="' +
      num(x) +
      '" y="' +
      num(y) +
      '" width="' +
      num(width) +
      '" height="' +
      num(height) +
      '" ' +
      attrs +
      "/>";
    let svg =
      '<svg class="' +
      (small ? "compact-plot" : "wide-plot") +
      '" viewBox="0 0 ' +
      width +
      " " +
      height +
      '" role="img" aria-label="' +
      safe(fig.title) +
      '"><title>' +
      safe(fig.title) +
      '</title><defs><clipPath id="plot-bounds">' +
      rect(left, top, w, h, "") +
      "</clipPath></defs>";
    for (const v of yt) {
      if (!hm) svg += ln(left, py(v), left + w, py(v), "grid");
      svg +=
        ln(left - 4, py(v), left, py(v), "axis") + text(left - 8, py(v) + 4, yText(v), "tick tick-y", "end");
    }
    let previousEnd = -Infinity;
    for (let i = 0; i < xt.length; i++) {
      const v = xt[i],
        sw = measure(xText(v), tickFont),
        x = px(v);
      if (
        i &&
        i < xt.length - 1 &&
        (x - sw / 2 < previousEnd + 4 ||
          x + sw / 2 + 4 > px(xt.at(-1)) - measure(xText(xt.at(-1)), tickFont) / 2)
      )
        continue;
      svg += ln(x, top + h, x, top + h + 4, "axis") + text(x, top + h + 19, xText(v), "tick tick-x");
      previousEnd = x + sw / 2;
    }
    svg += '<g clip-path="url(#plot-bounds)">';
    for (const band of fig.bands || (fig.band ? [fig.band] : []))
      svg += rect(px(band[0]), top, px(band[1]) - px(band[0]), h, 'fill="#e8ac64" opacity=".18"');
    if (hm) {
      const cw = w / hm.xs.length,
        ch = h / hm.ys.length;
      svg += '<g class="map-cells" shape-rendering="crispEdges">';
      for (let i = 0; i < hm.ys.length; i++) {
        const row = hm.z[i];
        for (let j = 0; j < row.length; ) {
          let end = j + 1;
          if (isBasin) while (end < row.length && row[end] === row[j]) end++;
          const v = row[j],
            color =
              v === null ? UNDEFINED : isBasin ? (v ? "#cc1a1a" : "#000000") : shade(hm.palette, v / hm.max);
          svg += rect(
            left + j * cw,
            top + (hm.ys.length - i - 1) * ch,
            (end - j) * cw,
            ch,
            'fill="' + color + '"',
          );
          j = end;
        }
      }
      svg += "</g>";
      if (isCV)
        svg +=
          '<g id="cell-focus" style="display:none">' +
          rect(0, 0, cw, ch, 'fill="none" stroke="#111" stroke-width="4"') +
          rect(0, 0, cw, ch, 'fill="none" stroke="#fff" stroke-width="2"') +
          "</g>";
    }
    if (fig.zero) svg += ln(left, py(0), left + w, py(0), "zero");
    if (fig.vertical) svg += ln(px(fig.vertical.value), top, px(fig.vertical.value), top + h, "slice");
    for (const b of fig.bars || [])
      svg +=
        "<g><title>" +
        safe(b.left + "–" + (b.right - 1) + " · " + short(b.value)) +
        "</title>" +
        rect(
          px(b.left) + 1,
          py(b.value),
          Math.max(0.5, px(b.right) - px(b.left) - 2),
          py(0) - py(b.value),
          'fill="#9ee3c0"',
        ) +
        "</g>";
    for (const l of series)
      svg +=
        '<path d="' +
        continuousPath(l.points, px, py, l.step) +
        '" class="curve" stroke="' +
        l.color +
        '" stroke-width="' +
        (l.width || 2.8) +
        '" opacity="' +
        (l.opacity ?? 1) +
        '" ' +
        (l.dash ? 'stroke-dasharray="3 5"' : "") +
        "/>";
    for (const m of fig.markers) {
      const x = px(m.x),
        y = py(m.y);
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < left || x > left + w || y < top || y > top + h)
        continue;
      svg += shape(m, x, y);
      if (m.label) {
        const nearRight = x > left + w * 0.6;
        const labelY = y < top + 28 ? y + 19 : y - 11;
        svg += text(
          nearRight ? x - 6 : x + 6,
          labelY,
          m.label,
          "attractor-label",
          nearRight ? "end" : "start",
        );
      }
    }
    svg += "</g>" + ln(left, top, left, top + h, "axis") + ln(left, top + h, left + w, top + h, "axis");
    if (fig.vertical) {
      const caption = fig.vertical.label,
        bw = measure(caption, "12px Plex") + 14,
        x = Math.max(left + bw / 2, Math.min(left + w - bw / 2, px(fig.vertical.value)));
      svg += rect(x - bw / 2, 2, bw, 19, 'fill="#22506b" rx="2"') + text(x, 16, caption, "slice-label");
    }
    xLines.forEach((line, i) => {
      svg += text(left + w / 2, top + h + 39 + i * 16, line, "axis-label axis-x");
    });
    const titleRight = left - 8 - maxTick - 10;
    yTitleLines.forEach((line, i) => {
      const x = titleRight - 4 - (yTitleLines.length - 1 - i) * (small ? 15 : 17);
      svg += text(
        0,
        0,
        line,
        "axis-label axis-y",
        "middle",
        'transform="translate(' + num(x) + "," + num(top + h / 2) + ') rotate(-90)"',
      );
    });
    if (isCV)
      svg += verticalScale
        ? colorbar(hm.palette, hm.max, left + w + 13, top, h, true, "CV")
        : colorbar(hm.palette, hm.max, left, top + h + bottom + 18, w, false, "CV");
    container.innerHTML = svg + "</svg>";
    return {
      read: (x, y) =>
        x < left || x > left + w || y < top || y > top + h
          ? null
          : [ax.back((x - left) / w), ay.back(1 - (y - top) / h)],
      markCell: (j, i) => {
        const g = container.querySelector("#cell-focus");
        if (g) {
          g.style.display = "";
          g.setAttribute("transform", "translate(" + num(px(j - 0.5)) + "," + num(py(i + 0.5)) + ")");
        }
      },
    };
  }
  function drawComparison(container, fig, width) {
    const compact = width < 535;
    const panels = compact ? fig.panels.filter((p) => p.tmg === fig.selectedInput) : fig.panels;
    const pad = compact ? 46 : 42,
      gap = 18,
      right = 12;
    const size = Math.min(
      compact ? 295 : 250,
      (width - pad - right - (panels.length - 1) * gap) / panels.length,
    );
    const left = (width - (size * panels.length + gap * (panels.length - 1)) + pad - right) / 2,
      top = 34;
    const height = top + size + 101;
    let svg =
      '<svg viewBox="0 0 ' +
      width +
      " " +
      height +
      '" role="img" aria-label="' +
      safe(fig.title) +
      '"><title>' +
      safe(fig.title) +
      "</title>";
    panels.forEach((p, k) => {
      const x0 = left + k * (size + gap),
        n = p.xs.length,
        cell = size / n;
      svg += text(x0 + size / 2, top - 12, p.tmg + " µM", "comparison-title");
      svg += '<g shape-rendering="crispEdges">';
      p.z.forEach((row, i) =>
        row.forEach((v, j) => {
          svg +=
            '<rect x="' +
            num(x0 + j * cell) +
            '" y="' +
            num(top + (n - 1 - i) * cell) +
            '" width="' +
            num(cell) +
            '" height="' +
            num(cell) +
            '" fill="' +
            (v === null ? UNDEFINED : shade("viridis", v / 100)) +
            '"/>';
        }),
      );
      svg += "</g>";
      for (const v of [0.01, 1, 100]) {
        const u = (Math.log10(v) + 2 + 0.215) / (4.3 + 0.43);
        svg += text(x0 + u * size, top + size + 16, short(v), "tick");
        if (!k) svg += text(x0 - 5, top + (1 - u) * size + 4, short(v), "tick", "end");
      }
    });
    const total = size * panels.length + (panels.length - 1) * gap;
    svg += text(left + total / 2, top + size + 37, fig.xLabel, "axis-label");
    svg += text(
      0,
      0,
      "Initial LacY (log scale)",
      "axis-label",
      "middle",
      'transform="translate(' + num(left - 30) + "," + num(top + size / 2) + ') rotate(-90)"',
    );
    const length = Math.min(270, total);
    svg += colorbar(
      "viridis",
      100,
      left + (total - length) / 2,
      top + size + 66,
      length,
      false,
      "Final LacY",
    );
    container.innerHTML = svg + "</svg>";
    return { read: () => null };
  }
  function drawSpace(container, fig, width, height, angle) {
    const { curve, roots, tmg } = fig.space,
      W = width,
      H = height,
      small = W < 480;
    const y0 = 0.35,
      ymax = 131,
      z = (y) => Math.log(y / y0) / Math.log(ymax / y0);
    const visible = curve.segments.flatMap((s) => s.points).filter((p) => p.t <= curve.tMax);
    const xmax = Math.max(1, ...visible.map((p) => p.x));
    const project = (u, v, q) => {
      const a = (u - 0.5) * Math.cos(angle) - (v - 0.5) * Math.sin(angle);
      const b = (u - 0.5) * Math.sin(angle) + (v - 0.5) * Math.cos(angle);
      return [W / 2 + a * Math.min(W * 0.55, 380), H * 0.78 - b * H * 0.17 - q * H * 0.6];
    };
    const pos = (p) => project(p.t / curve.tMax, p.x / xmax, z(p.y));
    const path = (pts) => pts.map(([x, y], i) => (i ? "L" : "M") + num(x) + "," + num(y)).join("");
    const wire = (a, b, cl) => ln(...a, ...b, cl);
    let svg =
      '<svg role="img" aria-label="Rotatable equilibrium curve with a plane at the selected external TMG" viewBox="0 0 ' +
      W +
      " " +
      H +
      '"><title>Equilibrium curve in external TMG, internal TMG and LacY coordinates</title>';
    for (let i = 0; i < 6; i++) {
      const p = i / 5;
      svg +=
        wire(project(p, 0, 0), project(p, 1, 0), "grid") + wire(project(0, p, 0), project(1, p, 0), "grid");
    }
    const plane = tmg / curve.tMax;
    svg +=
      '<path d="' +
      path([project(plane, 0, 0), project(plane, 1, 0), project(plane, 1, 1), project(plane, 0, 1)]) +
      'Z" fill="#85ceee" fill-opacity=".19" stroke="#85ceee" stroke-dasharray="4 3"/>';
    for (const s of curve.segments) {
      svg +=
        '<path class="curve" d="' +
        path(s.points.filter((p) => p.t <= curve.tMax).map(pos)) +
        '" stroke="' +
        (s.state === "stable" ? "#a6e2b6" : "#ffba72") +
        '" stroke-width="3" ' +
        (s.state === "unstable" ? 'stroke-dasharray="3 5"' : "") +
        "/>";
    }
    for (const r of roots) {
      const p = pos({ ...r, t: tmg });
      svg += shape(
        {
          shape: r.state === "unstable" ? "diamond" : "dot",
          color: r.state === "unstable" ? "#ffba72" : "#a6e2b6",
        },
        ...p,
      );
    }
    // Label the two front edges of the floor as the camera rotates.
    const frontV = project(0.5, 0, 0)[1] > project(0.5, 1, 0)[1] ? 0 : 1;
    const frontU = project(0, 0.5, 0)[1] > project(1, 0.5, 0)[1] ? 0 : 1;
    const floorAxes = [
      {
        from: project(0, frontV, 0),
        to: project(1, frontV, 0),
        title: "External TMG (0–" + short(curve.tMax) + " µM)",
      },
      {
        from: project(frontU, 0, 0),
        to: project(frontU, 1, 0),
        title: "Internal TMG (0–" + short(xmax) + ")",
      },
    ]
      .map((edge) => ({
        ...edge,
        x: (edge.from[0] + edge.to[0]) / 2,
        y: (edge.from[1] + edge.to[1]) / 2,
        halfWidth: measure(edge.title, "13px Plex, sans-serif") / 2,
      }))
      .sort((a, b) => a.x - b.x);
    for (const [i, edge] of floorAxes.entries()) {
      const { from, to, x, y, title, halfWidth } = edge;
      const side = i === 0 ? Math.min(x, W / 2 - halfWidth - 4) : Math.max(x, W / 2 + halfWidth + 4);
      const labelX = Math.max(halfWidth + 2, Math.min(W - halfWidth - 2, side));
      svg +=
        wire(from, to, "axis") +
        ln(x, y, labelX, H - 21, "axis") +
        text(labelX, H - 6, title, "tick floor-axis");
    }
    svg += wire(project(0, 0, 0), project(0, 0, 1), "axis");
    const label = (p, str, dx, dy) => {
      const [x, y] = p;
      return text(
        Math.max(small ? 49 : 55, Math.min(W - (small ? 49 : 55), x + dx)),
        Math.max(13, Math.min(H - 4, y + dy)),
        str,
        "tick",
      );
    };
    for (const y of [1, 10, 100]) {
      const [x, h] = project(0, 0, z(y));
      svg += ln(x - 3, h, x + 3, h, "axis") + text(x - 5, h + 3, short(y), "space-tick", "end");
    }
    svg +=
      label(project(0, 0, 1), "LacY (log scale)", 0, -12) +
      label(project(plane, 0.83, 1), "T = " + short(tmg) + " µM", 0, -10) +
      "</svg>";
    container.innerHTML = svg;
    return { read: () => null };
  }
  scope.BioCharts = { draw, safe, short };
})(globalThis);
