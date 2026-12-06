"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const m = require("../experiments/models");
const { catalog, settingsFor, compute } = require("../experiments/figures");
const data = require("../data/observations.json");
const near = (a, b, tol = 1e-7) => assert.ok(Math.abs(a - b) < tol, a + " differs from " + b);

test("reference S-curve, folds and stability", () => {
  const roots = m.equilibrium(10, 167.1);
  assert.deepEqual(
    roots.map((r) => r.state),
    ["stable", "unstable", "stable"],
  );
  [0.66066164, 6.82328629, 92.51605207].forEach((y, i) => near(roots[i].y, y));
  for (const q of roots) {
    near(q.x, m.beta(10) * q.y);
    near(q.y, m.expression(q.x, 167.1));
  }
  const fold = m
    .folds(167.1)
    .map((q) => q.t)
    .sort((a, b) => a - b);
  near(fold[0], 3.4144225);
  near(fold[1], 24.60972876);
  for (const t of fold)
    assert.deepEqual(
      m
        .equilibrium(t, 167.1)
        .map((q) => q.state)
        .sort(),
      ["critical", "stable"],
    );
  for (const t of [0, 1, 30, 40]) assert.equal(m.equilibrium(t, 167.1).length, 1);
  assert.deepEqual(m.folds(9), []);
});
test("class cubic and repression are equivalent across the sampled branches", () => {
  for (const rho of [7, 9, 20, 70, 167.1, 250]) {
    for (const s of m.equilibriumCurve(rho).segments)
      for (const { x, y, t } of s.points) {
        const b = m.beta(t);
        near(b * b * y * y * y - 100 * b * b * y * y + rho * y - 100, 0, 1e-6);
        near(x, b * y, 1e-8);
      }
  }
  const levels = m.equilibrium(2.5, 70);
  [1.59, 17.01, 81.4].forEach((v, i) => near(levels[i].y, v, 0.01));
});
test("basin and long trajectories agree on both sides of the boundary", () => {
  const rows = m.lacPath(10, 167.1, 1, 1, 100),
    other = m.lacPath(10, 167.1, 1, 20, 100);
  near(rows.at(-1)[2], 0.66066164, 1e-5);
  near(other.at(-1)[2], 92.51605207, 1e-5);
  const grid = m.basin(10, 167.1);
  assert.equal(grid.values.flat().filter((v) => v !== null && v < 40).length, 1867);
  assert.equal(grid.values.flat().filter((v) => v > 40).length, 1854);
  assert.ok(grid.values[0][0] < 1);
  assert.ok(grid.values.at(-1).at(-1) > 90);
});
test("class basin encoding and the final-LacY comparison", () => {
  const grid = m.basin(10, 167.1);
  const { createHash } = require("node:crypto");
  // The archived 61 by 61 reference labels each endpoint 0, 1 or 2.
  const bytes = Buffer.from(grid.classes.flat().map((v) => (v === null ? 0 : v + 1)));
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    "fda300a6b70f80df800318cdf1598fa44a75c61bf1923b242c288de7e88ed599",
  );
  const e = catalog.find((e) => e.id === "feedback"),
    s = settingsFor(e, "oct23");
  const original = compute(e.id, "basin", s);
  assert.deepEqual(original.lines, []);
  assert.deepEqual(
    original.markers.map((q) => q.label),
    ["Low attractor", "High attractor"],
  );
  assert.equal(compute(e.id, "basin", { ...s, trace: "on" }).lines.length, 1);
  const panels = m.finalLacYMaps();
  assert.deepEqual(
    panels.map((p) => p.tmg),
    [1, 10, 40],
  );
  assert.ok(panels.every((p) => p.z.flat().length === 121 && p.z.flat().every(Number.isFinite)));
  assert.ok(Math.max(...panels[0].z.flat()) < 1);
  assert.ok(Math.min(...panels[2].z.flat()) > 90);
});
test("snapshot and event CV use their respective class scales", () => {
  const e = catalog.find((e) => e.id === "variability");
  const maxima = [0.832056992, 0.416398366, 0.275741231, 0.195368662, 0.118561116];
  data.variability.originalSnapshot.times.forEach((t, i) => {
    const fig = compute(e.id, "original", { time: String(t) }, data);
    near(fig.heat.max, maxima[i], 1e-9);
    assert.equal(fig.heat.palette, "viridis");
  });
  for (const view of ["pooled", "snapshot"]) {
    const grids = data.variability.times.map((t) => compute(e.id, view, { time: String(t) }, data).heat);
    assert.ok(grids.every((g) => g.max === grids[0].max && g.palette === "turbo"));
  }
});
test("both path counts use one experiment and older links retain their settings", () => {
  const e = catalog.find((e) => e.id === "paths");
  assert.equal(e.presets.length, 1);
  assert.equal(settingsFor(e, "nov19").runs, 4);
  assert.equal(settingsFor(e, "nov20").runs, 50);
  const cmd = spawnSync(
    process.execPath,
    [
      path.join(__dirname, "../experiments/run.cjs"),
      "paths",
      "--preset",
      "nov20",
      "--seed",
      "33",
      "--runs",
      "3",
    ],
    { encoding: "utf8" },
  );
  assert.equal(cmd.status, 0);
  const result = JSON.parse(cmd.stdout);
  assert.deepEqual([result.settings.seed, result.settings.runs], [33, 3]);
});
test("closed enzyme balances and two-substrate product limits", () => {
  for (const [t, c, ei, p] of m.enzymeSeries(2, 10)) {
    assert.ok(t >= 0 && Math.min(c, ei, p, 1 - c - ei, 10 - c - p, 2 - ei) > -1e-6);
  }
  near(m.enzymeRate(2, 0), 0.5);
  near(m.enzymeRate(2, 1), 1 / 3);
  for (const ordered of [true, false]) {
    const h = m.bindingSeries(2, 3, ordered);
    for (const [, ea, eb, eab, p] of h.full)
      assert.ok(Math.min(0.1 - ea - eb - eab, 2 - ea - eab - p, 3 - eb - eab - p, ea, eb, eab, p) > -1e-6);
    assert.ok(h.full.at(-1)[4] > 0 && h.reduced.at(-1)[1] < 2);
  }
});
test("exploratory first-event and paired-pulse comparisons", () => {
  assert.equal(m.firstProduct(2, 3, true, 25, 40).bFirst, 0);
  const a = m.firstProduct(2, 3, false),
    b = m.firstProduct(2, 3, false);
  assert.deepEqual(a, b);
  assert.ok(a.bFirst > 180 && a.bFirst < 290);
  assert.ok(a.times.every((t) => t > 0));
  const p = m.pulsePair(3, 167.1, 1, 4, 4);
  near(p.at(-1)[0], 30);
  assert.ok(p.every((r, i) => !i || r[0] > p[i - 1][0]));
});
test("pulse contributions use time-matched input histories", () => {
  for (const gap of [0, 4, 12]) {
    const settings = { tmg: 3, x0: 1, y0: 4, gap };
    const f = compute("feedback", "pulses", settings);
    const [both, first, second, base] = f.lines.map((l) => l.points);
    assert.equal(both.length, base.length);
    for (let i = 0; i < both.length; i++) {
      const t = both[i][0];
      assert.equal(t, first[i][0]);
      assert.equal(t, second[i][0]);
      assert.equal(t, base[i][0]);
      if (t <= 5 + gap) {
        near(both[i][1], first[i][1]);
        near(second[i][1], base[i][1]);
      }
    }
    const i = both.findIndex(([t]) => Math.abs(t - (7 + gap)) < 1e-10);
    assert.ok(i > 0);
    near(Number(f.readings[0].value), second[i][1] - base[i][1], 0.000501);
    near(Number(f.readings[1].value), both[i][1] - first[i][1], 0.000501);
  }
});
test("the stable-state gap follows the plotted coordinate", () => {
  const params = { tmg: 2.5, rho: 70 };
  assert.match(compute("repression", "residual", params).note, /17\.012 internal-TMG/);
  assert.match(compute("repression", "sweep", params).note, /79\.81 LacY/);
});
test("exact and fixed-step paths conserve integer molecule pools", () => {
  for (const kind of ["chain", "enzyme", "fixed"]) {
    const h = m.reactionExample(kind, 29);
    assert.deepEqual(h.paths, m.reactionExample(kind, 29).paths);
    for (const [, a, b, c, d] of h.paths) {
      for (const n of [a, b, c, ...(d === undefined ? [] : [d])]) assert.ok(n >= 0 && Number.isInteger(n));
      if (kind === "chain") assert.equal(a + b + c, 300);
      else {
        assert.equal(a + c, 50);
        assert.equal(b + c + d, 300);
      }
    }
  }
  const h = m.lacEnsemble(10, 167.1, 20, 19, 4);
  assert.ok(h.paths.every((p) => p[0].join() === "0,1,20"));
  assert.notDeepEqual(h.paths[0], h.paths[1]);
});
test("saved classroom distributions and delayed endpoints", () => {
  const h = data.histograms,
    v = data.variability;
  for (const c of Object.values(h.snapshots))
    assert.equal(
      c.reduce((a, b) => a + b, 0),
      120,
    );
  assert.equal(h.snapshots["500"][0], 38);
  assert.equal(
    h.snapshots["500"].slice(6, 10).reduce((a, b) => a + b, 0),
    65,
  );
  assert.equal(h.bothVisits, 38);
  assert.equal(
    h.lateCounts.reduce((a, b) => a + b, 0),
    12120,
  );
  near(
    h.latePercent.reduce((a, b) => a + b, 0),
    100,
    1e-6,
  );
  assert.equal(v.eventCV.flat(2).filter((x) => x === null).length, 95);
  assert.deepEqual(v.times, [10, 50, 100, 500, 1500, 5000]);
  assert.equal(v.window.runs.length, 200);
  assert.ok(v.window.runs.every((r) => r.eventTimes.every((t) => t > 98 && t < 102)));
  assert.equal(data.lactose.time.length, 1001);
  assert.ok(data.lactose.series.slice(0, 3).every((s) => s.b.at(-1) < 0.25));
  assert.ok(data.lactose.series.slice(3).every((s) => s.b.at(-1) > 16.4));
});
test("every dated preset and every graph type yields finite, exportable data", () => {
  for (const e of catalog) {
    for (const p of [...e.presets, ...Object.keys(e.views).map((view) => ({ ...e.presets[0], view }))]) {
      const fig = compute(e.id, p.view, settingsFor(e, p.id), data);
      assert.ok(fig.title && fig.xLabel && fig.yLabel && fig.readings.length);
      for (const l of fig.lines) assert.ok(l.points.length && l.points.flat().every(Number.isFinite), e.id);
      assert.ok(fig.lines.length || fig.heat || fig.panels || fig.bars);
    }
  }
});
test("command line export uses the same selected settings", () => {
  const script = path.join(__dirname, "../experiments/run.cjs");
  const cli = spawnSync(process.execPath, [script, "s-curve", "--tmg", "7.5"], { encoding: "utf8" });
  assert.equal(cli.status, 0, cli.stderr);
  const o = JSON.parse(cli.stdout);
  assert.deepEqual(o.figure.roots, m.equilibrium(7.5, 167.1));
  assert.equal(spawnSync(process.execPath, [script, "s-curve", "--tmg", "-1"]).status, 1);
  assert.equal(
    spawnSync(process.execPath, [script, "variability", "--preset", "nov06", "--time", "20"]).status,
    0,
  );
});
