"""Reproduce the delayed lactose trajectories, enzyme CV maps and LacY histograms."""

import argparse
import json
import math
import time
from pathlib import Path
from random import Random
from tempfile import NamedTemporaryFile

import numpy as np


OBSERVATIONS = Path(__file__).resolve().parents[1] / "data" / "observations.json"
EARLY_RATES = (0.001, 0.01, 0.03)
LATE_RATES = (0.002, 0.1, 0.05)
INITIAL_B = [0.6, 0.8, 1.0, 1.2, 1.4, 1.6]
CURVE_PAIRS = [(5, 500), (20, 200), (100, 50)]


def lactose(quick=False):
    """Integrate the six constant histories in parallel with concentrations in µM."""
    step = 0.1 if quick else 0.05
    per_minute = round(1 / step)
    count = 1000 * per_minute
    states = np.empty((count + 1, 3, len(INITIAL_B)))
    states[0] = [np.full(6, 0.00046), np.array(INITIAL_B) / 1000, np.full(6, 4.27)]
    mu, tau_m, tau_b = 0.0303, 0.1, 2.0
    lag_a, lag_m = round(tau_m / step), round(tau_b / step)
    dilution_a, dilution_m = math.exp(-mu * tau_m), math.exp(-mu * tau_b)

    def slope(state, past_a, past_m):
        m, b, a = state
        induction = 0.0252 * (dilution_a * past_a) ** 2
        dm = 0.997 * (1 + induction) / (7200 + induction) - (0.411 + mu) * m
        db = 0.0166 * dilution_m * past_m - (0.000833 + mu) * b
        da = 17600 * b * 50 / (970 + 50) - 21500 * b * a / (1950 + a) - (0.0135 + mu) * a
        return np.array([dm, db, da])

    # The two delays are integer multiples of the step. Negative indices use
    # the constant history. RK half-stages interpolate the delayed endpoints.
    for i in range(count):
        a0 = states[max(0, i - lag_a), 2]
        a1 = states[max(0, i + 1 - lag_a), 2]
        m0 = states[max(0, i - lag_m), 0]
        m1 = states[max(0, i + 1 - lag_m), 0]
        amid, mmid = (a0 + a1) / 2, (m0 + m1) / 2
        state = states[i]
        k1 = slope(state, a0, m0)
        k2 = slope(state + step * k1 / 2, amid, mmid)
        k3 = slope(state + step * k2 / 2, amid, mmid)
        k4 = slope(state + step * k3, a1, m1)
        states[i + 1] = state + step * (k1 + 2 * k2 + 2 * k3 + k4) / 6
    if not np.isfinite(states).all() or states.min() < 0:
        raise ValueError("The delayed solution left the nonnegative finite domain.")

    enzyme_nm = 1000 * states[::per_minute, 1]
    return {
        "time": list(range(1001)),
        "series": [{"initialB": initial, "b": curve.round(8).tolist()}
                   for initial, curve in zip(INITIAL_B, enzyme_nm.T)],
        "settings": {"internalLactoseUM": 50, "mRNAHistoryNM": 0.46,
                     "allolactoseHistoryNM": 4270, "transcriptionDelayMin": tau_m,
                     "translationDelayMin": tau_b, "stepMin": step, "runs": 6,
                     "history": "M, B and A are constant before time zero."},
        "units": {"time": "min", "initialB": "nM", "b": "nM"},
        "source": {
            "title": "Dynamics and bistability in a reduced model of the lac operon",
            "url": "https://doi.org/10.1063/1.1689451",
            "origin": "Trajectories recomputed from the equations and compared with the archived six-run simulation.",
            "note": "Reduced model, equations 7–9 and Table I. Figure 6 varies the initial enzyme level. The class simulation uses the rounded low-state mRNA and allolactose histories on p. 284.",
            "reproduction": "RK4 method of steps with linear interpolation of the delayed states. Curves are sampled at each whole minute.",
        },
    }


