// Inhalt einer Presenton-Folie für Agenten: Schema ableiten, Inhalt lesen, Inhalt einsetzen.
// Vereinfachter Nachbau von Presenton (Apache 2.0):
//   servers/fastapi/templates/v2/schema.py        (_node_for_element, _array_schema_for_repeated_children)
//   servers/fastapi/api/v1/ppt/endpoints/presentation.py (_apply_template_content_to_*)
// Eine Folie ist ein Layout (ui = {id, components:[{id, elements:[…]}]}). Bearbeitbar sind benannte,
// nicht dekorative Elemente; benannte flex/grid/group-Elemente bilden Objekte, flex/grid mit gleichartigen
// Kindern Listen (z. B. Karten, Punkte). Inhalt = {<Komponente>: {<Feld>: Wert | {…} | […]}}.
// Unterschiede zu Presenton: keine Bild-/Icon-Generierung (Icons per Name aus dem Vorlagen-Repo, Bilder per
// Adresse), Tabellen/Infografiken/Formeln bleiben unverändert, keine Wiederholung ganzer Komponenten.

const SUFFIX = /_\d+$/;
const LEAF = new Set(["text", "image", "text-list", "chart"]);
const CONTAINERS = new Set(["flex", "grid", "group"]);
const ICON_PATH = /^\/?static\/icons\/(thin|light|regular|bold|fill|duotone)\/([a-z0-9-]+?)(?:-(?:thin|light|bold|fill|duotone))?\.svg$/;
const ICON_NAME = /^[a-z0-9][a-z0-9-]{0,60}$/;
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const nameOf = (e) => (typeof e?.name === "string" && e.name.trim() ? e.name.trim() : null);
const kids = (e) => (Array.isArray(e?.children) ? e.children.filter(isObj) : []);
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));
const strip = (name, suffix) => (suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : name);
const suffixOf = (name) => SUFFIX.exec(name ?? "")?.[0] ?? null;

// ---------- Schema ----------
function leafSchema(e) {
  if (e.type === "text") return compact({ type: "string", minLength: e.min_length, maxLength: e.max_length });
  if (e.type === "image") return e.is_icon
    ? { type: "object", properties: { icon: { type: "string", description: "Phosphor-Icon-Name, z. B. rocket, users, chart-line" } }, additionalProperties: false }
    : { type: "object", properties: { url: { type: "string", description: "Bildadresse (/static/… aus dem Vorlagen-Repo oder https)" } }, additionalProperties: false };
  if (e.type === "text-list") return compact({ type: "array", minItems: e.min_items, maxItems: e.max_items,
    items: compact({ type: "string", minLength: e.min_item_length, maxLength: e.max_item_length }) });
  return { type: "object", properties: {
    categories: { type: "array", items: { type: "string" } },
    series: { type: "array", items: { type: "object", properties: { name: { type: "string" }, values: { type: "array", items: { type: "number" } } }, required: ["values"] } },
  }, additionalProperties: false };
}
/** Schlüssel für eine Liste von Knoten: doppelte Namen bekommen _2, _3 … (wie _add_property). */
function keyed(nodes, suffix) {
  const used = new Set();
  return nodes.map((n) => {
    const base = strip(n.name, suffix);
    let key = base;
    for (let i = 2; used.has(key); i++) key = `${base}_${i}`;
    used.add(key);
    return { ...n, key };
  });
}
function stripSchema(schema, suffix) {
  if (Array.isArray(schema)) return schema.map((s) => stripSchema(s, suffix));
  if (!isObj(schema)) return schema;
  const out = {};
  for (const [k, v] of Object.entries(schema)) {
    out[k] = k === "properties" && isObj(v) ? Object.fromEntries(Object.entries(v).map(([pk, pv]) => [strip(pk, suffix), stripSchema(pv, suffix)])) : stripSchema(v, suffix);
  }
  return out;
}
const comparable = (v) => (Array.isArray(v) ? v.map(comparable) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, comparable(v[k])])) : v);

/** Knoten {name, schema, el, kind: "leaf"|"object"|"array", items?} oder null (nicht bearbeitbar). */
function node(e) {
  if (!isObj(e)) return null;
  if (e.type === "container") return node(e.child);
  if (CONTAINERS.has(e.type)) {
    const children = kids(e);
    const childNodes = children.map((c) => ({ c, n: node(c) })).filter((x) => x.n);
    const name = nameOf(e);
    if (!childNodes.length || !name) return null;
    if (e.type !== "group" && childNodes.length === children.length && (childNodes.length >= 2 || (Number(e.max_children) > childNodes.length))) {
      const items = childNodes.map(({ n }) => stripSchema(n.schema, suffixOf(n.name)));
      const first = JSON.stringify(comparable(items[0]));
      if (items.every((s) => JSON.stringify(comparable(s)) === first)) {
        return { name, el: e, kind: "array", schema: compact({ type: "array", minItems: e.min_children, maxItems: e.max_children, items: items[0] }) };
      }
    }
    const props = keyed(childNodes.map((x) => x.n));
    return { name, el: e, kind: "object", schema: objectSchema(props) };
  }
  if (!LEAF.has(e.type) || e.decorative !== false || !nameOf(e)) return null;
  return { name: nameOf(e), el: e, kind: "leaf", schema: leafSchema(e) };
}
const objectSchema = (props) => ({ type: "object", properties: Object.fromEntries(props.map((p) => [p.key, p.schema])), additionalProperties: false });
const elementNodes = (elements, suffix) => keyed((Array.isArray(elements) ? elements : []).map(node).filter(Boolean), suffix);

