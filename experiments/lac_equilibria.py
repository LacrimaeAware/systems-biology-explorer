"""Plot the TMG equilibrium branches, a fixed-input slice, or a repression sweep."""

import argparse
import numpy as np

ALPHA = 100.0


def expression(x, rho):
    return ALPHA * (1 + x * x) / (rho + x * x)


def uptake(tmg):
    return 0.123 * tmg**0.6


def fold_points(rho):
    if rho <= 9:
        return []
    d = np.sqrt((rho - 1) * (rho - 9))
    x = np.sqrt((rho - 3 + np.array([-d, d])) / 2)
    y = expression(x, rho)
    return list(zip(x, y, (x / y / 0.123) ** (1 / 0.6)))


def equilibria(tmg, rho):
    beta = uptake(tmg)
    roots = np.roots([1, -ALPHA * beta, rho, -ALPHA * beta])
    real = sorted(
        max(0.0, z.real) for z in roots if abs(z.imag) < 1e-6 * (1 + abs(z.real)) and z.real >= -1e-8
    )
    result = []
    for x in real:
        if result and abs(x - result[-1][0]) < 1e-6 * (1 + x):
            continue
        det = 1 - beta * 2 * ALPHA * x * (rho - 1) / (rho + x * x) ** 2
        state = "fold" if abs(det) < 1e-6 else "stable" if det > 0 else "unstable"
        result.append((x, expression(x, rho), state))
    return result


def draw(tmg, rho, view):
    if __package__:
        from .plotting import equilibrium_figure
    else:
        from plotting import equilibrium_figure

    if view not in {"curve", "3d", "repression"}:
        raise ValueError("Unknown equilibrium view.")
    folds = fold_points(rho)
    beta = uptake(tmg)
    t_max = max([40, tmg * 1.08, *(point[2] * 1.12 for point in folds)])
    max_internal = ALPHA * uptake(t_max)
    segments = []
    if view == "repression":
        y = np.geomspace(0.35, ALPHA, 2400)
        x = beta * y
        repression = ALPHA / y + beta**2 * y * (ALPHA - y)
        unstable = 1 - beta * 2 * ALPHA * x * (repression - 1) / (repression + x * x) ** 2 < 0
        for mask, saddle in [(~unstable, False), (unstable, True)]:
            segments.append((np.where(mask, repression, np.nan), x, y, saddle))
        limits = (min(20, rho), max(135, rho * 1.24, beta**2 * 2500 + 18))
    else:
        bounds = [0, *(point[0] for point in folds), max_internal + 2]
        for i, (start, end) in enumerate(zip(bounds, bounds[1:])):
            x = np.linspace(start, end, 600)
            y = expression(x, rho)
            t = (x / y / 0.123) ** (1 / 0.6)
            keep = t <= t_max
            segments.append((t[keep], x[keep], y[keep], bool(folds) and i == 1))
        limits = (0, t_max)
    return equilibrium_figure(tmg, rho, view, segments, limits, equilibria(tmg, rho), max_internal)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tmg", type=float, default=10)
    parser.add_argument("--rho", type=float, default=167.1)
    parser.add_argument("--view", choices=["curve", "3d", "repression"], default="curve")
    parser.add_argument("--save", metavar="FIGURE")
    args = parser.parse_args()
    if not np.isfinite(args.tmg) or not np.isfinite(args.rho) or args.tmg < 0 or args.rho <= 0:
        parser.error("Use finite nonnegative TMG and positive repression.")
    fig = draw(args.tmg, args.rho, args.view)
    for x, y, state in equilibria(args.tmg, args.rho):
        print(f"x = {x:.8g}, LacY = {y:.8g}, {state}")
    if args.save:
        if __package__:
            from .plotting import save_figure
        else:
            from plotting import save_figure
        save_figure(fig, args.save)
    else:
        import matplotlib.pyplot as plt

        plt.show()