def enzyme_path(enzyme, substrate, end, rates, rng, exponential=False):
    """Return post-reaction product counts for E + S ⇌ ES → E + P."""
    binding, release, catalysis = rates
    complex_count = product = 0
    time = 0.0
    times, products = [0.0], [0]
    while time < end:
        # Conservation gives free E and free S from complex and product counts.
        bind = binding * (enzyme - complex_count) * (substrate - complex_count - product)
        unbind = release * complex_count
        total = bind + unbind + catalysis * complex_count
        if total == 0:
            break
        if exponential:
            wait = rng.exponential(1 / total)
        else:
            u = rng.random()
            wait = -math.log(u) / total if u else math.inf
        time += wait
        if time > end:
            break
        reaction = rng.random() * total
        if reaction < bind:
            complex_count += 1
        elif reaction < bind + unbind:
            complex_count -= 1
        else:
            complex_count -= 1
            product += 1
        times.append(time)
        products.append(product)
    return np.asarray(times), np.asarray(products)


def held(event_t, product, clock):
    """Sample the last state reached at or before each clock time."""
    return product[np.searchsorted(event_t, clock, side="right") - 1]


def event_slice(event_t, center, half_width):
    """Select strictly interior reaction events and skip the initial state in row zero."""
    left = max(1, int(np.searchsorted(event_t, center - half_width, side="right")))
    right = int(np.searchsorted(event_t, center + half_width, side="left"))
    return slice(left, right)


def cv(values):
    if len(values) < 2 or values.mean() <= 0:
        return None
    return round(float(values.std(ddof=1) / values.mean()), 9)


def rate_settings(rates):
    return dict(zip(("binding", "release", "catalysis"), rates))


def snapshot_study(quick):
    enzyme, substrate = list(range(5, 51, 5)), list(range(100, 801, 100))
    clock = [20, 50, 100, 200, 500]
    runs = 8 if quick else 200
    rng = np.random.Generator(np.random.PCG64(1108))
    maps = np.empty((len(clock), len(substrate), len(enzyme)), dtype=object)
    for i, s0 in enumerate(substrate):
        for j, e0 in enumerate(enzyme):
            samples = np.empty((runs, len(clock)), dtype=int)
            for r in range(runs):
                events, p = enzyme_path(e0, s0, clock[-1], EARLY_RATES, rng, exponential=True)
                samples[r] = held(events, p, clock)
            maps[:, i, j] = [cv(col) for col in samples.T]
    return {"times": clock, "enzyme": enzyme, "substrate": substrate, "snapshotCV": maps.tolist(),
            "settings": {"runs": runs, "seed": 1108, "generator": "NumPy PCG64",
                         "rates": rate_settings(EARLY_RATES)},
            "source": "November 6 fixed-time product CV exercise, with five observation times."}


def window_example(quick):
    runs = 20 if quick else 200
    rng = np.random.Generator(np.random.PCG64(1109))
    rows, paths = [], []
    for r in range(1, runs + 1):
        time, p = enzyme_path(10, 300, 110, EARLY_RATES, rng, exponential=True)
        selected = event_slice(time, 100, 2)
        rows.append({"run": r, "snapshot": int(held(time, p, 100)),
                     "eventTimes": time[selected].round(9).tolist(),
                     "products": p[selected].tolist()})
        if r <= 5:
            segment = (time > 90) & (time < 110)
            clock = [90.0, *time[segment], 110.0]
            paths.append({"run": r, "t": np.round(clock, 9).tolist(),
                          "p": held(time, p, clock).tolist()})
    samples = np.array([row["snapshot"] for row in rows])
    return {"time": 100, "halfWidth": 2, "runs": rows, "paths": paths,
            "snapshotMean": float(samples.mean()), "snapshotCV": cv(samples),
            "settings": {"enzyme": 10, "substrate": 300, "runs": runs, "seed": 1109, "generator": "NumPy PCG64",
                         "rates": rate_settings(EARLY_RATES)},
            "source": "November 9 selection example. Every run gives one snapshot and may have zero or more reaction events inside (98, 102)."}


