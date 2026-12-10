import { initGeom, buildBox, buildLid, layout, portCuts, userCuts, clampCut, ghostBoxes } from './geom.js';
import { initFont } from './text.js';
import { BOARDS, CUTOUTS, boardFor } from './boards.js';
import { PRINTERS, projectSettings, packPlates } from './printers.js';
import { build3MF, download } from './export3mf.js';
import { Viewer } from './viewer.js';

const $ = (id) => document.getElementById(id);
const KEY = 'projectBoxStudio.v1';
const DEFAULTS = {
  board: 'uno',
  custom: { L: 60, W: 40, tall: 10, holeD: 3.2, holeInset: 3.5 },
  wall: 2, floor: 2, gap: 2, standoff: 5, clearance: 3, radius: 3,
  lid: 'snap', screw: 'insert', vents: 'hex', title: 'WEATHER STATION',
  mount: 'none', labels: true, ports: {},
  cutouts: [
    { id: 1, type: 'led5', face: 'S', u: -18, v: 14, label: 'LED' },
    { id: 2, type: 'pg7', face: 'E', u: 0, v: 14, label: '' },
  ],
  printer: 'a2l', colors: ['#2b2f36', '#f2c230'],
};

let state = load();
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && BOARDS[s.board]) return { ...structuredClone(DEFAULTS), ...s, custom: { ...DEFAULTS.custom, ...s.custom } };
  } catch { /* ignore */ }
  return structuredClone(DEFAULTS);
}
const save = () => localStorage.setItem(KEY, JSON.stringify(state));

let viewer, view = 'closed', built = null, armed = null, frameKey = '';

// ---------------------------------------------------------------- build + show
let timer = 0;
function rebuild({ reframe = false } = {}) {
  clearTimeout(timer);
  timer = setTimeout(() => doRebuild(reframe), 60);
}
function doRebuild(reframe) {
  const t0 = performance.now();
  try {
    const box = buildBox(state);
    const lid = buildLid(state);
    built = { box, lid, L: box.L };
    save();
    show(reframe);
    info();
    warnings([...box.warn, ...lid.warn]);
    $('status').textContent = `Built in ${Math.round(performance.now() - t0)} ms`;
  } catch (e) {
    console.error(e);
    $('status').textContent = `Couldn't build this box: ${e.message || e}`;
  }
}

function show(reframe) {
  if (!built) return;
  const { box, lid, L } = built;
  const key = `${view}|${state.board}|${state.mount}`;
  const keepCamera = !reframe && key === frameKey;
  frameKey = key;
  if (view === 'plates') {
    const { plates, bed } = printJobs();
    const objs = [], rects = [];
    plates.forEach((pl, i) => {
      const ox = i * bed[0] * 1.2;
      rects.push({ x: ox, y: 0, w: bed[0], d: bed[1], color: pl.oversize ? '#d14343' : '#8a93a3' });
      for (const it of pl.items) objs.push({ id: it.name, parts: it.parts, x: ox + it.x, y: it.y });
    });
    viewer.show(objs, state.colors, { rects, keepCamera });
    return;
  }
  const lift = view === 'open' ? L.height * 0.7 + 15 : 0;
  viewer.show([{ id: 'box', parts: box.parts }, { id: 'lid', parts: lid.parts, z: lift }], state.colors, { keepCamera });
  if (view === 'open') viewer.ghosts(ghostBoxes(L, state));
}

function meshBounds(parts) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) {
    const a = p.mesh.pos;
    for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) {
      if (a[i + k] < min[k]) min[k] = a[i + k];
      if (a[i + k] > max[k]) max[k] = a[i + k];
    }
  }
  return { min, max, size: max.map((v, k) => v - min[k]) };
}

