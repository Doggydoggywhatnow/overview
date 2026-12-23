'use strict';
const $ = id => document.getElementById(id);
const map = L.map('map', { preferCanvas: true, zoomControl: false }).setView([40.75, -123.8], 8);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '&copy; OpenStreetMap contributors', referrerPolicy: 'strict-origin-when-cross-origin'
}).addTo(map);

let layers = [];          // saved queries, in display order
const drawn = new Map();  // layer id -> Leaflet group
let db;

// ---------- storage ----------
function openDb() {
  return new Promise((ok, fail) => {
    const req = indexedDB.open('fieldmap', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('layers', { keyPath: 'id' });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
}
function store(mode, work) {
  return new Promise((ok, fail) => {
    const tx = db.transaction('layers', mode);
    const req = work(tx.objectStore('layers'));
    tx.oncomplete = () => ok(req && req.result);
    tx.onerror = tx.onabort = () => fail(tx.error);
  });
}
const save = layer => store('readwrite', s => s.put(layer)).catch(() => toast('Could not save. Storage may be full.'));
const saveOrder = () => layers.forEach((l, i) => { if (l.order !== i) { l.order = i; save(l); } });

// ---------- helpers ----------
function el(tag, props, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
const button = (text, onclick, extra) => el('button', Object.assign({ type: 'button', textContent: text, onclick }, extra));
const dot = color => { const d = el('span', { className: 'dot' }); d.style.background = color; return d; };
let toastTimer;
function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4000);
}

// ---------- map ----------
function popup(layer, feature) {
  const style = FieldData.styleFor(layer, feature.tags);
  const text = Object.entries(feature.tags).map(([k, v]) => k + ' = ' + v).join('\n') || 'No tags';
  const box = el('div', {},
    el('div', { className: 'row' }, dot(style.color), el('strong', { textContent: style.label })),
    el('div', { className: 'small', textContent: layer.name }),
    el('div', { className: 'popup', textContent: text }));
  if (/^(node|way|relation)\/\d+$/.test(feature.id)) {
    box.append(el('a', { href: 'https://www.openstreetmap.org/' + feature.id, textContent: 'Open in OpenStreetMap', target: '_blank', rel: 'noopener' }));
  }
  return box;
}

function draw(layer) {
  if (drawn.has(layer.id)) drawn.get(layer.id).remove();
  drawn.delete(layer.id);
  if (!layer.visible) return;
  const group = L.layerGroup();
  for (const f of layer.features) {
    const { color } = FieldData.styleFor(layer, f.tags);
    const shape = f.line
      ? L.polyline(f.line, { color, weight: 5 })
      : L.circleMarker(f.point, { radius: 8, color: '#222', weight: 1, fillColor: color, fillOpacity: 0.95 });
    shape.bindPopup(() => popup(layer, f)).addTo(group);
  }
  drawn.set(layer.id, group.addTo(map));
}
// The first query in the list is drawn last, so it sits on top
const drawAll = () => [...layers].reverse().forEach(draw);

function zoomTo(layer) {
  const pts = layer.features.flatMap(f => f.line || [f.point]);
  map.fitBounds(L.latLngBounds(pts), { maxZoom: 17, padding: [30, 30] });
}

// ---------- panels ----------
function openPanel(title, ...content) {
  $('panelTitle').textContent = title;
  $('panelBody').replaceChildren(...content);
  $('panel').hidden = false;
  $('panel').scrollTop = 0;
}
const closePanel = () => { $('panel').hidden = true; };

function move(index, step) {
  const [item] = layers.splice(index, 1);
  layers.splice(index + step, 0, item);
  saveOrder(); drawAll(); showLayers();
}

function showLayers() {
  const sort = el('select', { ariaLabel: 'Sort queries' },
    el('option', { value: '', textContent: 'Sort by…' }),
    el('option', { value: 'name', textContent: 'Name' }),
    el('option', { value: 'added', textContent: 'Newest first' }),
    el('option', { value: 'count', textContent: 'Most results' }));
  sort.onchange = () => {
    const by = { name: (a, b) => a.name.localeCompare(b.name), added: (a, b) => b.added - a.added, count: (a, b) => b.features.length - a.features.length }[sort.value];
    if (by) { layers.sort(by); saveOrder(); drawAll(); showLayers(); }
  };
  const cards = layers.map((layer, i) => {
    const check = el('input', { type: 'checkbox', checked: layer.visible, ariaLabel: 'Show ' + layer.name });
    check.onchange = () => { layer.visible = check.checked; save(layer); drawAll(); };
    return el('div', { className: 'card' },
      el('div', { className: 'row' }, check, el('div', { className: 'grow' },
        el('div', { className: 'name', textContent: layer.name }),
        el('div', { className: 'small', textContent: layer.features.length + ' results' + (layer.dataDate ? ', data from ' + layer.dataDate.slice(0, 10) : '') }))),
      el('div', { className: 'row' },
        button('Go to', () => { layer.visible = true; save(layer); drawAll(); closePanel(); zoomTo(layer); }),
        button('Edit', () => showEdit(layer)),
        button('↑', () => move(i, -1), { disabled: i === 0, ariaLabel: 'Move up' }),
        button('↓', () => move(i, 1), { disabled: i === layers.length - 1, ariaLabel: 'Move down' })));
  });
  openPanel('Layers',
    button('Add query files', () => $('fileInput').click(), { className: 'primary' }),
    ...(layers.length ? [el('div', { className: 'row' }, sort), ...cards]
      : [el('p', { textContent: 'No queries yet. Export one on your computer, copy it to this phone, then add it here.' })]));
}

function showLegend() {
  const cards = layers.filter(l => l.visible).map(layer => {
    // Count each feature under the first rule it matches
    const counts = new Map();
    for (const f of layer.features) {
      const s = FieldData.styleFor(layer, f.tags);
      counts.set(s, (counts.get(s) || 0) + 1);
    }
    return el('div', { className: 'card' }, el('div', { className: 'name', textContent: layer.name }),
      ...[...layer.rules, layer.fallback].map(s => el('div', { className: 'row' }, dot(s.color),
        el('span', { className: 'grow', textContent: s.label }), el('span', { className: 'small', textContent: String(counts.get(s) || 0) }))));
  });
  openPanel('Legend', ...(cards.length ? cards : [el('p', { textContent: 'No layers are showing.' })]));
}

function showEdit(layer) {
  const name = el('input', { type: 'text', value: layer.name, className: 'grow', ariaLabel: 'Name' });
  const rules = layer.rules.map(r => ({ ...r }));
  const fallback = { ...layer.fallback };
  const list = el('div');

  const styleInputs = style => {
    const color = el('input', { type: 'color', value: style.color, ariaLabel: 'Colour' });
    color.oninput = () => { style.color = color.value; };
    const label = el('input', { type: 'text', value: style.label, className: 'grow', ariaLabel: 'Meaning' });
    label.oninput = () => { style.label = label.value; };
    return el('div', { className: 'row' }, color, label);
  };
  const describe = tags => Object.entries(tags).map(([k, v]) => v === null ? k + ' is missing' : v === '*' ? k + ' is set' : k + ' = ' + v).join(' and ');
  const renderRules = () => list.replaceChildren(
    ...rules.map((r, i) => el('div', { className: 'card' },
      el('div', { className: 'row' }, el('span', { className: 'grow small', textContent: 'When ' + describe(r.tags) }),
        button('Remove', () => { rules.splice(i, 1); renderRules(); })),
      styleInputs(r))),
    el('div', { className: 'card' }, el('div', { className: 'small', textContent: 'Everything else' }), styleInputs(fallback)));
  renderRules();

  const key = el('input', { type: 'text', placeholder: 'tag, e.g. backrest', autocapitalize: 'off', className: 'grow' });
  const kind = el('select', { ariaLabel: 'Condition' },
    el('option', { value: 'missing', textContent: 'is missing' }),
    el('option', { value: 'any', textContent: 'is set' }),
    el('option', { value: 'equals', textContent: 'equals' }));
  const value = el('input', { type: 'text', placeholder: 'value', autocapitalize: 'off', hidden: true });
  kind.onchange = () => { value.hidden = kind.value !== 'equals'; };
  const add = button('Add colour rule', () => {
    const k = key.value.trim();
    if (!k || (kind.value === 'equals' && !value.value.trim())) return toast('Fill in the tag and value first.');
    const v = kind.value === 'missing' ? null : kind.value === 'any' ? '*' : value.value.trim();
    rules.push({ color: '#dc2626', label: describe({ [k]: v }), tags: Object.fromEntries([[k, v]]) });
    key.value = value.value = '';
    renderRules();
  });

  let armed = false;
  const remove = button('Delete this query', async () => {
    if (!armed) { armed = true; remove.textContent = 'Tap again to delete'; return; }
    await store('readwrite', s => s.delete(layer.id));
    layers = layers.filter(l => l !== layer);
    layer.visible = false; draw(layer); showLayers();
  });

  openPanel('Edit query',
    el('div', { className: 'row' }, name),
    el('h3', { textContent: 'Colours and meanings' }), list,
    el('div', { className: 'row' }, key, kind, value), add,
    el('p'),
    button('Save', () => {
      Object.assign(layer, { name: name.value.trim() || layer.name, rules, fallback });
      save(layer); drawAll(); showLayers();
    }, { className: 'primary' }),
    ...(layer.query ? [el('h3', { textContent: 'Query' }), el('div', { className: 'popup small', textContent: layer.query })] : []),
    el('p'), remove);
}

// ---------- import ----------
$('fileInput').onchange = async () => {
  const problems = [];
  let added = null, count = 0;
  for (const file of $('fileInput').files) {
    try {
      const layer = FieldData.parseFile(await file.text(), file.name);
      Object.assign(layer, { id: Date.now() + '-' + Math.random().toString(36).slice(2), added: Date.now(), visible: true });
      layers.unshift(layer); added = layer; count++;
      await save(layer);
    } catch (e) { problems.push(file.name + ': ' + e.message); }
  }
  $('fileInput').value = '';
  saveOrder(); drawAll(); showLayers();
  if (added) zoomTo(added);
  toast(problems.length ? problems.join('; ') : 'Added ' + count);
};

// ---------- location ----------
let watch = null, me, accuracy;
function stopLocating() {
  navigator.geolocation.clearWatch(watch);
  watch = null;
  if (me) { me.remove(); accuracy.remove(); me = null; }
  $('locateBtn').textContent = 'My location';
}
$('locateBtn').onclick = () => {
  if (watch !== null) return stopLocating();
  closePanel();
  let first = true;
  $('locateBtn').textContent = 'Stop location';
  watch = navigator.geolocation.watchPosition(pos => {
    const here = [pos.coords.latitude, pos.coords.longitude];
    if (!me) {
      accuracy = L.circle(here, { radius: pos.coords.accuracy, interactive: false, weight: 1 }).addTo(map);
      me = L.circleMarker(here, { radius: 9, color: '#fff', weight: 3, fillColor: '#7c3aed', fillOpacity: 1, interactive: false }).addTo(map);
    }
    me.setLatLng(here); accuracy.setLatLng(here).setRadius(pos.coords.accuracy);
    if (first) { map.setView(here, 17); first = false; }
  }, err => {
    if (err.code === 1) { stopLocating(); toast('Location permission was denied.'); }
    else toast('Waiting for a location fix…');
  }, { enableHighAccuracy: true, timeout: 20000 });
};

$('layersBtn').onclick = showLayers;
$('legendBtn').onclick = showLegend;
$('closeBtn').onclick = closePanel;

openDb().then(async d => {
  db = d;
  layers = (await store('readonly', s => s.getAll())).sort((a, b) => a.order - b.order);
  drawAll();
  if (layers.length) zoomTo(layers[0]); else showLayers();
}).catch(() => toast('Could not open storage.'));
