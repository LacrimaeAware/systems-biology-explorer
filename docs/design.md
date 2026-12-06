# Systems Biology Lab design

## Layout

The atlas opens on the November 23 *lac* operon S-curve. At 10 µM external TMG, which LacY levels are stable? The graph shows the intersections and the inspector gives their values. Students can move the input, open the model and sources beneath the figure, or use the meeting index to find another experiment. The same layout accommodates an enzyme rate curve, a basin map and a histogram of independent runs.

| Selected concept | Implemented explorer |
| --- | --- |
| <a href="concepts/plot-atlas.webp"><img src="concepts/plot-atlas.webp" width="440" alt="Plot atlas concept with a green figure, ivory inspector and ruled experiment table"></a> | <a href="preview.webp"><img src="preview.webp" width="440" alt="Working TMG equilibrium graph with the parameter inspector and dated experiment index"></a> |

## Concept directions

- **Plot atlas, selected.** A dark green figure and a pale sage inspector sit above a ruled table on a cream page. This gives the curve room to show all three branches while keeping the class sequence in view. [Plot atlas concept](concepts/plot-atlas.webp)
- **Phase instrument.** A cyan space curve crosses an amber plane. A navigation tree sits to the left and a strip of controls spans the bottom, giving most of the screen to one three-dimensional experiment. [Phase instrument concept](concepts/phase-instrument.webp)
- **Field index.** A weekly table pairs each experiment with a small sketch. The selected row opens a plot and model notes in the right column. [Field index concept](concepts/field-index.webp)

## Reading and navigating the plots

The first desktop figure was shallow and its labels were small. The taller plot now has larger tick labels, axis titles and legend text. Baskervville sets the titles and axis labels. IBM Plex Sans sets the ticks, legend and control values. On the S-curve, a solid mint line marks stable branches and a pale dashed line marks the unstable branch. Circles and a diamond identify their intersections with the selected input.

Choosing a date search result or using **Jump to a meeting** opens the matching preset. For example, the December 3 entry opens the late-window LacY histogram. On phones the inspector moves below the plot and dates stay visible beside the experiment links. Opening a preset from the index moves keyboard focus to its heading. Graph tabs and family filters retain focus after selection.

[Phone layout](concepts/mobile-layout.webp) · [Rotatable slice](concepts/spatial-view.webp)

## Interaction references

VisualPDE lets readers share a configured simulation. Here, **Copy link** preserves the experiment, preset, view and parameter changes. [VisualPDE sharing guide](https://visualpde.com/user-guide/FAQ/)

PhET's *Gene Expression Essentials* gives concentration and affinity sliders labeled endpoints. The atlas inspector likewise shows each slider's limits and current value, including units where applicable. [PhET simulation](https://phet.colorado.edu/en/simulations/gene-expression-essentials)
