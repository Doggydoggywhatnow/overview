// Parsing and colour rules. No DOM access, so it can be tested with Node.
(function (root) {
  const DEFAULT_STYLE = { color: '#2563eb', label: 'Result' };

  function cleanColor(c, fallback) {
    return /^#[0-9a-f]{6}$/i.test(c) ? c : fallback;
  }

  function cleanRules(rules) {
    return (Array.isArray(rules) ? rules : [])
      .filter(r => r && r.tags && typeof r.tags === 'object')
      .map(r => ({ color: cleanColor(r.color, DEFAULT_STYLE.color), label: String(r.label || ''), tags: r.tags }));
  }

  // A rule value of null means "tag is missing", "*" means "tag has any value"
  function matches(rule, tags) {
    return Object.entries(rule.tags).every(([k, v]) => {
      const has = Object.prototype.hasOwnProperty.call(tags, k);
      if (v === null) return !has;
      return has && (v === '*' || tags[k] === v);
    });
  }

  function styleFor(layer, tags) {
    return layer.rules.find(r => matches(r, tags)) || layer.fallback;
  }

  function toFeature(e) {
    const tags = e.tags || {};
    const id = e.type && e.id ? e.type + '/' + e.id : '';
    if (Array.isArray(e.geometry) && e.geometry.length > 1) {
      const line = e.geometry.filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon)).map(p => [p.lat, p.lon]);
      if (line.length > 1) return { id, tags, line };
    }
    const c = e.center || e;
    if (Number.isFinite(c.lat) && Number.isFinite(c.lon)) return { id, tags, point: [c.lat, c.lon] };
    return null;
  }

  // Accepts an .osmfield.json export or plain Overpass JSON output
  function parseFile(text, fileName) {
    let json;
    try { json = JSON.parse(text); } catch (e) { throw new Error('not a JSON file'); }
    if (!json || !Array.isArray(json.elements)) throw new Error('no Overpass results in this file');
    const features = json.elements.map(toFeature).filter(Boolean);
    if (!features.length) throw new Error('nothing with a location (use "out center;" or "out geom;")');
    const f = json.fallback || {};
    return {
      name: String(json.name || fileName.replace(/(\.osmfield)?\.json$/i, '')),
      query: String(json.query || ''),
      dataDate: String((json.osm3s && json.osm3s.timestamp_osm_base) || json.created || ''),
      rules: cleanRules(json.legend),
      fallback: { color: cleanColor(f.color, DEFAULT_STYLE.color), label: String(f.label || DEFAULT_STYLE.label) },
      features
    };
  }

  const api = { parseFile, styleFor, matches };
  if (typeof module !== 'undefined') module.exports = api;
  else root.FieldData = api;
})(this);
