# Systems Biology Lab

An interactive atlas of the Fall 2026 systems biology experiments. Open a class preset, change a parameter and inspect the resulting figure. Every graph has a shareable link, a data export and a command that reproduces its plotted values.

[Open the experiment explorer](https://lacrimaeaware.github.io/systems-biology-explorer/) · [Browse experiments](https://lacrimaeaware.github.io/systems-biology-explorer/#directory)

[![The lac operon S-curve, with stable and unstable branches, a fixed-input slice and the parameter inspector](docs/preview.webp)](https://lacrimaeaware.github.io/systems-biology-explorer/#s-curve)

## Reproduce the lac operon S-curve

At 10 µM external TMG and repression ρ = 167.1, the two-state model gives steady-state LacY levels of **0.66**, **6.82** and **92.52** in relative units. The middle state is unstable. Following a time course usually takes the solution to one of the two stable states. Solving the equilibrium equation reveals all three. [TMG model and supplement](https://doi.org/10.1038/nature02298)

Move the external TMG slider to change the vertical slice. Change repression to move the folds. The **3D slice** adds the internal TMG coordinate and can be rotated by dragging or with the arrow buttons. [Open the 2D curve](https://lacrimaeaware.github.io/systems-biology-explorer/#s-curve) · [Open the 3D slice](https://lacrimaeaware.github.io/systems-biology-explorer/#s-curve?preset=nov23-slice)

~~~sh
python -m pip install -r requirements.txt
python experiments/lac_equilibria.py --tmg 10 --rho 167.1 --save s-curve.png
~~~

In MATLAB, change to the `experiments` directory and run `lac_equilibria(10, 167.1, 'curve')`. Use `'3d'` for the rotatable slice or `lac_equilibria(2.5, 70, 'repression')` for the December sweep. [Python script](experiments/lac_equilibria.py) · [MATLAB function](experiments/lac_equilibria.m)

## Experiment index

Choose an experiment from the left sidebar, or open **Experiments** on a phone. Use **By date** for the view and settings from a particular meeting. Meetings that use the same model share one entry. The two presets marked *idea* explore questions from the notes. In the binding experiment, change A’s dissociation constant and watch the distribution of waiting times until the first product. In the pulse experiment, change the gap between two equal TMG pulses and compare the second response with and without the first pulse.

| First meeting | Experiment | Dated views |
| --- | --- | --- |
| Early September | [Enzyme binding and inhibition](https://lacrimaeaware.github.io/systems-biology-explorer/#enzyme) | Binding rate, [Sep 14 inhibition](https://lacrimaeaware.github.io/systems-biology-explorer/#enzyme?preset=sep14), [Sep 28 scaled balances](https://lacrimaeaware.github.io/systems-biology-explorer/#enzyme?preset=sep28) |
| Sep 25 | [Two-substrate binding](https://lacrimaeaware.github.io/systems-biology-explorer/#binding) | Either substrate first, ordered binding, full and reduced product curves, [first-event idea](https://lacrimaeaware.github.io/systems-biology-explorer/#binding?preset=sep25-events) |
| Oct 2 | [TMG feedback](https://lacrimaeaware.github.io/systems-biology-explorer/#feedback) | [Oct 19 starting states](https://lacrimaeaware.github.io/systems-biology-explorer/#feedback?preset=oct19), [Oct 23 basin map](https://lacrimaeaware.github.io/systems-biology-explorer/#feedback?preset=oct23), [Nov 6 paired-pulse idea](https://lacrimaeaware.github.io/systems-biology-explorer/#feedback?preset=nov06-pulses) |
| Oct 16 | [Six starts at fixed lactose](https://lacrimaeaware.github.io/systems-biology-explorer/#lactose) | Six enzyme histories at 50 µM internal lactose in the delayed three-variable model |
| Oct 30 | [Stochastic reactions](https://lacrimaeaware.github.io/systems-biology-explorer/#reactions) | Reaction chain, [Nov 2 fixed-step enzyme sampler](https://lacrimaeaware.github.io/systems-biology-explorer/#reactions?preset=nov02) and exact stochastic simulation |
| Nov 6 | [Product variability](https://lacrimaeaware.github.io/systems-biology-explorer/#variability) | First heatmap, [Nov 9 centered window](https://lacrimaeaware.github.io/systems-biology-explorer/#variability?preset=nov09), [Nov 13 pooled event CV](https://lacrimaeaware.github.io/systems-biology-explorer/#variability?preset=nov13), [Nov 16 product conversion](https://lacrimaeaware.github.io/systems-biology-explorer/#variability?preset=nov16) |
| Nov 19–20 | [Repeated LacY paths](https://lacrimaeaware.github.io/systems-biology-explorer/#paths) | Adjust the number of runs from the same start. [Four paths](https://lacrimaeaware.github.io/systems-biology-explorer/#paths) or [50 paths](https://lacrimaeaware.github.io/systems-biology-explorer/#paths?runs=50) share a deterministic reference curve. |
| Nov 23 | [The lac operon S-curve](https://lacrimaeaware.github.io/systems-biology-explorer/#s-curve) | Stable and unstable branches, fixed-input slice, [polynomial vs. LacY](https://lacrimaeaware.github.io/systems-biology-explorer/#s-curve?preset=nov23-poly) |
| Nov 30 | [Population histograms](https://lacrimaeaware.github.io/systems-biology-explorer/#histograms) | Snapshot counts, [Dec 3 late-window distribution](https://lacrimaeaware.github.io/systems-biology-explorer/#histograms?preset=dec03), [Dec 4 individual trajectory](https://lacrimaeaware.github.io/systems-biology-explorer/#histograms?preset=dec04-visits) |
| Dec 4 | [Repression at fixed input](https://lacrimaeaware.github.io/systems-biology-explorer/#repression) | Low and high stable states, [zeros of the internal TMG balance](https://lacrimaeaware.github.io/systems-biology-explorer/#repression?preset=dec04-roots) |

The stochastic LacY exercises use four unit jumps with a drift that agrees with the deterministic TMG equations. The counts are teaching-model units. The delayed lactose figure uses β-galactosidase in nM and time in minutes. The enzyme heatmaps distinguish one snapshot per run from reaction events pooled inside a time window. [Reduced lactose model, Figure 6](https://doi.org/10.1063/1.1689451) · [Stochastic enzyme reactions](https://doi.org/10.1016/B978-0-12-381270-4.00012-3)

## Reading the maps

**November 6 · Product variability.** Each square uses one product count per run, sampled at the same time across 200 runs. The color shows the sample standard deviation divided by the mean. At time 100 the scale runs from 0 to 0.276. It adjusts when the time changes. Select a cell to read its value. The November 13 event-window exercise uses a common scale across its six times. [November 6 heatmap](https://lacrimaeaware.github.io/systems-biology-explorer/#variability?preset=nov06) · [November 13 event windows](https://lacrimaeaware.github.io/systems-biology-explorer/#variability?preset=nov13)

**October 23 · Basins of attraction.** Each square starts the same equations at a different pair of internal TMG and LacY levels. At 10 µM external TMG, 1,867 starts reach the low state (black) and 1,854 reach the high state (red). Select a square to follow its trajectory. The **Final LacY maps** view compares the final expression level at three external TMG inputs, on one 0–100 scale. [October 23 basin map](https://lacrimaeaware.github.io/systems-biology-explorer/#feedback?preset=oct23) · [Final LacY at 1, 10 and 40 µM](https://lacrimaeaware.github.io/systems-biology-explorer/#feedback?preset=oct23&view=outcomes)

## Run locally

Download and extract the [project ZIP](https://github.com/LacrimaeAware/systems-biology-explorer/archive/refs/heads/main.zip), or clone the repository. The Python entry points share their Matplotlib code in the `experiments` folder. From the repository root, run the following command and open [the local explorer](http://127.0.0.1:8000/).

~~~sh
python -m http.server 8000 --bind 127.0.0.1
~~~

Use Node.js 20 or newer to export a figure as JSON. The command inside **Model & source** includes the current parameters. The numerical model and figure builder are shared by the browser and the command line.

~~~sh
node experiments/run.cjs --help
node experiments/run.cjs s-curve --tmg 10 --rho 167.1 --output equilibria.json
node experiments/run.cjs variability --preset nov13 --time 500 --output product-cv.json
node --test tests/models.test.cjs
~~~

The lactose delay runs, enzyme variability sweeps and LacY histograms load from a numerical reference file. To recompute the full dataset and compare it with the distributed values, install the Python requirements above and run the first command below. The second command also saves the reference figures. [Reference script](experiments/reference_runs.py) · [Numerical dataset](data/observations.json)

~~~sh
python experiments/reference_runs.py all --check
python experiments/reference_runs.py all --check --plots figures
~~~

The optional browser check uses Playwright for Python and Chromium. It exercises every preset and graph view, including keyboard controls, direct links, graph downloads and mobile layouts.

~~~sh
python -m pip install playwright
python -m playwright install chromium
python tests/check_browser.py
~~~

[Interface design and visual concepts](docs/design.md) · [Numerical checks](tests/models.test.cjs)