def variability(quick=False):
    enzyme = [5, 10, 20, 30, 50, 75, 100]
    substrate = [50, 100, 200, 300, 400, 500]
    clock = [10, 50, 100, 500, 1500, 5000]
    half_width = 0.5
    end = clock[-1] + half_width
    runs = 8 if quick else 100
    rng = np.random.Generator(np.random.PCG64(1116))
    curve_times = np.unique(np.r_[np.geomspace(1, end, 180), clock])
    curves = {pair: np.zeros(len(curve_times), dtype=int) for pair in CURVE_PAIRS}
    shape = (len(clock), len(substrate), len(enzyme))
    snapshot_cv, event_cv = np.empty(shape, object), np.empty(shape, object)
    event_samples, covered = np.zeros(shape, int), np.zeros(shape, int)

    for i, s0 in enumerate(substrate):
        for j, e0 in enumerate(enzyme):
            records = [[] for _ in clock]
            snapshots = np.empty((runs, len(clock)), dtype=int)
            for r in range(runs):
                events, p = enzyme_path(e0, s0, end, LATE_RATES, rng)
                snapshots[r] = held(events, p, clock)
                if (e0, s0) in curves:
                    curves[e0, s0] += held(events, p, curve_times)
                for k, center in enumerate(clock):
                    sample = p[event_slice(events, center, half_width)]
                    if sample.size:
                        records[k].append(sample)
            for k, group in enumerate(records):
                pooled = np.concatenate(group) if group else np.empty(0)
                covered[k, i, j], event_samples[k, i, j] = len(group), len(pooled)
                event_cv[k, i, j] = cv(pooled)
                snapshot_cv[k, i, j] = cv(snapshots[:, k])

    return {
        "times": clock, "enzyme": enzyme, "substrate": substrate,
        "snapshotCV": snapshot_cv.tolist(), "eventCV": event_cv.tolist(),
        "eventSamples": event_samples.tolist(), "coveredRuns": covered.tolist(),
        "conversion": {"times": curve_times.round(9).tolist(),
                       "series": [{"enzyme": e, "substrate": s,
                                   "percent": (curves[e, s] * 100 / (runs * s)).round(8).tolist()}
                                  for e, s in CURVE_PAIRS]},
        "window": window_example(quick), "originalSnapshot": snapshot_study(quick),
        "settings": {"runs": runs, "seed": 1116, "generator": "NumPy PCG64", "halfWidth": half_width,
                     "rates": rate_settings(LATE_RATES), "species": "P",
                     "arrayOrder": ["time", "substrate", "enzyme"],
                     "selection": "Binding, release and catalysis events strictly inside the centered window all contribute.",
                     "snapshot": "One held product count per run at the indicated time.",
                     "cv": "Sample standard deviation divided by mean. Null denotes fewer than two samples or a zero mean."},
        "units": {"time": "model time units", "enzyme": "molecules", "substrate": "molecules",
                  "product": "molecules", "cv": "dimensionless", "conversion": "% of initial substrate",
                  "binding": "per molecule per model time", "release": "per model time",
                  "catalysis": "per model time"},
        "source": {"title": "Enzyme variability exercises, November 6–16",
                   "origin": "Seeded simulations recomputed from the enzyme reaction model. The full settings reproduce the archived grids, conversion curves and per-run event records.",
                   "note": "The full November 13–16 reference has 100 independent runs per cell. The earlier fixed-time grid and November 9 window example use their own rates and seeds.",
                   "reproduction": "Exact direct stochastic simulation. Earlier exercises use NumPy's exponential sampler. The later grid uses inverse-transform waiting times. Each preserves its original seeded event stream."},
    }


