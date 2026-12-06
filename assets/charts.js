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
  function tint(p) {
    const stops = [
      [48, 79, 73],
      [90, 126, 106],
      [163, 184, 130],
      [242, 209, 143],
    ];
    const t = Math.max(0, Math.min(1, p)) * (stops.length - 1),
      i = Math.min(stops.length - 2, Math.floor(t));
    return "rgb(" + stops[i].map((a, j) => Math.round(a + (stops[i + 1][j] - a) * (t - i))).join(",") + ")";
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
    const width = Math.max(260, Math.round(container.getBoundingClientRect().width) || 730);
    const small = width < 480,
      height = small ? 254 : Math.min(356, Math.max(287, Math.round(width * 0.38)));
    if (fig.space) return drawSpace(container, fig, width, height, angle);
    const left = small ? 48 : 64,
      right = small ? 13 : 23,
      top = 26,
      bottom = 45;
    const w = width - left - right,
      h = height - top - bottom;
    const hm = fig.heat,
      discrete = hm && hm.kind === "cv",
      base = fig.lines;
    let xd = fig.xDomain || measuredRange(base, 0),
      yd = fig.yDomain || measuredRange(base, 1);
    if (hm) {
      xd = discrete ? [-0.5, hm.xs.length - 0.5] : [hm.xs[0], hm.xs.at(-1)];
      yd = discrete ? [-0.5, hm.ys.length - 0.5] : [hm.ys[0], hm.ys.at(-1)];
    }
    if (fig.bars) yd = [0, Math.max(1, ...fig.bars.map((v) => v.value)) * 1.13];
    if (!fig.yDomain && !hm && !fig.bars) {
      const span = Math.max(1e-3, yd[1] - yd[0]);
      yd = [Math.min(0, yd[0] - 0.04 * span), yd[1] + 0.09 * span];
    }
    if (xd[1] <= xd[0]) xd = [xd[0], xd[0] + 1];
    if (yd[1] <= yd[0]) yd = [yd[0], yd[0] + 1];
    const ax = axis([], xd, fig.xLog),
      ay = axis([], yd, fig.yLog);
    const px = (x) => left + ax.at(x) * w,
      py = (y) => top + (1 - ay.at(y)) * h;
    const xt = discrete ? hm.xs.map((_, i) => i) : fig.xTicks || ticks(...xd, small ? 4 : 7);
    const yt = discrete ? hm.ys.map((_, i) => i) : fig.yTicks || ticks(...yd, 5);
    let svg =
      '<svg viewBox="0 0 ' +
      width +
      " " +
      height +
      '" role="img" aria-label="' +
      safe(fig.title) +
      '"><title>' +
      safe(fig.title) +
      '</title><defs><clipPath id="plot-bounds"><rect x="' +
      left +
      '" y="' +
      top +
      '" width="' +
      w +
      '" height="' +
      h +
      '"/></clipPath></defs>';
    for (const v of yt)
      svg +=
        ln(left, py(v), left + w, py(v), "grid") +
        text(left - 8, py(v) + 4, discrete ? hm.ys[v] : short(v), "tick", "end");
    for (const v of xt) {
      if (discrete && small && xt.length > 7 && v % 2 && v !== xt.at(-1)) continue;
      svg +=
        ln(px(v), top + h, px(v), top + h + 4, "axis") +
        text(px(v), top + h + 18, discrete ? hm.xs[v] : short(v), "tick");
    }
    svg += '<g clip-path="url(#plot-bounds)">';
    for (const band of fig.bands || (fig.band ? [fig.band] : []))
      svg +=
        '<rect x="' +
        px(band[0]) +
        '" y="' +
        top +
        '" width="' +
        (px(band[1]) - px(band[0])) +
        '" height="' +
        h +
        '" fill="#d8af76" opacity=".17"/>';
    if (hm?.kind === "basin") {
      // Centers are evenly spaced in log coordinates. Merge adjacent cells of the same class.
      const cellW = w / (hm.xs.length - 1),
        cellH = h / (hm.ys.length - 1);
      for (let i = 0; i < hm.ys.length; i++) {
        const row = hm.z[i];
        for (let start = 0; start < row.length; ) {
          let end = start + 1;
          while (end < row.length && row[end] === row[start]) end++;
          const color = row[start] === null ? "#65716d" : row[start] ? "#80a78c" : "#355751";
          svg +=
            '<rect x="' +
            num(px(hm.xs[start]) - cellW / 2) +
            '" y="' +
            num(py(hm.ys[i]) - cellH / 2) +
            '" width="' +
            num((end - start) * cellW + 0.15) +
            '" height="' +
            num(cellH + 0.15) +
            '" fill="' +
            color +
            '"/>';
          start = end;
        }
      }
    } else if (hm) {
      for (let i = 0; i < hm.ys.length; i++) {
        for (let j = 0; j < hm.xs.length; j++) {
          const v = hm.z[i][j];
          const color = v === null ? "#65716d" : tint((v - hm.min) / (hm.max - hm.min || 1));
          const details = hm.detail
            ? " · " + hm.detail.samples[i][j] + " events from " + hm.detail.runs[i][j] + " runs"
            : "";
          const tip =
            "E₀ " +
            hm.xs[j] +
            ", S₀ " +
            hm.ys[i] +
            " · CV " +
            (v === null ? "undefined" : short(v)) +
            details;
          svg +=
            '<rect x="' +
            num(px(j - 0.5)) +
            '" y="' +
            num(py(i + 0.5)) +
            '" width="' +
            num(w / hm.xs.length + 0.15) +
            '" height="' +
            num(h / hm.ys.length + 0.15) +
            '" fill="' +
            color +
            '" stroke="#233d35" stroke-width=".7"><title>' +
            safe(tip) +
            "</title></rect>";
        }
      }
    }
    if (fig.zero) svg += ln(left, py(0), left + w, py(0), "zero");
    if (fig.vertical) svg += ln(px(fig.vertical.value), top, px(fig.vertical.value), top + h, "slice");
    if (fig.bars)
      for (const b of fig.bars) {
        const x = px(b.left) + 1,
          y = py(b.value);
        svg +=
          '<rect x="' +
          num(x) +
          '" y="' +
          num(y) +
          '" width="' +
          num(Math.max(0.5, px(b.right) - x - 1)) +
          '" height="' +
          num(py(0) - y) +
          '" fill="#b6ddaa"><title>' +
          safe(b.left + "–" + (b.right - 1) + " · " + short(b.value)) +
          "</title></rect>";
      }
    for (const l of base)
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
      if (Number.isFinite(x) && Number.isFinite(y)) svg += shape(m, x, y);
    }
    svg += "</g>" + ln(left, top, left, top + h, "axis") + ln(left, top + h, left + w, top + h, "axis");
    if (fig.vertical) {
      const label = fig.vertical.label,
        x = Math.max(left + 31, Math.min(left + w - 32, px(fig.vertical.value))),
        bw = label.length * 6 + 14;
      svg +=
        '<rect x="' +
        num(x - bw / 2) +
        '" y="2" width="' +
        bw +
        '" height="18" rx="2" fill="#99471e"/>' +
        text(x, 15, label, "slice-label");
    }
    const yLabel = fig.yLog ? fig.yLabel.replace(" (relative units)", "") + " · log scale" : fig.yLabel;
    svg +=
      text(left + w / 2, height - 3, fig.xLabel, "axis-label") +
      text(
        0,
        0,
        yLabel,
        "axis-label",
        "middle",
        'transform="translate(' + (small ? 13 : 16) + "," + num(top + h / 2) + ') rotate(-90)"',
      ) +
      "</svg>";
    container.innerHTML = svg;
    return {
      read: (x, y) =>
        x < left || x > left + w || y < top || y > top + h
          ? null
          : [ax.back((x - left) / w), ay.back(1 - (y - top) / h)],
    };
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
      return [W / 2 + a * Math.min(W * 0.55, 380), H * 0.83 - b * H * 0.17 - q * H * 0.6];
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
      'Z" fill="#d8a063" fill-opacity=".15" stroke="#cc9a64" stroke-dasharray="4 3"/>';
    for (const s of curve.segments) {
      svg +=
        '<path class="curve" d="' +
        path(s.points.filter((p) => p.t <= curve.tMax).map(pos)) +
        '" stroke="' +
        (s.state === "stable" ? "#b6ddaa" : "#e3e9c9") +
        '" stroke-width="3" ' +
        (s.state === "unstable" ? 'stroke-dasharray="3 5"' : "") +
        "/>";
    }
    for (const r of roots) {
      const p = pos({ ...r, t: tmg });
      svg += shape(
        {
          shape: r.state === "unstable" ? "diamond" : "dot",
          color: r.state === "unstable" ? "#f0ba7a" : "#b6ddaa",
        },
        ...p,
      );
    }
    for (const [a, b] of [
      [
        [0, 0, 0],
        [1, 0, 0],
      ],
      [
        [0, 0, 0],
        [0, 1, 0],
      ],
      [
        [0, 0, 0],
        [0, 0, 1],
      ],
    ])
      svg += wire(project(...a), project(...b), "axis");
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
      label(project(0.91, 0, 0), "External TMG (0–" + short(curve.tMax) + " µM)", 0, 17) +
      label(project(0, 0.92, 0), "Internal TMG (0–" + short(xmax) + ")", 0, 19) +
      label(project(0, 0, 1), "LacY (log scale)", 0, -12) +
      label(project(plane, 0.83, 1), "T = " + short(tmg) + " µM", 0, -10) +
      "</svg>";
    container.innerHTML = svg;
    return { read: () => null };
  }
  scope.BioCharts = { draw, safe, short };
})(globalThis);
