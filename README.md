# Project Box Studio (prototype)

An electronics enclosure generator for Bambu Lab printers.

You pick a board, and the app builds a box with standoffs and connector openings in the right places. You can click LEDs, buttons, switches, cable glands or a display window onto any wall or the lid. Then you pick a lid, vents and mounting, and download a 3MF that opens in Bambu Studio ready to slice, with two-colour text.

It is the second app in the [MakerLab launch plan](../MakerLab_Launch_Plan.md), next to [Drawer Studio](../drawer-studio/README.md). The two apps share the 3D preview, text and Bambu 3MF export code.

## Run it

```powershell
npm install
npm run dev
```

Then open http://localhost:5192. `npm run build` writes a static site to `dist/` that needs no server.

## What it does

- **Board presets:**
  - Arduino Uno R3/R4 and Nano
  - ESP32 DevKitC (38-pin)
  - Raspberry Pi 4, Pi 5, Zero 2 W and Pico
  - A custom board, where you set the size, tallest part and corner holes

  Each preset knows the board's mounting holes and where its connectors sit.
- **Standoffs or clips:** boards with mounting holes sit on standoffs with pilot holes. Boards without holes (Nano, ESP32) are held by corner clips with small nubs.
- **Connector openings:** ticked connectors get an opening with 0.5 mm clearance. The box grows on any side where a connector sticks out past the board, so plugs reach.
- **Click-to-place parts:**
  - LEDs (3 and 5 mm)
  - push buttons (12 and 16 mm)
  - a toggle switch and a rocker switch
  - a DC jack and a USB-C slot
  - PG7 and PG9 cable glands
  - an OLED 0.96" window
  - custom round or rectangular holes

  After placing a part, you can move it by typing its position.
- **Lids:**
  - *Snap-fit:* an inner lip with a ridge that clicks into a groove in the wall.
  - *Screw-down:* M3 posts in the corners, for heat-set inserts or self-tapping screws, with counterbored lid holes. If both walls at a corner have connectors, that post moves outside the wall instead of pushing the connectors back.
- **Vents:** hex or slot pattern in the lid. Holes are only ever whole, and they stay clear of text, openings and screw posts.
- **Two-colour text:** the project name on the lid, and a label next to each opening. Labels shrink to fit between neighbouring openings. All text is inset 0.6 mm and assigned to filament slot 2.
- **Mounting:** screw tabs, wall keyholes in the floor, or a Gridfinity base that fits Drawer Studio drawers.
- **Export:** one 3MF with the box upright and the lid upside down, so the text prints against the bed. It includes the small `project_settings.config` Bambu Studio needs to load plates, filaments and printer presets (see the Drawer Studio README for why).
- **Checks:** a warning appears for overlapping openings, labels with no room, a box bigger than the bed, and screw posts moved outside.

## Status

- The A2L export (`exports/project-box-test-pi4-A2L.3mf`, Pi 4 with a screw lid) has been checked for valid XML, presets and filament slots. It hasn't been opened in Bambu Studio or printed yet.
- **Board dimensions come from published drawings and haven't been test-printed.** Print a box for each board before trusting it. Check the connector positions first.
- Not built yet (Pro features in the plan): hinged and sliding lids, a TPU gasket, a DIN-rail clip, Voronoi vents, and openings on the floor.

## Files

| File | What it does |
|---|---|
| `src/boards.js` | Board presets and the panel parts you can place |
| `src/geom.js` | Box and lid geometry (manifold-3d) |
| `src/main.js` | UI, placing parts, export |
| `src/printers.js` | Bambu printer presets, project settings, plate packing |
| `src/export3mf.js`, `src/viewer.js`, `src/text.js` | Shared with Drawer Studio |

## Licences

All dependencies are permissive. There is no GPL code, which the MakerLab agreement requires.

| Library | Licence |
|---|---|
| manifold-3d | Apache-2.0 |
| three.js | MIT |
| fflate | MIT |
| opentype.js | MIT |
| Roboto (via @fontsource) | OFL-1.1 |