function printJobs() {
  const pr = PRINTERS[state.printer];
  const box = built.box.parts;
  const lid = buildLid(state, { forPrint: true }).parts;
  const items = [{ name: 'Box', parts: box }, { name: 'Lid', parts: lid }].map((it) => {
    const b = meshBounds(it.parts);
    return { ...it, size: [b.size[0], b.size[1]], height: b.size[2], c: [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2] };
  });
  const { plates, tooBig } = packPlates(items, pr.bed);
  // Centre each plate's group on the bed.
  for (const p of plates) {
    if (p.oversize) continue;
    const x0 = Math.min(...p.items.map((i) => i.x - i.size[0] / 2)), x1 = Math.max(...p.items.map((i) => i.x + i.size[0] / 2));
    const y0 = Math.min(...p.items.map((i) => i.y - i.size[1] / 2)), y1 = Math.max(...p.items.map((i) => i.y + i.size[1] / 2));
    const dx = pr.bed[0] / 2 - (x0 + x1) / 2, dy = pr.bed[1] / 2 - (y0 + y1) / 2;
    for (const i of p.items) { i.x += dx; i.y += dy; }
  }
  // Packing works on bounding-box centres; the 3MF places each mesh's origin.
  for (const p of plates) for (const i of p.items) { i.x -= i.c[0]; i.y -= i.c[1]; }
  plates.forEach((p, i) => { p.name = plates.length > 1 ? `Plate ${i + 1}` : 'Box and lid'; });
  return { plates, tooBig, bed: pr.bed, items };
}

// ---------------------------------------------------------------- panels
function fillSelect(sel, entries, value) {
  sel.innerHTML = entries.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
  sel.value = value;
}

function syncInputs() {
  $('board').value = state.board;
  $('customBoard').hidden = !BOARDS[state.board].custom;
  $('cL').value = state.custom.L; $('cW').value = state.custom.W; $('cTall').value = state.custom.tall;
  $('cHoleD').value = state.custom.holeD; $('cInset').value = state.custom.holeInset;
  for (const k of ['wall', 'floor', 'gap', 'standoff', 'clearance', 'radius']) $(k).value = state[k];
  for (const b of $('lid').children) b.classList.toggle('on', b.dataset.v === state.lid);
  $('screwOpts').hidden = state.lid !== 'screw';
  $('screw').value = state.screw; $('vents').value = state.vents; $('title').value = state.title;
  $('mount').value = state.mount; $('printer').value = state.printer;
  $('c1').value = state.colors[0]; $('c2').value = state.colors[1];
  $('labels').checked = state.labels;
  renderPorts(); renderCuts();
}

function renderPorts() {
  const b = boardFor(state);
  const el = $('portList');
  if (!b.ports.length) { el.innerHTML = '<p class="hint">This board has no preset connectors. Add openings with "Add a part".</p>'; return; }
  el.innerHTML = '';
  b.ports.forEach((p, i) => {
    const o = state.ports[i] || {};
    const row = document.createElement('div');
    row.className = 'port';
    row.innerHTML = `<input type="checkbox" ${o.on === false ? '' : 'checked'} title="Cut an opening"/><span>${p.name} <span class="face">${p.side}</span></span><input type="text" maxlength="10" placeholder="label"/>`;
    const [cb, , txt] = row.children;
    txt.value = o.label ?? p.name;
    cb.onchange = () => { state.ports[i] = { ...state.ports[i], on: cb.checked }; rebuild(); };
    txt.oninput = () => { state.ports[i] = { ...state.ports[i], label: txt.value }; rebuild(); };
    el.appendChild(row);
  });
}

const FACE_NAME = { S: 'front', N: 'back', W: 'left', E: 'right', top: 'lid' };
function renderCuts() {
  const el = $('cutList');
  if (!state.cutouts.length) { el.innerHTML = '<p class="hint">None yet. Add LEDs, buttons, switches, cable glands or a display window above.</p>'; return; }
  el.innerHTML = '';
  for (const c of state.cutouts) {
    const t = CUTOUTS[c.type] || CUTOUTS.hole;
    const top = c.face === 'top';
    const item = document.createElement('div');
    item.className = 'item';
    item.innerHTML = `<div class="top"><b>${t.name}</b><span class="face">${FACE_NAME[c.face]}</span><button class="x" title="Remove">×</button></div>
      <div class="grid3">
        <label>${top ? 'X' : 'Across'} (mm)<input type="number" step="0.5" data-k="u"/></label>
        <label>${top ? 'Y' : 'Height'} (mm)<input type="number" step="0.5" data-k="v"/></label>
        <label>Label<input type="text" maxlength="10" data-k="label"/></label>
      </div>`;
    for (const inp of item.querySelectorAll('input')) {
      const k = inp.dataset.k;
      inp.value = k === 'label' ? c.label || '' : Math.round(c[k] * 10) / 10;
      inp.oninput = () => {
        if (k === 'label') c.label = inp.value;
        else if (inp.value !== '' && !isNaN(+inp.value)) c[k] = +inp.value;
        rebuild();
      };
    }
    item.querySelector('.x').onclick = () => { state.cutouts = state.cutouts.filter((x) => x !== c); renderCuts(); rebuild(); };
    el.appendChild(item);
  }
}

