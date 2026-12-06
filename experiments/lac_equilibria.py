"""Plot the TMG equilibrium branches, a fixed-input slice, or a repression sweep."""

import argparse
import numpy as np
import matplotlib.pyplot as plt

ALPHA = 100.0


def expression(x, rho):
    return ALPHA * (1 + x*x) / (rho + x*x)


def uptake(tmg):
    return 0.123 * tmg**0.6


def fold_points(rho):
    if rho <= 9:
        return []
    d = np.sqrt((rho - 1) * (rho - 9))
    x = np.sqrt((rho - 3 + np.array([-d, d])) / 2)
    y = expression(x, rho)
    return list(zip(x, y, (x / y / 0.123)**(1/0.6)))


def equilibria(tmg, rho):
    beta = uptake(tmg)
    roots = np.roots([1, -ALPHA*beta, rho, -ALPHA*beta])
    real = sorted(max(0.0, z.real) for z in roots
                  if abs(z.imag) < 1e-6*(1 + abs(z.real)) and z.real >= -1e-8)
    result = []
    for x in real:
        if result and abs(x-result[-1][0]) < 1e-6*(1+x):
            continue
        det = 1 - beta*2*ALPHA*x*(rho-1)/(rho+x*x)**2
        state = "fold" if abs(det) < 1e-6 else "stable" if det > 0 else "unstable"
        result.append((x, expression(x,rho), state))
    return result


def draw(tmg, rho, view):
    folds = fold_points(rho)
    xmax_t = max(40, tmg*1.08, *(p[2]*1.12 for p in folds))
    fig = plt.figure(figsize=(8, 5.1), layout="constrained")
    ax = fig.add_subplot(111, projection="3d" if view == "3d" else None)
    green, rust = "#35684f", "#a5542a"
    if view == "repression":
        beta = uptake(tmg)
        y = np.geomspace(0.35, ALPHA, 2400)
        x = beta*y
        r = ALPHA/y + beta**2*y*(ALPHA-y)
        unstable = 1-beta*2*ALPHA*x*(r-1)/(r+x*x)**2 < 0
        for mask, style, color in [(unstable, "--", rust), (~unstable, "-", green)]:
            ax.plot(np.where(mask,r,np.nan), y, style, color=color)
        ax.axvline(rho, color="#888878", ls=":")
        ax.set(xlabel="Repression, ρ", ylabel="Steady-state LacY (relative units)",
               xlim=(min(20, rho), max(135,rho*1.24,beta**2*2500+18)), yscale="log", ylim=(0.35,135))
    else:
        bounds = [0, *(p[0] for p in folds), ALPHA*uptake(xmax_t)+2]
        for j, (start, end) in enumerate(zip(bounds, bounds[1:])):
            x = np.linspace(start, end, 600)
            y = expression(x,rho)
            t = (x/y/0.123)**(1/0.6)
            valid = t <= xmax_t
            color, style = (rust,"--") if folds and j == 1 else (green,"-")
            if view == "3d":
                ax.plot(t[valid],x[valid],np.log10(y[valid]),style,color=color)
            else:
                ax.plot(t[valid],y[valid],style,color=color)
        if view == "3d":
            v,z = np.meshgrid([0, ALPHA*uptake(xmax_t)],[-.46,2.12])
            ax.plot_surface(np.full_like(v,tmg),v,z,color=rust,alpha=.15)
            ax.set(xlabel="External TMG (µM)",ylabel="Internal TMG (scaled)",zlabel="log₁₀(LacY)")
        else:
            ax.axvline(tmg,color="#888878",ls=":")
            ax.set(xlabel="External TMG (µM)",ylabel="Steady-state LacY (relative units)",
                   xlim=(0,xmax_t),yscale="log",ylim=(.35,131))
    for x,y,state in equilibria(tmg,rho):
        shape = "D" if state == "unstable" else "o"
        color = rust if state == "unstable" else green
        if view == "3d":
            ax.scatter(tmg,x,np.log10(y),marker=shape,c=color)
        else:
            ax.scatter(rho if view == "repression" else tmg,y,marker=shape,c=color,zorder=4)
    ax.set_title(f"TMG equilibrium branches · T = {tmg:g} µM, ρ = {rho:g}")
    return fig


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tmg",type=float,default=10)
    parser.add_argument("--rho",type=float,default=167.1)
    parser.add_argument("--view",choices=["curve","3d","repression"],default="curve")
    parser.add_argument("--save",metavar="FIGURE")
    args = parser.parse_args()
    if not np.isfinite(args.tmg) or not np.isfinite(args.rho) or args.tmg < 0 or args.rho <= 0:
        parser.error("Use finite nonnegative TMG and positive repression.")
    fig = draw(args.tmg,args.rho,args.view)
    for x,y,state in equilibria(args.tmg,args.rho):
        print(f"x = {x:.8g}, LacY = {y:.8g}, {state}")
    if args.save:
        fig.savefig(args.save,dpi=170)
    else:
        plt.show()
