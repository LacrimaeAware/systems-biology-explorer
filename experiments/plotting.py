"""Matplotlib figures for the TMG, enzyme and lactose experiments."""

import numpy as np
import matplotlib.pyplot as plt


def save_figure(fig, destination):
    fig.savefig(destination, dpi=170, bbox_inches="tight")


def equilibrium_figure(tmg, rho, view, segments, limits, equilibria, max_internal):
    spatial = view == "3d"
    sweep = view == "repression"
    fig = plt.figure(figsize=(8, 5.1), layout="constrained")
    ax = fig.add_subplot(111, projection="3d" if spatial else None)
    green, rust = "#35684f", "#a5542a"
    for horizontal, internal, expression, unstable in segments:
        coords = (horizontal, internal, np.log10(expression)) if spatial else (horizontal, expression)
        ax.plot(*coords, linestyle="--" if unstable else "-", color=rust if unstable else green)

    selected = rho if sweep else tmg
    if spatial:
        internal, height = np.meshgrid([0, max_internal], [-0.46, 2.12])
        ax.plot_surface(np.full_like(internal, tmg), internal, height, color=rust, alpha=0.15)
        ax.set(ylabel="Internal TMG (scaled)", zlabel="log₁₀(LacY)")
    else:
        ax.axvline(selected, color="#888878", ls=":")
        ax.set(ylabel="Steady-state LacY (relative units)", yscale="log", ylim=(0.35, 135))
    for x, y, state in equilibria:
        coords = (selected, x, np.log10(y)) if spatial else (selected, y)
        mark = {"stable": "o", "unstable": "D", "fold": "s"}[state]
        ax.scatter(*coords, marker=mark, color=green if state == "stable" else rust, zorder=4)
    ax.set(
        xlabel="Repression, ρ" if sweep else "External TMG (µM)",
        xlim=limits,
        title=f"TMG equilibrium branches · T = {tmg:g} µM, ρ = {rho:g}",
    )
    return fig


def plot_experiments(data, directory):
    """Export the selected experiments as noninteractive PNG figures."""
    plt.switch_backend("Agg")

    directory.mkdir(parents=True, exist_ok=True)

    def save(fig, stem):
        save_figure(fig, directory / f"{stem}.png")
        plt.close(fig)

    if "lactose" in data:
        d = data["lactose"]
        fig, ax = plt.subplots(figsize=(8.5, 4.4), layout="constrained")
        for row in d["series"]:
            ax.plot(d["time"], row["b"], label=f"{row['initialB']:.1f} nM")
        ax.set(
            title="β-galactosidase at 50 µM internal lactose",
            yscale="log",
            xlabel="Time (min)",
            ylabel="β-galactosidase (nM)",
        )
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
                im = ax.imshow(
                    values,
                    origin="lower",
                    aspect="equal",
                    interpolation="nearest",
                    vmin=0,
                    vmax=vmax if vmax > 0 else 1,
                    cmap=cmap,
                )
                ax.set(
                    xticks=range(len(record["enzyme"])),
                    xticklabels=record["enzyme"],
                    yticks=range(len(record["substrate"])),
                    yticklabels=record["substrate"],
                    title=f"t = {time}",
                )
                if early:
                    fig.colorbar(im, ax=ax, shrink=0.85)
            for ax in axes.flat[len(record["times"]) :]:
                ax.set_visible(False)
            fig.supxlabel("Initial enzyme E₀ (molecules)")
            fig.supylabel("Initial substrate S₀ (molecules)")
            fig.suptitle(f"{label} · product CV")
            if not early:
                fig.colorbar(im, ax=axes, shrink=0.8, label="Product CV")
            save(fig, name)

        fig, axes = plt.subplots(1, 2, figsize=(10.5, 4), layout="constrained")
        for row in d["conversion"]["series"]:
            axes[0].plot(
                d["conversion"]["times"], row["percent"], label=f"{row['enzyme']}, {row['substrate']}"
            )
        axes[0].set(
            xscale="log",
            xlabel="Time (model units)",
            ylabel="Initial substrate converted (%)",
            title="Mean product at common clock times",
            ylim=(0, 104),
        )
        axes[0].legend(title="Initial E, S")
        w = d["window"]
        axes[1].axvspan(w["time"] - w["halfWidth"], w["time"] + w["halfWidth"], color="#e6e9ec")
        axes[1].axvline(w["time"], color="#606369", linewidth=1, linestyle=":")
        for path in w["paths"]:
            (line,) = axes[1].step(path["t"], path["p"], where="post", linewidth=1.2)
            row = w["runs"][path["run"] - 1]
            axes[1].scatter(row["eventTimes"], row["products"], color=line.get_color(), s=14)
        axes[1].set(
            title="Events inside (98, 102) on five runs",
            xlabel="Time (model units)",
            ylabel="Product (molecules)",
            xlim=(90, 110),
        )
        save(fig, "enzyme-observations")
    if "histograms" in data:
        d = data["histograms"]
        fig, axes = plt.subplots(2, 3, figsize=(10.5, 5.8), layout="constrained")
        for ax, (t, counts) in zip(axes.flat, d["snapshots"].items()):
            ax.stairs(counts, d["edges"], fill=True, color="#267683")
            ax.set(
                title=f"t = {t}",
                ylabel="Runs",
                ylim=(0, max(max(row) for row in d["snapshots"].values()) * 1.08),
            )
        axes.flat[-1].stairs(d["latePercent"], d["edges"], fill=True, color="#a95e42")
        axes.flat[-1].set(title="All readings, t = 500–600", ylabel="Late readings (%)")
        fig.supxlabel("LacY (model units)")
        fig.suptitle(f"LacY in {d['settings']['runs']} independent paths")
        save(fig, "histograms")
        fig, axes = plt.subplots(2, 1, sharex=True, figsize=(9, 5.2), layout="constrained")
        path = d["firstPath"]
        for ax, key, label in zip(axes, ("internal", "lacY"), ("Internal TMG", "LacY")):
            ax.axvspan(d["settings"]["lateStart"], d["settings"]["end"], color="#e6e9ec")
            ax.step(path["time"], path[key], where="post", color="#267683", linewidth=1)
            ax.set(ylabel=f"{label} (model units)", xlim=(0, d["settings"]["end"]))
        axes[0].set_title("First path at equally spaced observations")
        axes[1].set_xlabel("Time (model units)")
        save(fig, "histogram-trajectory")