def histograms(quick=False):
    runs = 8 if quick else 120
    alpha, rho, external = 100, 70, 2.5
    beta = 0.123 * external ** 0.6
    end, late_start = 600, 500
    levels = np.empty((runs, end + 1), dtype=int)
    first_internal = np.empty(end + 1, dtype=int)
    uniform = Random(1130).random

    for r in range(runs):
        time, x, y, clock = 0.0, 1, 20, 0
        while clock <= end:
            uptake, loss, synthesis = beta * y, x, alpha * (1 + x * x) / (rho + x * x)
            total = uptake + loss + synthesis + y
            next_time = time - math.log(1 - uniform()) / total
            while clock <= end and clock < next_time:
                levels[r, clock] = y
                if r == 0:
                    first_internal[clock] = x
                clock += 1
            if clock > end:
                break
            event = uniform() * total
            if event < uptake:
                x += 1
            elif event < uptake + loss:
                x -= 1
            elif event < uptake + loss + synthesis:
                y += 1
            else:
                y -= 1
            time = next_time

    edges = np.arange(0, max(100, int(levels.max()) + 10) + 1, 10)
    late = levels[:, late_start:]
    late_counts = np.histogram(late, edges)[0]
    both = (late.min(axis=1) < 10) & (late.max(axis=1) >= 60)
    return {
        "edges": edges.tolist(),
        "snapshots": {str(t): np.histogram(levels[:, t], edges)[0].tolist()
                      for t in (5, 10, 30, 100, 500)},
        "lateCounts": late_counts.tolist(),
        "latePercent": (100 * late_counts / late.size).round(8).tolist(),
        "firstPath": {"time": list(range(end + 1)), "internal": first_internal.tolist(),
                      "lacY": levels[0].tolist()},
        "bothVisits": int(both.sum()), "lateReadings": int(late.size),
        "settings": {"runs": runs, "seed": 1130, "generator": "Python random.Random (MT19937)",
                     "alpha": alpha, "rho": rho,
                     "externalTMG": external, "beta": beta, "start": {"internal": 1, "lacY": 20},
                     "end": end, "lateStart": late_start,
                     "bothVisitsRule": "One count per run with LacY below 10 and at least 60 at sampled whole times 500 through 600, in either order."},
        "units": {"time": "model time units", "externalTMG": "µM", "internal": "model units",
                  "lacY": "model units", "snapshots": "runs", "lateCounts": "readings",
                  "latePercent": "% of equally spaced late readings"},
        "source": {"title": "December 3–4 stochastic TMG exercise",
                   "url": "https://doi.org/10.1038/nature02298",
                   "origin": "A seeded simulation of the classroom jump model, including the five observation times used across the two December exercises.",
                   "note": "The deterministic two-state TMG model supplies the drift. Four unit jumps and their count scale are classroom modeling choices.",
                   "reproduction": "Direct stochastic simulation with the original Python random stream. Successive late readings within a run are correlated."},
    }


EXPERIMENTS = {"lactose": lactose, "variability": variability, "histograms": histograms}


def validate(name, result, quick):
    """Check sample denominators, clock conventions and reference values."""
    if name == "lactose":
        curves = np.array([row["b"] for row in result["series"]])
        np.testing.assert_equal(curves.shape, (6, 1001))
        np.testing.assert_allclose(curves[:, 0], INITIAL_B)
        if not quick:
            np.testing.assert_allclose(curves[:, -1], [0.22970217, 0.23012774, 0.23427580,
                                                        16.40397791, 16.41620312, 16.41673227],
                                       rtol=0, atol=1e-7)
    if name == "variability":
        samples = np.asarray(result["eventSamples"])
        covered = np.asarray(result["coveredRuns"])
        event_cv = np.asarray(result["eventCV"], dtype=float)
        np.testing.assert_equal(samples.shape, (6, 6, 7))
        if (np.any(covered > result["settings"]["runs"]) or np.any(covered > samples)
                or np.any(np.isfinite(event_cv[samples < 2]))):
            raise ValueError("Invalid event-window coverage or CV.")
        rows = result["window"]["runs"]
        for row in rows:
            t = np.asarray(row["eventTimes"])
            if len(t) != len(row["products"]) or np.any((t <= 98) | (t >= 102)):
                raise ValueError("Invalid reaction count or time in the November 9 window.")
        if not quick:
            curves = result["conversion"]
            at100 = [row["percent"][curves["times"].index(100.0)] for row in curves["series"]]
            np.testing.assert_allclose(at100, [4.294, 33.055, 94.68], atol=1e-7)
            np.testing.assert_equal(np.isnan(event_cv).sum(), 95)
            np.testing.assert_equal([rows[i]["products"] for i in (0, 3, 8)],
                                    [[24, 24], [26, 27, 27, 27], []])
    if name == "histograms":
        settings = result["settings"]
        runs = settings["runs"]
        for counts in result["snapshots"].values():
            np.testing.assert_equal((sum(counts), len(counts)), (runs, len(result["edges"]) - 1))
        np.testing.assert_equal(sum(result["lateCounts"]), runs * (settings["end"] - settings["lateStart"] + 1))
        np.testing.assert_allclose(result["latePercent"],
                                   np.asarray(result["lateCounts"]) * 100 / result["lateReadings"],
                                   rtol=0, atol=5.01e-9)
        if not quick:
            np.testing.assert_equal(result["bothVisits"], 38)
            np.testing.assert_equal(result["snapshots"]["500"][0], 38)
            np.testing.assert_equal(sum(result["snapshots"]["500"][6:10]), 65)


