// Printer presets and plate packing (shared with Drawer Studio).
// Preset names match Bambu Studio's built-in system presets (checked against 02.09.02.65).
const p = (name, model, bed, height, process, filament, bedType = 'Textured PEI Plate') => ({
  name, bed, height, model, process, filament, bedType, printer: `${model} 0.4 nozzle`,
});
export const PRINTERS = {
  a1mini: p('A1 mini', 'Bambu Lab A1 mini', [180, 180], 180, '0.20mm Standard @BBL A1M', 'Bambu PLA Basic @BBL A1M'),
  a1: p('A1', 'Bambu Lab A1', [256, 256], 256, '0.20mm Standard @BBL A1', 'Bambu PLA Basic @BBL A1'),
  p1s: p('P1S / P1P', 'Bambu Lab P1S', [256, 256], 250, '0.20mm Standard @BBL X1C', 'Bambu PLA Basic @BBL P1S 0.4 nozzle'),
  p2s: p('P2S', 'Bambu Lab P2S', [256, 256], 256, '0.20mm Standard @BBL P2S', 'Bambu PLA Basic @BBL P2S'),
  x1c: p('X1 Carbon / X1E', 'Bambu Lab X1 Carbon', [256, 256], 250, '0.20mm Standard @BBL X1C', 'Bambu PLA Basic @BBL X1C'),
  a2l: p('A2L', 'Bambu Lab A2L', [330, 320], 325, '0.20mm Standard @BBL A2L', 'Bambu PLA Basic @BBL A2L 0.4 nozzle'),
  h2d: p('H2D', 'Bambu Lab H2D', [350, 320], 325, '0.20mm Standard @BBL H2D', 'Bambu PLA Basic @BBL H2D', 'High Temp Plate'),
};

/** The small project_settings.config Bambu's own MakerLab tools embed. */
export function projectSettings(pr, colors) {
  const n = colors.length;
  const fill = (v) => new Array(n).fill(v);
  return {
    name: 'project_settings',
    from: 'project',
    printable_area: ['0x0', `${pr.bed[0]}x0`, `${pr.bed[0]}x${pr.bed[1]}`, `0x${pr.bed[1]}`],
    printable_height: String(pr.height),
    bed_exclude_area: [],
    curr_bed_type: pr.bedType,
    printer_settings_id: pr.printer,
    print_settings_id: pr.process,
    printer_model: pr.model,
    printer_variant: '0.4',
    nozzle_diameter: ['0.4'],
    filament_settings_id: fill(pr.filament),
    filament_colour: colors.map((c) => c.toUpperCase()),
    filament_type: fill('PLA'),
    filament_diameter: fill('1.75'),
    filament_is_support: fill('0'),
    layer_height: '0.2',
    wall_loops: '2',
    sparse_infill_density: '15%',
  };
}

const BED_MARGIN = 2;

/** Shelf-packs footprints onto as many plates as needed. items: [{ size:[w,d], ...}] */
export function packPlates(items, bed, gap = 8) {
  const usableW = bed[0] - BED_MARGIN * 2, usableD = bed[1] - BED_MARGIN * 2;
  const sorted = items.slice().sort((a, b) => b.size[1] - a.size[1]);
  const plates = [];
  const tooBig = [];
  let plate = null, x = 0, y = 0, rowH = 0;
  const newPlate = () => { plate = { items: [] }; plates.push(plate); x = 0; y = 0; rowH = 0; };
  for (const it of sorted) {
    const [w, d] = it.size;
    if (w > usableW || d > usableD) {
      tooBig.push(it);
      plates.push({ items: [{ ...it, x: bed[0] / 2, y: bed[1] / 2 }], oversize: true });
      continue;
    }
    if (!plate) newPlate();
    if (x + w > usableW) { x = 0; y += rowH + gap; rowH = 0; }
    if (y + d > usableD) newPlate();
    plate.items.push({ ...it, x: BED_MARGIN + x + w / 2, y: BED_MARGIN + y + d / 2 });
    x += w + gap;
    rowH = Math.max(rowH, d);
  }
  return { plates, tooBig };
}