function info() {
  const { L } = built;
  const b = L.b;
  const holes = b.holes.length ? `${b.holes.length} mounting holes on standoffs` : 'no mounting holes, held by corner clips';
  $('boardInfo').textContent = `${b.L} × ${b.W} mm board, ${holes}.`;
  const f = L.footprint;
  $('boxInfo').textContent = `Outside: ${f[0].toFixed(1)} × ${f[1].toFixed(1)} × ${L.height.toFixed(1)} mm with the lid. Inside height ${L.Hc.toFixed(1)} mm.`;
}

function warnings(list) {
  const out = [...list];
  const { L } = built;
  const pr = PRINTERS[state.printer];
  if (L.footprint[0] > pr.bed[0] - 4 || L.footprint[1] > pr.bed[1] - 4) out.push(`The box is bigger than the ${pr.name} bed.`);
  if (L.height > pr.height) out.push(`The box is taller than the ${pr.name} can print.`);
  const ext = L.posts.filter((p) => !p.internal).length;
  if (ext) out.push(`${ext} screw post${ext > 1 ? 's sit' : ' sits'} outside the wall, because both walls at that corner have connectors.`);
  const cuts = [...portCuts(L, state).filter((c) => c.on), ...userCuts(L, state)];
  for (let i = 0; i < cuts.length; i++) for (let j = i + 1; j < cuts.length; j++) {
    const a = cuts[i], c = cuts[j];
    if (a.face !== c.face) continue;
    if (Math.abs(a.u - c.u) < (a.w + c.w) / 2 + 1 && Math.abs(a.v - c.v) < (a.h + c.h) / 2 + 1) out.push(`Two openings overlap on the ${FACE_NAME[a.face]} (${a.name || CUTOUTS[a.type]?.name} and ${c.name || CUTOUTS[c.type]?.name}).`);
  }
  $('warnings').hidden = !out.length;
  $('warnList').innerHTML = out.map((w) => `<li>${w}</li>`).join('');
}

// ---------------------------------------------------------------- placing parts
function arm(on) {
  armed = on ? $('cutType').value : null;
  $('placing').hidden = !armed;
  document.querySelector('.center').classList.toggle('armed', !!armed);
  if (armed) {
    $('placingName').textContent = CUTOUTS[armed].name;
    if (view === 'plates') setView('closed');
  } else viewer.marker(null);
}

function faceAt(hit) {
  if (!hit || !built) return null;
  const { L } = built;
  const [nx, ny, nz] = hit.normal, [x, y, z] = hit.point;
  if (hit.objId === 'lid' && nz > 0.7) return { face: 'top', u: x, v: y };
  if (hit.objId !== 'box') return null;
  if (Math.abs(nx) > 0.7) return { face: x > 0 ? 'E' : 'W', u: y, v: z - L.base };
  if (Math.abs(ny) > 0.7) return { face: y > 0 ? 'N' : 'S', u: x, v: z - L.base };
  return null;
}

function placeAt(ev) {
  const f = faceAt(viewer.pick(ev));
  if (!f) { $('status').textContent = 'Click on an outside wall of the box, or the top of the lid.'; return; }
  const t = CUTOUTS[armed];
  const c = { id: Date.now(), type: armed, face: f.face, u: f.u, v: f.v, label: t.label };
  if (t.custom) { c.w = +$('cutW').value || t.w; c.h = +$('cutH').value || t.h; }
  const r = clampCut(built.L, userCuts(built.L, { cutouts: [c] })[0]);
  c.u = Math.round(r.u * 2) / 2; c.v = Math.round(r.v * 2) / 2;
  state.cutouts.push(c);
  arm(false);
  renderCuts();
  rebuild();
}

