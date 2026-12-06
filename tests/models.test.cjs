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
      assert.ok(fig.lines.length || fig.heat || fig.bars);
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