/** Eindeutige Inhalts-Schlüssel der Komponenten (wie _template_component_content_keys). */
export function componentKeys(components) {
  const ids = components.map((c, i) => (typeof c?.id === "string" && c.id ? c.id : `component_${i}`));
  const counts = {};
  for (const id of ids) counts[id] = (counts[id] ?? 0) + 1;
  const seen = {}, used = new Set();
  return ids.map((id) => {
    const n = (seen[id] = (seen[id] ?? -1) + 1);
    const base = counts[id] > 1 ? `${id}_${n}` : id;
    let key = base;
    for (let i = 1; used.has(key); i++) key = `${base}_${i}`;
    used.add(key);
    return key;
  });
}
const components = (ui) => (Array.isArray(ui?.components) ? ui.components : []);

/** JSON-Schema des Folieninhalts für ein Layout (nur Komponenten mit bearbeitbaren Feldern). */
export function contentSchema(ui) {
  const comps = components(ui), keys = componentKeys(comps), properties = {};
  comps.forEach((c, i) => {
    const props = elementNodes(c?.elements);
    if (props.length) properties[keys[i]] = objectSchema(props);
  });
  return { type: "object", properties, additionalProperties: false };
}

// ---------- Lesen ----------
const runsText = (runs) => (Array.isArray(runs) ? runs.map((r) => (typeof r?.text === "string" ? r.text : "")).join("") : "");
function leafValue(e) {
  if (e.type === "text") return runsText(e.runs) || (typeof e.text === "string" ? e.text : "");
  if (e.type === "image") {
    const data = typeof e.data === "string" ? e.data : "";
    if (e.is_icon) return { icon: ICON_PATH.exec(data)?.[2] ?? null };
    return { url: /replaceable_template_image|placeholder\.svg/.test(data) ? null : data || null };
  }
  if (e.type === "text-list") return (Array.isArray(e.items) ? e.items : []).map((it) => (Array.isArray(it) ? runsText(it) : typeof it === "string" ? it : ""));
  return { categories: clone(e.categories) ?? [], series: (Array.isArray(e.series) ? e.series : []).map((s) => compact({ name: s?.name, values: clone(s?.values) ?? [] })) };
}
function valueOf(n, suffix) {
  const e = n.el;
  if (n.kind === "leaf") return leafValue(e);
  const children = kids(e);
  if (n.kind === "array") return children.map((c) => { const cn = node(c); return valueOf(cn, suffixOf(cn.name)); });
  return Object.fromEntries(elementNodes(children, suffix).map((p) => [p.key, valueOf(p, suffix)]));
}
/** Aktueller Inhalt einer Folie in der Form von contentSchema. */
export function readContent(ui) {
  const comps = components(ui), keys = componentKeys(comps), out = {};
  comps.forEach((c, i) => {
    const props = elementNodes(c?.elements);
    if (props.length) out[keys[i]] = Object.fromEntries(props.map((p) => [p.key, valueOf(p)]));
  });
  return out;
}

// ---------- Prüfen ----------
/** {errors, warnings}. Fehlende Felder sind erlaubt (bleiben unverändert). Zu lange Texte sind nur Warnungen:
 * Presentons eigene Beispieltexte überschreiten maxLength oft leicht. */
export function checkContent(schema, value, path = "content") {
  const errors = [], warnings = [];
  const walk = (s, v, p) => {
    if (v === undefined || v === null) return;
    if (s.type === "string") {
      if (typeof v !== "string" && typeof v !== "number") return errors.push(`${p}: Text erwartet`);
      const len = String(v).length;
      if (s.maxLength && len > s.maxLength) warnings.push(`${p}: ${len} Zeichen, empfohlen höchstens ${s.maxLength} – sonst läuft der Text über`);
      return;
    }
    if (s.type === "number") { if (typeof v !== "number" || !Number.isFinite(v)) errors.push(`${p}: Zahl erwartet`); return; }
    if (s.type === "array") {
      if (!Array.isArray(v)) return errors.push(`${p}: Liste erwartet`);
      if (v.length < Math.max(1, s.minItems ?? 1)) errors.push(`${p}: ${v.length} Einträge, mindestens ${Math.max(1, s.minItems ?? 1)}`);
      if (s.maxItems !== undefined && v.length > s.maxItems) errors.push(`${p}: ${v.length} Einträge, höchstens ${s.maxItems}`);
      v.forEach((x, i) => walk(s.items ?? {}, x, `${p}[${i}]`));
      return;
    }
    if (s.type === "object") {
      if (!isObj(v)) return errors.push(`${p}: Objekt erwartet`);
      const props = s.properties ?? {};
      for (const k of Object.keys(v)) {
        if (!(k in props)) errors.push(`${p}.${k}: unbekanntes Feld (erlaubt: ${Object.keys(props).join(", ") || "keine"})`);
        else walk(props[k], v[k], `${p}.${k}`);
      }
      for (const k of s.required ?? []) if (v[k] === undefined) errors.push(`${p}.${k}: fehlt`);
    }
  };
  walk(schema, value, path);
  return { errors, warnings };
}