// ---------------------------------------------------------------- export
function exportBytes() {
  const pr = PRINTERS[state.printer];
  const { plates } = printJobs();
  return build3MF({
    plates, bed: pr.bed, settings: projectSettings(pr, state.colors),
    title: (state.title || 'Project box').trim(),
  });
}
function fileName() {
  const n = (state.title || BOARDS[state.board].name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${n || 'project-box'}.3mf`;
}

// ---------------------------------------------------------------- wiring
function setView(v) {
  view = v;
  for (const b of document.querySelectorAll('.views button')) b.classList.toggle('on', b.dataset.view === v);
  show(true);
}

function bind() {
  fillSelect($('board'), Object.entries(BOARDS).map(([k, b]) => [k, b.name]), state.board);
  fillSelect($('printer'), Object.entries(PRINTERS).map(([k, p]) => [k, `${p.name} – ${p.bed[0]}×${p.bed[1]} mm bed`]), state.printer);
  fillSelect($('cutType'), Object.entries(CUTOUTS).map(([k, c]) => [k, c.name]), 'led5');

  $('board').onchange = () => { state.board = $('board').value; state.ports = {}; syncInputs(); rebuild({ reframe: true }); };
  const custom = { cL: 'L', cW: 'W', cTall: 'tall', cHoleD: 'holeD', cInset: 'holeInset' };
  for (const [id, k] of Object.entries(custom)) $(id).oninput = () => { const v = +$(id).value; if (!isNaN(v) && $(id).value !== '') { state.custom[k] = v; rebuild(); } };
  for (const k of ['wall', 'floor', 'gap', 'standoff', 'clearance', 'radius']) {
    $(k).oninput = () => {
      const el = $(k), v = +el.value;
      if (el.value === '' || isNaN(v)) return;
      state[k] = Math.min(+el.max, Math.max(+el.min, v));
      rebuild();
    };
  }
  for (const b of $('lid').children) b.onclick = () => { state.lid = b.dataset.v; syncInputs(); rebuild(); };
  $('screw').onchange = () => { state.screw = $('screw').value; rebuild(); };
  $('vents').onchange = () => { state.vents = $('vents').value; rebuild(); };
  $('title').oninput = () => { state.title = $('title').value; rebuild(); };
  $('mount').onchange = () => { state.mount = $('mount').value; rebuild({ reframe: true }); };
  $('printer').onchange = () => { state.printer = $('printer').value; rebuild(); };
  $('c1').oninput = () => { state.colors[0] = $('c1').value; show(false); save(); };
  $('c2').oninput = () => { state.colors[1] = $('c2').value; show(false); save(); };
  $('labels').onchange = () => { state.labels = $('labels').checked; rebuild(); };

  $('cutType').onchange = () => {
    const t = CUTOUTS[$('cutType').value];
    $('cutCustom').hidden = !t.custom;
    $('cutW').value = t.w; $('cutH').value = t.h ?? t.w;
    $('cutH').disabled = t.shape === 'round';
    if (armed) arm(true);
  };
  $('place').onclick = () => arm(true);
  $('cancelPlace').onclick = () => arm(false);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && armed) arm(false); });

  for (const b of document.querySelectorAll('.views button')) b.onclick = () => setView(b.dataset.view);

  // Click (not drag) on the model places the armed part.
  const el = $('viewer');
  let down = null;
  el.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  el.addEventListener('pointerup', (e) => {
    if (!armed || !down) return;
    if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) placeAt(e);
    down = null;
  });
  el.addEventListener('pointermove', (e) => {
    if (!armed || e.buttons) return;
    const hit = viewer.pick(e);
    viewer.marker(faceAt(hit) ? hit.point : null, 1.5);
  });

  $('export').onclick = () => {
    try {
      download(exportBytes(), fileName());
      $('status').textContent = `Downloaded ${fileName()}`;
    } catch (e) {
      console.error(e);
      $('status').textContent = `Export failed: ${e.message || e}`;
    }
  };
}

async function start() {
  viewer = new Viewer($('viewer'));
  await Promise.all([initGeom(), initFont()]);
  bind();
  syncInputs();
  $('cutType').onchange();
  doRebuild(true);
}
start();

// Debug handle for testing.
window.__pb = { get state() { return state; }, exportBytes, fileName, layout: () => layout(state) };
