# Systems Biology Lab design

## Layout

The atlas opens on the November 23 *lac* operon S-curve. At 10 µM external TMG, three intersections are visible and the inspector gives their LacY values. A chronological sidebar stays beside the figure as students move between experiments. On a phone, **Experiments** opens the same list in a drawer.

| Selected concept | Implemented explorer |
| --- | --- |
| <a href="concepts/plot-atlas.webp"><img src="concepts/plot-atlas.webp" width="440" alt="Plot atlas concept with a green figure, ivory inspector and ruled experiment table"></a> | <a href="preview.webp"><img src="preview.webp" width="440" alt="Working TMG equilibrium graph with the parameter inspector and dated experiment index"></a> |

## Concept directions

- **Plot atlas, selected.** The original concept paired a dark green figure with a sage inspector on a cream page. Its ruled index became the sidebar in the working explorer. [Plot atlas concept](concepts/plot-atlas.webp)
- **Phase instrument.** A cyan space curve crosses an amber plane. A navigation tree sits to the left and a strip of controls spans the bottom, giving most of the screen to one three-dimensional experiment. [Phase instrument concept](concepts/phase-instrument.webp)
- **Field index.** A weekly table pairs each experiment with a small sketch. The selected row opens a plot and model notes in the right column. [Field index concept](concepts/field-index.webp)

## Reading and navigating the plots

The S-curve has solid mint stable branches, a dashed amber unstable branch and a blue input slice. Circles mark stable intersections and a diamond marks the unstable one. Each axis reserves space for its widest tick at the current settings. This matters on the polynomial plot, where a change in repression can add several digits to a tick.

Type a date or experiment name in the sidebar to narrow the list. The topic filter and **By date** menu work alongside the search. The active experiment stays highlighted and keyboard focus stays with the entry after selection. On a phone, selecting a result closes the drawer and returns focus to **Experiments**. [Phone layout](concepts/mobile-layout.webp) · [Rotatable slice](concepts/spatial-view.webp)

## Classroom figures

| November 6 · Fixed-time product CV | October 23 · Basins at 10 µM external TMG |
| --- | --- |
| [![Product CV on the initial enzyme and substrate grid, with a labeled scale from zero to 0.276](november-cv.webp)](https://lacrimaeaware.github.io/systems-biology-explorer/#variability?preset=nov06) | [![Black low-state and red high-state basins with both attractors marked on logarithmic axes](october-basins.webp)](https://lacrimaeaware.github.io/systems-biology-explorer/#feedback?preset=oct23) |

The heatmap uses the purple-to-yellow palette from the Python exercise. Each cell and the colorbar use the same scale. The basin map uses the classroom black and red. White dots mark the two attractors, and selecting a start adds a trajectory.

## Interaction references

VisualPDE lets readers share a configured simulation. Here, **Copy link** preserves the experiment, preset, view and parameter changes. [VisualPDE sharing guide](https://visualpde.com/user-guide/FAQ/)

PhET's *Gene Expression Essentials* gives concentration and affinity sliders labeled endpoints. The atlas inspector likewise shows each slider's limits and current value, including units where applicable. [PhET simulation](https://phet.colorado.edu/en/simulations/gene-expression-essentials)
