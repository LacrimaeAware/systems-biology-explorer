(function (scope) {
  "use strict";
  const model = typeof module === "undefined" ? scope.BioModels : require("./models.js");
  const catalog = typeof module === "undefined" ? scope.BioCatalog : require("../assets/catalog.js");
  const MINT = "#b6ddaa",
    GOLD = "#f0ba7a",
    LIGHT = "#e3e9c9",
    BLUE = "#8bc5ce",
    PINK = "#e5a5a1";
  const fmt = (v, n = 2) => Number(v.toFixed(n)).toLocaleString("en-US", { maximumFractionDigits: n });
  const pairs = (x, y) => x.map((v, i) => [v, y[i]]);
  const col = (arr, k) => arr.map((r) => [r[0], r[k]]);
  const line = (label, points, color = MINT, extra = {}) => ({ label, points, color, ...extra });
  const marker = (x, y, shape = "dot", color = MINT) => ({ x, y, shape, color });
  const info = (label, value) => ({ label, value: String(value) });
  function settingsFor(entry, preset) {
    const selected = entry.presets.find((p) => p.id === preset) || entry.presets[0];
    return Object.assign(Object.fromEntries(entry.controls.map((c) => [c.key, c.value])), selected.settings);
  }
  function compute(id, view, s, data) {
    const base = { title: "", xLabel: "", yLabel: "", lines: [], markers: [], readings: [], note: "" };
    const complete = (obj) => Object.assign(base, obj);
    if (id === "s-curve" || id === "repression") {
      const roots = model.equilibrium(s.tmg, s.rho);
      const stableRoots = roots.filter((q) => q.state === "stable");
      const levels = roots.map((q) =>
        info(
          q.state === "unstable"
            ? "Unstable LacY"
            : q.state === "critical"
              ? "Fold LacY"
              : stableRoots.length < 2
                ? "Stable LacY"
                : q === stableRoots[0]
                  ? "Low stable LacY"
                  : "High stable LacY",
          fmt(q.y),
        ),
      );
      const key = [
        { label: "Stable", color: MINT },
        { label: "Unstable", color: LIGHT, dash: true },
        { label: "Input slice", color: GOLD, dash: true },
      ];
      const points = roots.map((q) =>
        marker(
          id === "s-curve" ? s.tmg : s.rho,
          q.y,
          q.state === "unstable" ? "diamond" : "dot",
          q.state === "unstable" ? GOLD : MINT,
        ),
      );
      if (id === "s-curve") {
        if (view === "polynomial") {
          const b = model.beta(s.tmg),
            poly = (y) => s.rho * b * y - b * b * y * y + b ** 3 * y ** 3;
          return complete({
            title: "Class polynomial vs. LacY",
            xLabel: "LacY (relative units)",
            yLabel: "Polynomial value",
            xDomain: [0, 100],
            lines: [
              line(
                "Class polynomial",
                model.interval(0, 100, 251).map((y) => [y, poly(y)]),
              ),
            ],
            readings: [info("Uptake, β", fmt(b, 4)), info("Repression, ρ", fmt(s.rho))],
            note: "This exercise evaluates the requested polynomial directly. The equilibrium view solves the model’s steady-state balance.",
          });
        }
        const curve = model.equilibriumCurve(s.rho),
          space = view === "space";
        const foldValues = curve.folds.map((p) => p.t).sort((a, b) => a - b);
        return complete({
          title: space ? "A slice through the equilibrium curve" : "Steady-state LacY vs. external TMG",
          xLabel: "External TMG (µM)",
          yLabel: "Steady-state LacY (relative units)",
          xDomain: [0, curve.tMax],
          yDomain: [0.35, 131],
          yLog: true,
          yTicks: [0.5, 1, 3, 10, 30, 100],
          lines: curve.segments.map((b) =>
            line(
              b.state,
              b.points.map((p) => [p.t, p.y]),
              b.state === "stable" ? MINT : LIGHT,
              { dash: b.state === "unstable" },
            ),
          ),
          legend: key,
          markers: points,
          vertical: { value: s.tmg, label: "T = " + fmt(s.tmg, 1) + " µM" },
          roots,
          space: space ? { curve, roots, tmg: s.tmg } : null,
          readings: levels,
          note: foldValues.length
            ? "Two stable states coexist between " +
              fmt(foldValues[0]) +
              " and " +
              fmt(foldValues[1]) +
              " µM."
            : "This repression setting gives a single equilibrium branch.",
        });
      }
      const stable = roots.filter((q) => q.state === "stable");
      const note =
        stable.length > 1
          ? "The stable states differ by " + fmt(stable.at(-1).y - stable[0].y) + " LacY units."
          : "This input has " +
            roots.length +
            " distinct equilibrium " +
            (roots.length === 1 ? "level." : "levels.");
      if (view === "residual") {
        const right = Math.max(25, roots.at(-1).x * 1.2),
          b = model.beta(s.tmg);
        return complete({
          title: "Net internal TMG change on the LacY nullcline",
          xLabel: "Internal TMG (scaled)",
          yLabel: "Net change in internal TMG",
          xDomain: [0, right],
          lines: [
            line(
              "Balance",
              model.interval(0, right, 360).map((x) => [x, b * model.expression(x, s.rho) - x]),
            ),
          ],
          zero: true,
          markers: roots.map((q) =>
            marker(q.x, 0, q.state === "unstable" ? "diamond" : "dot", q.state === "unstable" ? GOLD : MINT),
          ),
          readings: levels,
          note,
        });
      }
      const groups = [];
      for (const pt of model.repressionCurve(s.tmg)) {
        if (!groups.length || pt.state !== groups.at(-1).state) groups.push({ state: pt.state, points: [] });
        groups.at(-1).points.push([pt.rho, pt.y]);
      }
      const lo = Math.min(20, s.rho),
        hi = Math.max(135, s.rho * 1.24, model.beta(s.tmg) ** 2 * 2500 + 18);
      return complete({
        title: "Steady-state LacY vs. repression",
        xLabel: "Repression, ρ",
        yLabel: "Steady-state LacY (relative units)",
        xDomain: [lo, hi],
        yDomain: [0.4, 130],
        yLog: true,
        yTicks: [0.5, 1, 3, 10, 30, 100],
        lines: groups.map((g) =>
          line(g.state, g.points, g.state === "stable" ? MINT : LIGHT, { dash: g.state === "unstable" }),
        ),
        legend: key.map((k, i) => (i === 2 ? { ...k, label: "Selected ρ" } : k)),
        markers: points,
        vertical: { value: s.rho, label: "ρ = " + fmt(s.rho, 1) },
        readings: levels,
        note,
      });
    }
    if (id === "enzyme") {
      const { substrate: S, inhibitor: I } = s;
      if (view === "rate") {
        const grid = model.interval(0, Math.max(25, S * 1.1), 151),
          rate = model.enzymeRate(S, I);
        return complete({
          title: "Initial rate vs. free substrate",
          xLabel: "Free substrate",
          yLabel: "Rate / maximum rate",
          yDomain: [0, 1],
          lines: [
            line(
              "Selected inhibitor",
              grid.map((x) => [x, model.enzymeRate(x, I)]),
            ),
            line(
              "No inhibitor",
              grid.map((x) => [x, model.enzymeRate(x, 0)]),
              GOLD,
              { dash: true },
            ),
          ],
          markers: [marker(S, rate)],
          readings: [info("Relative rate", fmt(rate, 3)), info("Apparent Kₘ", fmt(2 * (1 + I)))],
          note: "The marker evaluates the rate at the selected substrate level.",
        });
      }
      if (view === "progress") {
        const levels = [...new Set([0, 0.5, 2, 10, I])],
          histories = levels.map((i) => model.enzymeSeries(i, S));
        const lines = histories.map((h, j) =>
          line(
            "I₀ = " + fmt(levels[j]),
            col(h, 3),
            levels[j] === I ? MINT : [BLUE, LIGHT, GOLD, PINK][j % 4],
            { width: levels[j] === I ? 3.3 : 1.8, dash: levels[j] !== I },
          ),
        );
        const picked = histories[levels.indexOf(I)];
        return complete({
          title: "Competitive inhibition slows product formation",
          xLabel: "Time (model units)",
          yLabel: "Product concentration",
          lines,
          readings: [
            info("I₀ selected", fmt(I)),
            info("Product at t = 10", fmt(picked.find((r) => Math.abs(r[0] - 10) < 1e-8)[3])),
          ],
          note: "The solid path uses the selected starting inhibitor. The classroom comparison used I₀ = 0, 0.5, 2 and 10.",
        });
      }
      const history = model.enzymeSeries(I, S, view === "balance" ? 140 : 30),
        last = history.at(-1);
      if (view === "balance")
        return complete({
          title: "Substrate conversion in a closed system",
          xLabel: "Time (model units)",
          yLabel: "Concentration (model units)",
          lines: [
            line(
              "Free substrate",
              history.map(([t, c, , p]) => [t, S - c - p]),
              GOLD,
            ),
            line("Product", col(history, 3)),
            line("ES", col(history, 1), BLUE),
            line(
              "Free enzyme",
              history.map(([t, c, ei]) => [t, 1 - c - ei]),
              LIGHT,
              { dash: true },
            ),
          ],
          readings: [info("Total substrate", fmt(S)), info("Final product", fmt(last[3]))],
          note: "Each product molecule consumes one substrate. Free substrate, bound substrate and product sum to S₀.",
        });
      const scaled = view === "scaled";
      return complete({
        title: scaled ? "Concentration balances in scaled variables" : "Product and bound enzyme over time",
        xLabel: scaled ? "Scaled time, τ = kcat t" : "Time (model units)",
        yLabel: scaled ? "Scaled concentration" : "Concentration (model units)",
        lines: scaled
          ? [
              line("Product / E₀", col(history, 3)),
              line("ES / E₀", col(history, 1), GOLD),
              line(
                "Free S / S₀",
                history.map(([t, c, , p]) => [t, (S - c - p) / S]),
                BLUE,
              ),
            ]
          : [
              line("Product", col(history, 3)),
              line("ES", col(history, 1), GOLD),
              line("EI", col(history, 2), BLUE),
            ],
        readings: [info("Final product", fmt(last[3])), info("Initial substrate", fmt(S))],
        note: scaled
          ? "E₀ and kcat equal one here. Free substrate is divided by S₀."
          : "Free and bound enzyme together sum to E₀ = 1 throughout the run.",
      });
    }
    if (id === "binding") {
      const ordered = s.order === "ordered",
        rate = model.twoSubstrateRate(s.a, s.b, ordered, s.ka);
      if (view === "events") {
        const sample = model.firstProduct(s.a, s.b, ordered, 25, 400, s.ka);
        const times = sample.times.slice().sort((a, b) => a - b),
          n = times.length;
        return complete({
          title: "Time until the first product molecule",
          xLabel: "Waiting time (model units)",
          yLabel: "Runs with product (%)",
          yDomain: [0, 103],
          lines: [
            line("Cumulative fraction", [[0, 0], ...times.map((t, i) => [t, (100 * (i + 1)) / n])], MINT, {
              step: true,
            }),
          ],
          readings: [
            info("B bound first", sample.bFirst + " / " + n),
            info("Median wait", fmt((times[n / 2 - 1] + times[n / 2]) / 2, 3)),
          ],
          note: "Exploratory preset. Each run follows one enzyme until turnover, with free substrates held fixed and seed 25.",
        });
      }
      if (view === "rate") {
        const grid = model.interval(0, 9, 121);
        return complete({
          title: "Two-substrate response at fixed B",
          xLabel: "Free substrate A",
          yLabel: "Rate / maximum rate",
          yDomain: [0, 1],
          lines: [
            line(
              "Either first",
              grid.map((a) => [a, model.twoSubstrateRate(a, s.b, false, s.ka)]),
            ),
            line(
              "A first",
              grid.map((a) => [a, model.twoSubstrateRate(a, s.b, true, s.ka)]),
              GOLD,
              { dash: true },
            ),
          ],
          markers: [marker(s.a, rate, "dot", ordered ? GOLD : MINT)],
          readings: [
            info("Selected mechanism", ordered ? "A first" : "Either first"),
            info("Relative rate", fmt(rate, 3)),
          ],
          note: "Only the ternary complex EAB can turn over. The dot marks the selected mechanism.",
        });
      }
      const h = model.bindingSeries(s.a, s.b, ordered, s.ka);
      return complete({
        title: "Product from elementary binding and a reduced rate law",
        xLabel: "Time (model units)",
        yLabel: "Product concentration",
        lines: [
          line("Elementary reactions", col(h.full, 4)),
          line("Reduced rate law", col(h.reduced, 1), GOLD, { dash: true }),
        ],
        readings: [
          info("Full model · final P", fmt(h.full.at(-1)[4], 3)),
          info("Reduced · final P", fmt(h.reduced.at(-1)[1], 3)),
        ],
        note: "Both integrations start with the same substrate totals and no bound enzyme.",
      });
    }
    if (id === "feedback") {
      if (view === "pulses") {
        const h = model.pulsePair(s.tmg, 167.1, s.x0, s.y0, s.gap),
          base = model.lacPath(s.tmg, 167.1, s.x0, s.y0, 30);
        return complete({
          title: "LacY response to two equal TMG pulses",
          xLabel: "Time (model units)",
          yLabel: "LacY (relative units)",
          lines: [line("Two pulses", col(h, 2)), line("Constant input", col(base, 2), GOLD, { dash: true })],
          bands: [
            [3, 5],
            [5 + s.gap, 7 + s.gap],
          ],
          readings: [info("TMG during pulses", fmt(s.tmg + 10) + " µM"), info("Gap", fmt(s.gap))],
          note: "Exploratory preset based on the perturbation question. Each shaded pulse adds 10 µM external TMG for two time units.",
        });
      }
      const who = model.lacPath(s.tmg, 167.1, s.x0, s.y0, 45);
      const ref = model.lacPath(s.tmg, 167.1, 1, 1, 45);
      const readings = [
        info("Selected start", fmt(s.x0) + ", " + fmt(s.y0)),
        info("LacY at τ = 45", fmt(who.at(-1)[2])),
      ];
      if (view === "basin") {
        const a = model.basin(s.tmg, 167.1);
        const z = a.values.map((row) => row.map((v) => (v === null ? null : v > 40 ? 1 : 0)));
        return complete({
          title: "Where each initial state ends up",
          xLabel: "Initial internal TMG (log scale)",
          yLabel: "Initial LacY (relative units)",
          xLog: true,
          yLog: true,
          xTicks: [0.01, 0.1, 1, 10, 100],
          yTicks: [0.01, 0.1, 1, 10, 100],
          heat: { xs: a.xs, ys: a.ys, z, kind: "basin", min: 0, max: 1 },
          lines: [
            line(
              "Selected trajectory",
              who.map((r) => [r[1], r[2]]),
              LIGHT,
            ),
          ],
          markers: [
            ...a.roots.map((q) =>
              marker(
                q.x,
                q.y,
                q.state === "unstable" ? "diamond" : "dot",
                q.state === "unstable" ? GOLD : LIGHT,
              ),
            ),
            marker(s.x0, s.y0, "ring", GOLD),
          ],
          readings,
          note: "Select a starting point to follow its trajectory. Circles mark stable equilibria. A diamond marks the saddle when two stable states coexist.",
          legend: [
            { color: "#355751", label: "Low state" },
            { color: "#80a78c", label: "High state" },
            { color: LIGHT, label: "Trajectory" },
          ],
        });
      }
      return complete({
        title: "LacY from two starting states",
        xLabel: "Time (model units)",
        yLabel: "LacY (relative units)",
        lines: [
          line("Selected start", col(who, 2)),
          line("Reference start (1, 1)", col(ref, 2), GOLD, { dash: true }),
        ],
        readings,
        note: "Both trajectories have the same maintained external TMG and repression ρ = 167.1.",
      });
    }
    if (id === "lactose") {
      const d = data.lactose,
        chosen = d.series.find((a) => String(a.initialB) === String(s.start)) || d.series[0];
      return complete({
        title: "β-galactosidase at fixed internal lactose",
        xLabel: "Time (minutes)",
        yLabel: "β-galactosidase (nM)",
        yDomain: [0.16, 22],
        yLog: true,
        yTicks: [0.2, 0.5, 1, 2, 5, 10, 20],
        lines: [...d.series.filter((q) => q !== chosen), chosen].map((q) =>
          line(fmt(q.initialB, 1) + " nM", pairs(d.time, q.b), q === chosen ? MINT : BLUE, {
            opacity: q === chosen ? 1 : 0.48,
            width: q === chosen ? 3.4 : 1.3,
          }),
        ),
        legend: [
          { label: "Selected history", color: MINT },
          { label: "Other starts", color: BLUE },
        ],
        readings: [
          info("Initial enzyme", fmt(chosen.initialB, 1) + " nM"),
          info("Final enzyme", fmt(chosen.b.at(-1)) + " nM"),
        ],
        note: "Histories starting at 1.0 and 1.2 nM end on different branches.",
      });
    }
    if (id === "reactions") {
      const chain = view === "chain",
        h = model.reactionExample(view, s.seed),
        index = chain ? 2 : 4;
      return complete({
        title: chain ? "Intermediate B in the reaction chain" : "Enzyme product counts over time",
        xLabel: "Time (model units)",
        yLabel: chain ? "Intermediate B (molecules)" : "Product P (molecules)",
        lines: [
          line(view === "fixed" ? "Fixed-step path" : "Exact SSA path", col(h.paths, index), MINT, {
            step: true,
          }),
          line("Deterministic ODE", col(h.ode, index), GOLD, { dash: true }),
        ],
        readings: [info("Final count", h.paths.at(-1)[index]), info("Seed", s.seed)],
        note:
          view === "fixed"
            ? "Each 0.005-unit step allows at most one reaction."
            : chain
              ? "Every reaction preserves the total A + B + C = 300."
              : "The smooth ODE gives a deterministic reference for the sample path.",
      });
    }
    if (id === "variability") {
      const d = data.variability,
        t = Number(s.time);
      if (view === "window") {
        const w = d.window;
        return complete({
          title: "Events inside a centered time window",
          xLabel: "Time (model units)",
          yLabel: "Product P (molecules)",
          xDomain: [90, 110],
          lines: w.paths.map((p, i) =>
            line("Run " + p.run, pairs(p.t, p.p), [MINT, GOLD, BLUE, PINK, LIGHT][i], { step: true }),
          ),
          band: [w.time - w.halfWidth, w.time + w.halfWidth],
          vertical: { value: w.time, label: "t = 100" },
          readings: [info("Selection", "98 < t < 102"), info("Snapshot CV", fmt(w.snapshotCV, 3))],
          note: "Five paths are shown. The snapshot statistic uses one reading from each of 200 independent runs.",
        });
      }
      if (view === "conversion") {
        const a = d.conversion;
        return complete({
          title: "Product conversion at three starting pairs",
          xLabel: "Time (model units, log scale)",
          yLabel: "Product / initial substrate (%)",
          xDomain: [1, 5000],
          xLog: true,
          xTicks: [1, 10, 100, 1000, 5000],
          yDomain: [0, 104],
          lines: a.series.map((q, i) =>
            line(
              "E₀ " + q.enzyme + " · S₀ " + q.substrate,
              pairs(a.times, q.percent).filter((p) => p[0] > 0),
              [MINT, GOLD, BLUE][i],
            ),
          ),
          vertical: { value: t, label: "t = " + fmt(t, 0) },
          readings: [info("Runs per pair", d.settings.runs), info("Selected time", fmt(t, 0))],
          note: "Mean product at a shared clock time, expressed as a percentage of each starting substrate count.",
        });
      }
      const early = view === "original",
        a = early ? d.originalSnapshot : d,
        k = a.times.indexOf(t);
      if (k < 0) throw Error("This observation time is outside the selected sweep.");
      const pooled = view === "pooled",
        all = pooled ? a.eventCV : a.snapshotCV,
        z = all[k];
      const max = Math.max(...all.flat(2).filter(Number.isFinite));
      const finite = z.flat().filter(Number.isFinite);
      return complete({
        title: pooled
          ? "CV from events within the time window"
          : "CV across independent clock-time snapshots",
        xLabel: "Initial enzyme (molecules)",
        yLabel: "Initial substrate (molecules)",
        heat: {
          xs: a.enzyme,
          ys: a.substrate,
          z,
          min: 0,
          max,
          kind: "cv",
          detail: pooled ? { samples: a.eventSamples[k], runs: a.coveredRuns[k] } : null,
        },
        legend: [],
        readings: [
          info("Runs per pair", a.settings.runs),
          info("Finite cells", finite.length + " / " + z.flat().length),
        ],
        note: pooled
          ? "Events inside t ± 0.5 contribute. The color scale is shared across this sweep’s time points."
          : "Each cell uses one held product count per independent run at the selected time.",
      });
    }
    if (id === "paths") {
      const h = model.lacEnsemble(s.tmg, 167.1, 20, s.seed, s.runs);
      return complete({
        title: "Independent LacY paths and the deterministic solution",
        xLabel: "Time (model units)",
        yLabel: "LacY (teaching count scale)",
        lines: [
          ...h.paths.map((q, i) =>
            line("Run " + (i + 1), col(q, 2), MINT, {
              step: true,
              opacity: s.runs > 12 ? 0.21 : 0.65,
              width: 1.25,
            }),
          ),
          line("Deterministic ODE", col(h.ode, 2), PINK, { width: 3 }),
        ],
        legend: [
          { label: "Stochastic paths", color: MINT },
          { label: "Deterministic ODE", color: PINK },
        ],
        readings: [info("Independent runs", s.runs), info("Starting LacY", 20)],
        note: "Every path begins at the same point. Changing the seed gives another reproducible set of paths.",
      });
    }
    const h = data.histograms;
    const readings = [
      info("Independent runs", h.settings.runs),
      info("Visited both ranges", h.bothVisits + " / " + h.settings.runs),
    ];
    if (view === "trace")
      return complete({
        title: "The first run in the population",
        xLabel: "Time (model units)",
        yLabel: "Level (teaching count scale)",
        lines: [
          line("LacY", pairs(h.firstPath.time, h.firstPath.lacY), MINT, { step: true }),
          line("Internal TMG", pairs(h.firstPath.time, h.firstPath.internal), GOLD, { step: true }),
        ],
        band: [500, 600],
        readings,
        note: "The shaded interval covers the 101 readings used in the late-window distribution.",
      });
    const late = view === "late",
      counts = late ? h.latePercent : h.snapshots[s.time];
    return complete({
      title: late ? "LacY across the late sampling window" : "LacY counts at time " + s.time,
      xLabel: "LacY (bins of 10)",
      yLabel: late ? "Share of late readings (%)" : "Independent runs",
      bars: counts.map((v, i) => ({ left: h.edges[i], right: h.edges[i + 1], value: v })),
      xDomain: [h.edges[0], h.edges.at(-1)],
      readings: late
        ? [info("Late readings", h.lateReadings.toLocaleString("en-US")), readings[1]]
        : readings,
      note: late
        ? "Each of 120 runs contributes one observation at every whole time from 500 through 600."
        : "Each of the 120 independent runs contributes one observation at this time.",
    });
  }
  const api = { catalog, compute, settingsFor, fmt };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else scope.BioFigures = api;
})(globalThis);
