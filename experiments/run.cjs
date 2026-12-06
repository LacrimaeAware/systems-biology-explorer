#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { catalog, compute, settingsFor } = require("./figures.js");

function run(args) {
  if (!args.length || args[0] === "--help") {
    console.log(
      "node experiments/run.cjs <experiment> [--preset ID] [--view ID] [--parameter VALUE] [--output figure.json]",
    );
    for (const e of catalog) console.log(e.id.padEnd(13), e.presets.map((p) => p.id).join(", "));
    return;
  }
  const entry = catalog.find((e) => e.id === args[0]);
  if (!entry) throw Error("Unknown experiment. See --help for the list.");
  const options = {};
  for (let i = 1; i < args.length; i += 2) {
    if (!args[i].startsWith("--") || args[i + 1] === undefined) throw Error("Each option takes one value.");
    options[args[i].slice(2)] = args[i + 1];
  }
  const preset = options.preset || entry.presets[0].id;
  const selected = entry.presets.find((p) => p.id === preset);
  if (!selected)
    throw Error("Unknown preset. Available presets: " + entry.presets.map((p) => p.id).join(", "));
  const view = options.view || selected.view;
  if (!Object.hasOwn(entry.views, view))
    throw Error("Unknown graph view. Available views: " + Object.keys(entry.views).join(", "));
  const settings = settingsFor(entry, preset);
  const isEarly = entry.id === "variability" && view === "original";
  for (const [key, raw] of Object.entries(options)) {
    if (["preset", "view", "output"].includes(key)) continue;
    const c = entry.controls.find((p) => p.key === key);
    if (!c) throw Error("Unknown parameter: " + key);
    if (c.choices) {
      const allowed =
        isEarly && key === "time" ? ["20", "50", "100", "200", "500"] : c.choices.map((v) => String(v[0]));
      if (!allowed.includes(raw)) throw Error("Choose " + key + " from " + allowed.join(", ") + ".");
      settings[key] = raw;
    } else {
      const n = Number(raw);
      if (
        !Number.isFinite(n) ||
        n < c.min ||
        n > c.max ||
        Math.abs((n - c.min) / c.step - Math.round((n - c.min) / c.step)) > 1e-6
      )
        throw Error(key + " must be " + c.min + " to " + c.max + " in steps of " + c.step + ".");
      settings[key] = n;
    }
  }
  const data = ["lactose", "variability", "histograms"].includes(entry.id)
    ? JSON.parse(fs.readFileSync(path.join(__dirname, "../data/observations.json"), "utf8"))
    : null;
  const figure = compute(entry.id, view, settings, data);
  const out = JSON.stringify({ experiment: entry.id, view, preset, settings, figure }, null, 2) + "\n";
  if (options.output) fs.writeFileSync(options.output, out);
  else process.stdout.write(out);
}
try {
  run(process.argv.slice(2));
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