// ---------- Einsetzen ----------
function applyLeaf(e, v) {
  const out = clone(e);
  if (e.type === "text") {
    if (typeof v !== "string" && typeof v !== "number") return out;
    const first = Array.isArray(e.runs) && isObj(e.runs[0]) ? e.runs[0] : {};
    out.runs = [{ ...clone(first), ...(first.font || !e.font ? {} : { font: clone(e.font) }), text: String(v) }];
    delete out.text;
    return out;
  }
  if (e.type === "image") {
    if (!isObj(v)) return out;
    if (e.is_icon && typeof v.icon === "string" && ICON_NAME.test(v.icon)) {
      const weight = ICON_PATH.exec(typeof e.data === "string" ? e.data : "")?.[1] ?? "bold";
      out.data = `/static/icons/${weight}/${v.icon}${weight === "regular" ? "" : "-" + weight}.svg`;
    } else if (!e.is_icon && typeof v.url === "string" && /^(https:\/\/|\/?static\/|http:\/\/localhost(:\d+)?\/media\/)/.test(v.url)) out.data = v.url;
    return out;
  }
  if (e.type === "text-list") {
    if (!Array.isArray(v)) return out;
    const items = Array.isArray(e.items) ? e.items : [];
    out.items = v.filter((t) => typeof t === "string" && t).map((t, i) => {
      const first = Array.isArray(items[i] ?? items[0]) && isObj((items[i] ?? items[0])[0]) ? (items[i] ?? items[0])[0] : {};
      return [{ ...clone(first), text: t }];
    });
    return out;
  }
  if (e.type === "chart" && isObj(v)) {
    if (Array.isArray(v.categories)) out.categories = v.categories.map(String);
    if (Array.isArray(v.series)) {
      const old = Array.isArray(e.series) ? e.series : [];
      out.series = v.series.filter(isObj).map((s, i) => ({ ...clone(old[i] ?? old[0] ?? {}), ...(typeof s.name === "string" ? { name: s.name } : {}), values: (Array.isArray(s.values) ? s.values : []).map(Number).map((x) => (Number.isFinite(x) ? x : 0)) }));
    }
  }
  return out;
}
/** Namen einer Kopie für Eintrag index neu nummerieren (wie _normalize_repeated_names). */
function renumber(v, index) {
  if (Array.isArray(v)) return v.forEach((x) => renumber(x, index));
  if (!isObj(v)) return;
  if (typeof v.name === "string") v.name = v.name.replace(/_\d+(?=_|$)/g, `_${index + 1}`);
  for (const x of Object.values(v)) renumber(x, index);
}
function applyNode(e, v, suffix) {
  if (v === undefined || v === null) return clone(e);
  if (e.type === "container") return { ...clone(e), child: applyNode(e.child, v, suffix) };
  const n = node(e);
  if (!n) return clone(e);
  if (n.kind === "leaf") return applyLeaf(e, v);
  const children = kids(e);
  if (n.kind === "array") {
    if (!Array.isArray(v) || !v.length) return clone(e);
    const out = clone(e);
    out.children = v.map((item, i) => {
      const src = clone(children[Math.min(i, children.length - 1)]);
      delete src.__presenton_manual_position;
      if (i >= children.length) renumber(src, i);
      return applyNode(src, item, suffixOf(node(src)?.name));
    });
    return out;
  }
  if (!isObj(v)) return clone(e);
  return { ...clone(e), children: applyList(e.children, v, suffix) };
}
function applyList(elements, v, suffix) {
  const list = Array.isArray(elements) ? elements : [];
  const byEl = new Map(elementNodes(list, suffix).map((p) => [p.el, p.key]));
  return list.map((el) => {
    const n = node(el);
    const key = n ? byEl.get(n.el) : undefined;
    return key !== undefined && key in v ? applyNode(el, v[key], suffix) : clone(el);
  });
}
/** Neues ui mit eingesetztem Inhalt. Fehlende Felder bleiben, wie sie sind. */
export function applyContent(ui, content) {
  if (!isObj(ui) || !isObj(content)) return clone(ui);
  const out = clone(ui), keys = componentKeys(components(ui));
  out.components = components(ui).map((c, i) => {
    const v = content[keys[i]];
    return isObj(v) && Array.isArray(c?.elements) ? { ...clone(c), elements: applyList(c.elements, v) } : clone(c);
  });
  return out;
}
