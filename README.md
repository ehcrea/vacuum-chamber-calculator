# Vacuum Chamber Calculator

A free, browser-based tool for designing a vacuum chamber and its pumping system.

**Live:** https://tools.ehcrea.com/vacuum-chamber-calculator/

## Features

- **Chamber geometry**: cylinder, box or sphere. Volume and inner surface are calculated, and you can add extra components such as fixtures and internals.
- **Gas load**:
  - Outgassing of metals and polymers, with time dependence q₁ₕ·(1 h/t)^α and a bake-out option.
  - Permeation through elastomer O-rings, with temperature-dependent permeability. Single or double seals.
  - Seal outgassing, leak rate and process gas.
- **Conductance** of the pumping lines:
  - Orifices, tubes (Clausing factor), bends, rectangular ducts, annuli and fixed elements.
  - Flange library: KF, ISO-K/F and CF nipples, elbows, tees, gate and angle valves by flange size. Warnings for O-ring flanges in UHV or above 150 °C bakeout.
  - Molecular, transition and viscous flow.
  - Effective pumping speed at the chamber.
- **Pump-down simulation** from atmosphere:
  - Roughing pump with optional Roots booster, then crossover to a high-vacuum pump (turbo, diffusion, cryo, ion, …).
  - Pump speed curves: typical speed-against-pressure shapes per pump type (turbo pumps slowing above 10⁻¹ Pa, ion pumps peaking near 10⁻⁴ Pa, …), a constant speed, or your own data-sheet curve. A chart shows the pump speed and the effective speed at the chamber.
  - Pressure-vs-time chart, time to reach the target and base pressure.
  - Gas composition: partial pressures of water vapour, hydrogen, air and other gases during the pump-down, to show which gas limits the pressure.
  - CSV export of the pump-down curve with the partial pressures.
- **Pumping speed per gas**: water vapour, hydrogen, air and other gases each have their own pump speed and line conductance. Typical ratios per pump type, one speed for all gases, or your own percentages from the data sheet.
- **Watch the pump-down**: an animated picture of the chamber, valves, pumps and gauge that plays the calculated pump-down, with the pressure, mean free path and flow regime at each moment and a sentence on what sets the pressure. Point at the charts to read values, click to move the animation.
- **How vacuum works**: six one-minute lessons with interactive pictures and a question each (pressure scale, flow regimes, conductance, outgassing, permeation, leak or outgassing).
- **Venting time** to atmosphere through the vent valve (choked, then subsonic flow), with dry nitrogen, air or other vent gases.
- **Design checks**: required pumping speed, backing pump size, crossover pressure, choked flow and pump range.
- **Wall strength**: plate stress and deflection (Roark), shell buckling (Windenburg–Trilling) and the minimum wall thickness.
- **Rate-of-rise test** for an existing chamber: paste the pressure readings taken after closing the valve to the pump. The calculator fits the early and late slope and tells a leak (straight rise) from outgassing (a rise that levels off). It gives the total gas load V·dp/dt, an upper bound for the leak rate and the base pressure this gas load gives with the current design.
- **Free reading list for students** in the Help dialog: free vacuum handbooks (Leybold, Pfeiffer), CERN Accelerator School lectures on gas flow, outgassing and pumping, and NASA's shell-buckling guideline.
- **Step-by-step calculation** with equation numbers, and gas, material and seal libraries.
- **Interface**:
  - 15 application examples in four groups: book examples, lab & research (UHV, electron microscope, glovebox antechamber, conductance-limited line), industrial (coaters, furnace, space simulation, helium leak test) and hobby / maker (resin degassing, freeze dryer).
  - Metric/US units with Pa, mbar or Torr; a unit converter.
  - English, Deutsch, Nederlands, Türkçe and Español.
  - Light and dark theme.
- **Sharing and output**: share link, print and PDF report. Your design is kept in the browser, with undo and start over.

All calculations run locally in your browser. Nothing is uploaded.

## Background

The formulas, material data and worked examples come from the textbook *Vacuum Science and Technology* by Bart Suurmeijer, Theo Mulder and Jan Verhoeven. Equation numbers in the step-by-step calculation refer to that book. This project is not affiliated with or endorsed by the authors or the publisher.

### Verification

The tests check the calculator in two ways:

- **Against the book.** They reproduce the worked example of §3.17 and exercises 3-1, 3-2, 3-3, 4-5, 4-6, 4-8 and 4-17.
- **Against other sources.** They compare it with independent references:
  - Standard handbook values for air at 20 °C (Leybold, O'Hanlon). The orifice, choked orifice, long-tube molecular and laminar conductances all agree within 1 %.
  - The von Mises cylinder buckling formula of EN 13445-3, within 6 %.
  - The elastic sphere rule of ASME VIII-1 UG-28(d).

Two known deviations are documented:

- The book's short-tube factor 4d/(4d + 3l) is 8–11 % higher than the exact Clausing values, so short-tube conductances are slightly optimistic.
- For spheres, the calculator uses the ASME-consistent lower bound 0.25·E·(t/Rₒ)² instead of Roark's empirical 0.365·E·(t/R)².

## Install as an app and use it offline

The calculator is a Progressive Web App: after the first visit it works without an internet connection, in every language and in light and dark mode.

- **In the app:** the About page has an *Install app* button (and Chrome/Edge also show one in the toolbar); browsers without an install prompt get short instructions there instead.
- **Chrome or Edge (macOS, Windows, Linux):** click the install icon at the right of the address bar, or menu › *Cast, save and share* › *Install page as app*.
- **Safari on macOS (Sonoma or later):** *File* › *Add to Dock*.
- **iPhone / iPad:** Share › *Add to Home Screen*. **Android:** menu › *Install app*.

Updates install themselves: when you are online the newest version is always loaded, and the offline copy is refreshed in the background.

**Maintainers:** `sw.js` is generated. After changing, adding or removing any file of the site, run `node tools/build-sw.js` and commit `sw.js` (the cache version is a hash of all files, so this is what makes the update reach installed copies). The tests fail if it is out of date (`node tools/build-sw.js --check`).

## Disclaimer

Results are engineering estimates for concept design, not a certified calculation. Pump data are typical values; use the manufacturer's curves for the actual pump. The software is provided as is, without warranty of any kind (see the MIT License). Outgassing rates can vary by an order of magnitude depending on cleaning and history, so verify critical systems by measurement. Have pressure-bearing parts checked against the applicable code.

## Development

This is a static site with no build step. Open `index.html` through any static server:

```bash
python3 -m http.server 8000
```

Tests check the physics against the book's worked examples and exercises. They also check the translations:

```bash
node tests/physics.test.js
```

Each language has its own page (`/`, `/de/`, `/nl/`, `/tr/`, `/es/`) so search engines can index the translations. `index.html` is the template. After changing it or the translations, regenerate the language pages, the SEO tags (title, description, canonical, hreflang, Open Graph, JSON-LD) and `sitemap.xml`:

```bash
node tools/build-pages.js
```


## License

MIT © 2026 E. Tozlu. More tools at [ehcrea.com](https://ehcrea.com).

If this tool helps you, you can [support me on Patreon](https://www.patreon.com/ehcrea).
