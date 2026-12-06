/* Deterministic balances and unit-jump teaching models. Time is scaled unless a dataset states otherwise. */
(function (scope) {
  "use strict";
  const ALPHA = 100;
  const beta = (t) => 0.123 * Math.pow(t, 0.6);
  const external = (b) => Math.pow(b / 0.123, 1 / 0.6);
  const expression = (x, rho) => (ALPHA * (1 + x * x)) / (rho + x * x);
  const interval = (a, b, count) => Array.from({ length: count }, (_, i) => a + ((b - a) * i) / (count - 1));

  function equilibrium(tmg, rho) {
    if (!(tmg >= 0 && rho > 0))
      throw new RangeError("External TMG must be nonnegative and repression positive.");
    const b = beta(tmg),
      A = ALPHA * b;
    if (!b) return [{ x: 0, y: ALPHA / rho, state: "stable" }];
    const poly = (x) => ((x - A) * x + rho) * x - A;
    const scale = (x) => 1 + Math.abs(x * x * x) + A * x * x + rho * x + A;
    const turning = A * A - 3 * rho;
    const knots = [0];
    if (turning > 0) knots.push((A - Math.sqrt(turning)) / 3, (A + Math.sqrt(turning)) / 3);
    knots.push(A + Math.sqrt(rho) + 2);
    const roots = [];
    const add = (x) => {
      if (roots.some((z) => Math.abs(x - z) < 1e-6 * (1 + x))) return;
      roots.push(x);
    };
    // Splitting at the extrema retains tangencies where the cubic does not change sign.
    for (let i = 0; i < knots.length; i++) {
      let x = knots[i];
      if (Math.abs(poly(x)) <= 2e-13 * scale(x)) add(x);
      if (i === 0) continue;
      let lo = knots[i - 1],
        hi = x,
        flo = poly(lo);
      if (Math.abs(flo) < 2e-13 * scale(lo) || Math.abs(poly(hi)) < 2e-13 * scale(hi) || flo * poly(hi) >= 0)
        continue;
      for (let k = 0; k < 60; k++) {
        const mid = (hi + lo) / 2;
        if (flo * poly(mid) <= 0) hi = mid;
        else {
          lo = mid;
          flo = poly(lo);
        }
      }
      add((lo + hi) / 2);
    }
    return roots
      .sort((a, c) => a - c)
      .map((x) => {
        const determinant = 1 - (b * 2 * ALPHA * x * (rho - 1)) / (rho + x * x) ** 2;
        return {
          x,
          y: expression(x, rho),
          state: Math.abs(determinant) < 1e-6 ? "critical" : determinant > 0 ? "stable" : "unstable",
        };
      });
  }

  function folds(rho) {
    if (rho <= 9) return [];
    const d = Math.sqrt((rho - 1) * (rho - 9));
    return [-1, 1].map((sign) => {
      const x = Math.sqrt((rho - 3 + sign * d) / 2),
        y = expression(x, rho);
      return { x, y, t: external(x / y) };
    });
  }

  function equilibriumCurve(rho, domain = 40) {
    const f = folds(rho);
    const tMax = Math.max(domain, ...f.map((p) => p.t * 1.12));
    const end = ALPHA * beta(tMax) + 2;
    const ends = [0, ...f.map((v) => v.x), end];
    const segments = ends.slice(1).map((to, j) => ({
      state: f.length && j === 1 ? "unstable" : "stable",
      points: interval(0, 1, 151).map((p) => {
        const x = ends[j] + (to - ends[j]) * p;
        const y = expression(x, rho);
        return { x, y, t: external(x / y) };
      }),
    }));
    return { segments, folds: f, tMax };
  }

  function repressionCurve(tmg) {
    const b = beta(tmg);
    return interval(0, 1, 1001).map((z) => {
      const y = 0.25 * Math.pow(400, z),
        x = b * y;
      const rho = ALPHA / y + b * b * y * (ALPHA - y);
      const det = 1 - (b * 2 * ALPHA * x * (rho - 1)) / (rho + x * x) ** 2;
      return { rho, y, x, state: det < 0 ? "unstable" : "stable" };
    });
  }

  function integrate(rhs, initial, horizon, step, sample) {
    const values = initial.slice(),
      out = [[0, ...values]];
    const k1 = [],
      k2 = [],
      k3 = [],
      k4 = [],
      work = [];
    const stride = Math.max(1, Math.round(sample / step)),
      count = Math.ceil(horizon / step);
    for (let k = 1; k <= count; k++) {
      const dt = Math.min(step, horizon - (k - 1) * step);
      rhs(values, k1);
      for (let j = 0; j < values.length; j++) work[j] = values[j] + (dt * k1[j]) / 2;
      rhs(work, k2);
      for (let j = 0; j < values.length; j++) work[j] = values[j] + (dt * k2[j]) / 2;
      rhs(work, k3);
      for (let j = 0; j < values.length; j++) work[j] = values[j] + dt * k3[j];
      rhs(work, k4);
      for (let j = 0; j < values.length; j++) values[j] += (dt * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])) / 6;
      if (k % stride === 0 || k === count) out.push([Math.min(k * step, horizon), ...values]);
    }
    return out;
  }

  function lacPath(tmg, rho, x0, y0, duration = 30) {
    const b = beta(tmg);
    return integrate(
      ([x, y], d) => {
        d[0] = b * y - x;
        d[1] = expression(x, rho) - y;
      },
      [x0, y0],
      duration,
      0.04,
      0.16,
    );
  }

  // Both map exercises use independent starts. A short fixed RK4 step resolves
  // the two equations over the same observation horizons as the class scripts.
  function mapEndpoint(b, rho, x, y, horizon) {
    const h = 0.16,
      steps = Math.round(horizon / h);
    for (let k = 0; k < steps; k++) {
      const a = b * y - x,
        c = expression(x, rho) - y;
      if (Math.abs(a) < 1e-12 && Math.abs(c) < 1e-12) break;
      const x1 = x + (h * a) / 2,
        y1 = y + (h * c) / 2,
        a1 = b * y1 - x1,
        c1 = expression(x1, rho) - y1;
      const x2 = x + (h * a1) / 2,
        y2 = y + (h * c1) / 2,
        a2 = b * y2 - x2,
        c2 = expression(x2, rho) - y2;
      const x3 = x + h * a2,
        y3 = y + h * c2;
      x += (h * (a + 2 * a1 + 2 * a2 + b * y3 - x3)) / 6;
      y += (h * (c + 2 * c1 + 2 * c2 + expression(x3, rho) - y3)) / 6;
    }
    return [x, y];
  }
  let lastBasin, outcomeMaps;
  function basin(tmg, rho, n = 61) {
    if (lastBasin && lastBasin.tmg === tmg && lastBasin.rho === rho && lastBasin.n === n) return lastBasin;
    const xs = interval(-2, 2, n).map((e) => 10 ** e),
      ys = interval(-2, 2.2, n).map((e) => 10 ** e);
    const b = beta(tmg),
      roots = equilibrium(tmg, rho),
      targets = roots.filter((q) => q.state === "stable");
    const turning = folds(rho)[0]?.x ?? Infinity;
    const classes = [],
      values = [];
    for (const y0 of ys) {
      const labels = [],
        levels = [];
      for (const x0 of xs) {
        const [x, y] = mapEndpoint(b, rho, x0, y0, 80);
        const hit = targets.find((q) => Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) < 0.001);
        labels.push(hit ? (hit.x <= turning ? 0 : 1) : null);
        levels.push(hit?.y ?? null);
      }
      classes.push(labels);
      values.push(levels);
    }
    lastBasin = { tmg, rho, n, xs, ys, classes, values, roots, turning };
    return lastBasin;
  }
  function finalLacYMaps() {
    if (outcomeMaps) return outcomeMaps;
    const grid = interval(-2, 2.3, 11).map((e) => 10 ** e),
      rho = 167.1;
    outcomeMaps = [1, 10, 40].map((tmg) => {
      const b = beta(tmg);
      const z = grid.map((y0) =>
        grid.map((x0) => {
          const [x, y] = mapEndpoint(b, rho, x0, y0, 200);
          return Math.max(Math.abs(b * y - x), Math.abs(expression(x, rho) - y)) < 1e-6 ? y : null;
        }),
      );
      return { tmg, xs: grid, ys: grid, z };
    });
    return outcomeMaps;
  }

  function enzymeSeries(inhibitor, substrate = 10, horizon = 30) {
    // E + ES + EI = 1, S + ES + P = S₀ and I + EI = I₀.
    return integrate(
      ([c, ei, p], d) => {
        const e = 1 - c - ei,
          s = substrate - c - p,
          i = inhibitor - ei;
        d[0] = e * s - 2 * c;
        d[1] = e * i - ei;
        d[2] = c;
      },
      [0, 0, 0],
      horizon,
      0.005,
      0.1,
    );
  }
  function enzymeRate(s, i) {
    return s / (2 * (1 + i) + s);
  }

  function twoSubstrateRate(a, b, ordered, ka = 2) {
    // K2=0.5, K3=1. Detailed balance sets K4=K1*K2/K3.
    return (a * b) / (0.5 * ka + 0.5 * a + (ordered ? 0 : 0.5 * ka * b) + a * b);
  }
  function bindingSeries(a0, b0, ordered, ka = 2) {
    // Concentration units; kcat=1, E0=0.1. Reversible binding is faster than turnover.
    const enzyme = 0.1,
      speed = 12;
    const full = integrate(
      ([ea, eb, eab, p], d) => {
        const a = a0 - p - ea - eab,
          b = b0 - p - eb - eab,
          e = enzyme - ea - eb - eab;
        const j1 = speed * (e * a - ka * ea),
          j2 = speed * (ea * b - 0.5 * eab);
        const j3 = ordered ? 0 : speed * (e * b - eb),
          j4 = ordered ? 0 : speed * (eb * a - 0.5 * ka * eab);
        d[0] = j1 - j2;
        d[1] = j3 - j4;
        d[2] = j2 + j4 - eab;
        d[3] = eab;
      },
      [0, 0, 0, 0],
      30,
      0.002,
      0.1,
    );
    const reduced = integrate(
      ([p], d) => {
        d[0] = enzyme * twoSubstrateRate(Math.max(0, a0 - p), Math.max(0, b0 - p), ordered, ka);
      },
      [0],
      30,
      0.01,
      0.1,
    );
    return { full, reduced };
  }

  function seeded(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296;
    };
  }
  function firstProduct(a, b, ordered, seed = 25, runs = 400, ka = 2) {
    // One enzyme in a reservoir at fixed free A and B concentrations.
    const rng = seeded(seed),
      times = [];
    let bFirst = 0;
    for (let r = 0; r < runs; r++) {
      let state = 0,
        t = 0,
        first = true;
      while (state !== 4) {
        const transitions =
          state === 0
            ? [
                [1, 12 * a],
                [2, ordered ? 0 : 12 * b],
              ]
            : state === 1
              ? [
                  [0, 12 * ka],
                  [3, 12 * b],
                ]
              : state === 2
                ? [
                    [0, 12],
                    [3, 12 * a],
                  ]
                : [
                    [1, 6],
                    [2, ordered ? 0 : 6 * ka],
                    [4, 1],
                  ];
        const rate = transitions.reduce((sum, p) => sum + p[1], 0);
        t -= Math.log(rng()) / rate;
        let draw = rng() * rate;
        for (const [next, weight] of transitions) {
          draw -= weight;
          if (draw < 0) {
            state = next;
            break;
          }
        }
        if (first && state === 2) bFirst++;
        first = false;
      }
      times.push(t);
    }
    return { times, bFirst };
  }
  function pulsePair(tmg, rho, x0, y0, gap, { first = true, second = true } = {}) {
    // Segment boundaries are integration endpoints, even when a pulse is omitted.
    const schedule = [
      [3, tmg],
      [2, first ? tmg + 10 : tmg],
      [gap, tmg],
      [2, second ? tmg + 10 : tmg],
      [23 - gap, tmg],
    ];
    const timeSeries = [[0, x0, y0]];
    let t = 0,
      x = x0,
      y = y0;
    for (const [duration, input] of schedule) {
      if (duration <= 0) continue;
      const rows = lacPath(input, rho, x, y, duration);
      for (const [local, xi, yi] of rows.slice(1)) timeSeries.push([t + local, xi, yi]);
      [, x, y] = rows.at(-1);
      t += duration;
    }
    return timeSeries;
  }
  const networks = {
    chain: {
      initial: [300, 0, 0],
      changes: [
        [-1, 1, 0],
        [0, -1, 1],
      ],
      rates: ([a, b]) => [0.05 * a, 0.03 * b],
    },
    enzyme: {
      initial: [50, 300, 0, 0],
      changes: [
        [-1, -1, 1, 0],
        [1, 1, -1, 0],
        [1, 0, -1, 1],
      ],
      rates: ([e, s, c]) => [0.001 * e * s, 0.01 * c, 0.03 * c],
    },
  };
  function ssa(initial, changes, rates, clock, random) {
    let at = 0,
      next = 0;
    const state = initial.slice(),
      observations = [];
    while (next < clock.length) {
      const prop = rates(state),
        total = prop.reduce((s, v) => s + v, 0);
      const eventTime = total > 0 ? at - Math.log(random()) / total : Infinity;
      while (next < clock.length && clock[next] < eventTime) {
        observations.push([clock[next], ...state]);
        next++;
      }
      if (next === clock.length) break;
      let threshold = random() * total,
        j = 0;
      while (j + 1 < prop.length && (threshold -= prop[j]) >= 0) j++;
      changes[j].forEach((v, i) => {
        state[i] += v;
      });
      at = eventTime;
    }
    return observations;
  }
  function reactionExample(kind, seed = 29) {
    const net = networks[kind === "fixed" ? "enzyme" : kind],
      horizon = kind === "chain" ? 140 : 160;
    const clock = interval(0, horizon, 281);
    const paths =
      kind === "fixed"
        ? fourOutcomes(net, clock, seeded(seed))
        : ssa(net.initial, net.changes, net.rates, clock, seeded(seed));
    const ode = integrate(
      (z, d) => {
        const rates = net.rates(z);
        for (let j = 0; j < z.length; j++) d[j] = rates.reduce((a, v, i) => a + v * net.changes[i][j], 0);
      },
      net.initial,
      horizon,
      0.04,
      0.2,
    );
    return { paths, ode };
  }
  function fourOutcomes(net, clock, rng) {
    const state = net.initial.slice(),
      history = [[0, ...state]],
      dt = 0.005;
    let tick = 0;
    for (const t of clock.slice(1)) {
      while ((tick + 1) * dt <= t + 1e-12) {
        const probabilities = net.rates(state).map((v) => v * dt);
        let u = rng();
        for (let j = 0; j < probabilities.length; j++) {
          u -= probabilities[j];
          if (u < 0) {
            net.changes[j].forEach((d, i) => {
              state[i] += d;
            });
            break;
          }
        }
        tick++;
      }
      history.push([t, ...state]);
    }
    return history;
  }
  function lacEnsemble(tmg, rho, initialY, seed, runs = 8) {
    const b = beta(tmg),
      rng = seeded(seed),
      grid = interval(0, 30, 241);
    const changes = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const rates = ([x, y]) => [b * y, x, expression(x, rho), y];
    return {
      paths: Array.from({ length: runs }, () => ssa([1, initialY], changes, rates, grid, rng)),
      ode: lacPath(tmg, rho, 1, initialY),
    };
  }
  const api = {
    ALPHA,
    beta,
    external,
    expression,
    interval,
    equilibrium,
    folds,
    equilibriumCurve,
    repressionCurve,
    lacPath,
    basin,
    finalLacYMaps,
    enzymeSeries,
    enzymeRate,
    twoSubstrateRate,
    bindingSeries,
    firstProduct,
    pulsePair,
    seeded,
    ssa,
    reactionExample,
    lacEnsemble,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else scope.BioModels = api;
})(globalThis);