def compare_reference(actual, expected, path):
    """Allow floating-point rounding between numerical libraries and platforms."""
    if isinstance(actual, dict):
        if actual.keys() != expected.keys():
            raise ValueError(f"Fields differ at {path}")
        for key in actual:
            compare_reference(actual[key], expected[key], f"{path}.{key}")
    elif isinstance(actual, list):
        if len(actual) != len(expected):
            raise ValueError(f"Lengths differ at {path}")
        for i, (a, b) in enumerate(zip(actual, expected)):
            compare_reference(a, b, f"{path}[{i}]")
    elif isinstance(actual, float):
        if not isinstance(expected, (int, float)) or not math.isclose(actual, expected, rel_tol=0, abs_tol=1e-8):
            raise ValueError(f"{path} differs from the reference ({actual} vs {expected})")
    elif actual != expected:
        raise ValueError(f"{path} differs from the reference ({actual} vs {expected})")


def plot_experiments(data, directory):
    """Export the selected experiments as noninteractive PNG figures."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    directory.mkdir(parents=True, exist_ok=True)

    def save(fig, stem):
        fig.savefig(directory / f"{stem}.png", dpi=150, bbox_inches="tight")
        plt.close(fig)

    if "lactose" in data:
        d = data["lactose"]
        fig, ax = plt.subplots(figsize=(8.5, 4.4), layout="constrained")
        for row in d["series"]:
            ax.plot(d["time"], row["b"], label=f"{row['initialB']:.1f} nM")
        ax.set(title="β-galactosidase at 50 µM internal lactose", yscale="log",
               xlabel="Time (min)", ylabel="β-galactosidase (nM)")
        ax.legend(title="Initial enzyme", ncols=3)
        save(fig, "lactose")
    if "variability" in data:
        d = data["variability"]
        earlier = d["originalSnapshot"]
        for record, key, name, label in [
            (d, "snapshotCV", "snapshotCV", "One clock reading per run"),
            (d, "eventCV", "eventCV", "Pooled event readings"),
            (earlier, "snapshotCV", "november-6-snapshotCV", "November 6 fixed-time study"),
        ]:
            # The early snapshot uses the range of each selected frame. The later
            # six-panel exercise fixes one range across all times for each statistic.
            early = record is earlier
            cmap = plt.get_cmap("viridis" if early else "turbo").with_extremes(bad="#d1d1d1")
            study = np.asarray(record[key], dtype=float)
            fixed_max = np.nanmax(study)
            fig, axes = plt.subplots(2, 3, figsize=(11.5, 6.8), layout="constrained")
            for ax, time, values in zip(axes.flat, record["times"], study):
                finite = values[np.isfinite(values)]
                vmax = (finite.max() if finite.size else 0) if early else fixed_max
                im = ax.imshow(values, origin="lower", aspect="equal", interpolation="nearest",
                               vmin=0, vmax=vmax if vmax > 0 else 1, cmap=cmap)
                ax.set(xticks=range(len(record["enzyme"])), xticklabels=record["enzyme"],
                       yticks=range(len(record["substrate"])), yticklabels=record["substrate"], title=f"t = {time}")
                if early:
                    fig.colorbar(im, ax=ax, shrink=.85)
            for ax in axes.flat[len(record["times"]):]:
                ax.set_visible(False)
            fig.supxlabel("Initial enzyme E₀ (molecules)")
            fig.supylabel("Initial substrate S₀ (molecules)")
            fig.suptitle(f"{label} · product CV")
            if not early:
                fig.colorbar(im, ax=axes, shrink=.8, label="Product CV")
            save(fig, name)

        fig, axes = plt.subplots(1, 2, figsize=(10.5, 4), layout="constrained")
        for row in d["conversion"]["series"]:
            axes[0].plot(d["conversion"]["times"], row["percent"], label=f"{row['enzyme']}, {row['substrate']}")
        axes[0].set(xscale="log", xlabel="Time (model units)", ylabel="Initial substrate converted (%)",
                    title="Mean product at common clock times", ylim=(0, 104))
        axes[0].legend(title="Initial E, S")
        w = d["window"]
        axes[1].axvspan(w["time"] - w["halfWidth"], w["time"] + w["halfWidth"], color="#e6e9ec")
        axes[1].axvline(w["time"], color="#606369", linewidth=1, linestyle=":")
        for path in w["paths"]:
            line, = axes[1].step(path["t"], path["p"], where="post", linewidth=1.2)
            row = w["runs"][path["run"] - 1]
            axes[1].scatter(row["eventTimes"], row["products"], color=line.get_color(), s=14)
        axes[1].set(title="Events inside (98, 102) on five runs", xlabel="Time (model units)",
                    ylabel="Product (molecules)", xlim=(90, 110))
        save(fig, "enzyme-observations")
    if "histograms" in data:
        d = data["histograms"]
        fig, axes = plt.subplots(2, 3, figsize=(10.5, 5.8), layout="constrained")
        for ax, (t, counts) in zip(axes.flat, d["snapshots"].items()):
            ax.stairs(counts, d["edges"], fill=True, color="#267683")
            ax.set(title=f"t = {t}", ylabel="Runs",
                   ylim=(0, max(max(row) for row in d["snapshots"].values()) * 1.08))
        axes.flat[-1].stairs(d["latePercent"], d["edges"], fill=True, color="#a95e42")
        axes.flat[-1].set(title="All readings, t = 500–600", ylabel="Late readings (%)")
        fig.supxlabel("LacY (model units)")
        fig.suptitle(f"LacY in {d['settings']['runs']} independent paths")
        save(fig, "histograms")
        fig, axes = plt.subplots(2, 1, sharex=True, figsize=(9, 5.2), layout="constrained")
        path = d["firstPath"]
        for ax, key, label in zip(axes, ("internal", "lacY"), ("Internal TMG", "LacY")):
            ax.axvspan(d["settings"]["lateStart"], d["settings"]["end"], color="#e6e9ec")
            ax.plot(path["time"], path[key], color="#267683", linewidth=1)
            ax.set(ylabel=f"{label} (model units)", xlim=(0, d["settings"]["end"]))
        axes[0].set_title("First path at equally spaced observations")
        axes[1].set_xlabel("Time (model units)")
        save(fig, "histogram-trajectory")


def write_json(data, destination):
    payload = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n",
                                delete=False, dir=destination.parent) as stream:
            temporary = Path(stream.name)
            stream.write(payload + "\n")
        temporary.replace(destination)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("experiment", choices=["all", *EXPERIMENTS], nargs="?", default="all")
    parser.add_argument("--quick", action="store_true",
                        help="Use smaller stochastic ensembles and a 0.1-minute DDE step.")
    parser.add_argument("--output", type=Path, help="Write the selected sections as JSON.")
    parser.add_argument("--plots", type=Path, help="Save PNGs in this directory (requires Matplotlib).")
    parser.add_argument("--check", action="store_true",
                        help="Compare the recomputed full settings with the bundled observations.")
    args = parser.parse_args()
    if args.check and args.quick:
        parser.error("--check requires the full reference settings")
    if args.output and args.output.resolve() == OBSERVATIONS and (args.quick or args.experiment != "all"):
        parser.error("Choose a separate output file for a subset of the reference experiments.")
    names = EXPERIMENTS if args.experiment == "all" else [args.experiment]
    reference = json.loads(OBSERVATIONS.read_text(encoding="utf-8")) if args.check else None
    data = {}
    for name in names:
        start = time.perf_counter()
        data[name] = EXPERIMENTS[name](quick=args.quick)
        validate(name, data[name], args.quick)
        if reference is not None:
            compare_reference(data[name], reference[name], name)
        print(f"{name} passed ({time.perf_counter() - start:.2f} s)", flush=True)
    if args.output:
        write_json(data, args.output)
    if args.plots:
        plot_experiments(data, args.plots)


if __name__ == "__main__":
    main()
