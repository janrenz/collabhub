// Layout einer Folie wechseln und den Inhalt mitnehmen.
// Der Inhalt wird nach Bedeutung zerlegt (Titel, Überzeile, Einträge/Karten, Punkte, Fließtext, Zahlen, Bilder,
// Icons, Diagramme) und nach Bedeutung ins neue Layout verteilt. Gleicher Pfad und gleicher Feldname haben Vorrang
// (Layouts derselben Familie). Beispieltexte des alten Layouts bleiben zurück, Hilfsfelder (Datum, Fußzeile,
// Seitenzahl) bekommen nur Inhalt mit passendem Namen. Was keinen Platz findet, kommt in die Sprechernotizen.
// Eigene eingefügte Elemente bleiben.
import { contentSchema, readContent, applyContent, checkContent } from "./content.js";
import { slideFromLayout } from "./model.js";
import { istEigen, istAufgeloest, istFreiesLayout } from "./frei.js";

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clean = (s) => String(s ?? "").trim();
export const NOTES_HEAD = "Aus dem vorigen Layout (nicht untergebracht):";

// ---------- Rollen ----------
const ENUM_VALUE = /^(?:0?\d|\d\d|[ivx]{1,4}|[a-h])[.)]?$/i;
const NUMBER_VALUE = /^[~≈<>+\-–]?\s*[\d.,]+\s*(?:%|\+|x|×|k|m|mio\.?|mrd\.?|bn|€|\$|£|h|min|tsd\.?)?\+?$/i;
/** Rolle eines Feldes aus Name, Typ und (Beispiel-)Wert. */
export function role(key, type, sample) {
  const k = String(key ?? "").toLowerCase();
  if (type === "image" || type === "icon" || type === "chart") return type;
  if (type === "list") return "list";
  if (type !== "text") return "other";
  const v = clean(sample);
  if (/(^|_)(datum|date|fusszeile|footer|absender|logo|seite|page|copyright|website|url|email|kapitel_text|kapitel_nummer|foliennummer|seitenzahl|slide_number|page_number|pagination|pagination_text|footer_text|footer_value)(_|$)/.test(k)) return "meta";
  if (/(^|_)(nummer|number|num|nr|no|index|step|schritt|count)(_?\d*)$/.test(k) && (!v || ENUM_VALUE.test(v))) return "enum";
  if (v && ENUM_VALUE.test(v) && /num|nr|index|step|schritt|order/.test(k)) return "enum";
  if (/(^|_)(name|author|autor|presenter|referent|speaker|person|role|rolle|position|caption)/.test(k)) return "byline";
  if (/zahl|wert|value|kpi|metric|stat|percent|prozent|amount|figure|number/.test(k) || (v && v.length <= 8 && NUMBER_VALUE.test(v))) return "number";
  if (/ueberzeile|kicker|eyebrow|tagline|overline|subtitle|sub_title|untertitel|subheading|sub_heading|unterzeile|tag$|badge|label/.test(k)) return "kicker";
  if (/_titel_\d|titel_\d|karte\d*_titel|ueberschrift|heading|header|bezeichnung|card_title|item_title|column_title/.test(k)) return "heading";
  if (/titel|title|headline|dank|thanks/.test(k)) return "title";
  return "body";
}

function leafType(v) {
  if (typeof v === "string" || typeof v === "number") return "text";
  if (Array.isArray(v)) return v.every((x) => typeof x === "string") ? "list" : "array";
  if (isObj(v) && "url" in v) return "image";
  if (isObj(v) && "icon" in v) return "icon";
  if (isObj(v) && "categories" in v) return "chart";
  return isObj(v) ? "object" : "other";
}
function schemaType(s) {
  if (s?.type === "string" || s?.type === "number") return "text";
  if (s?.type === "array") return s.items?.type === "string" ? "list" : s.items?.type === "object" ? "group" : "other";
  if (s?.type === "object") {
    const p = s.properties ?? {};
    if ("url" in p) return "image";
    if ("icon" in p) return "icon";
    if ("categories" in p) return "chart";
    return "object";
  }
  return "other";
}
function getAt(obj, path) { let o = obj; for (const k of path) { if (o === undefined || o === null) return undefined; o = o[k]; } return o; }
function setAt(obj, path, v) {
  let o = obj;
  path.slice(0, -1).forEach((k, i) => { const nextNum = typeof path[i + 1] === "number"; if (o[k] === undefined) o[k] = nextNum ? [] : {}; o = o[k]; });
  o[path[path.length - 1]] = v;
}
const empty = (type, v) => (type === "text" ? !clean(v) : type === "list" ? !v.some((x) => clean(x)) : type === "image" ? !v?.url : type === "icon" ? !v?.icon : false);

// ---------- Quelle zerlegen ----------
// Blätter eines Objekts (ohne Listen von Objekten), mit Beispielwert zum Herausfiltern von Vorlagentext.
function leaves(value, defaults, path, out) {
  const t = leafType(value);
  if (t === "object") { for (const [k, v] of Object.entries(value)) leaves(v, isObj(defaults) ? defaults[k] : undefined, [...path, k], out); return out; }
  if (t === "array") {
    out.push({ path, key: path[path.length - 1], type: "group", items: value.map((x, i) => leaves(x, Array.isArray(defaults) ? defaults[i] ?? defaults[0] : undefined, [...path, i], [])) });
    return out;
  }
  if (t === "other" || empty(t, value)) return out;
  if (defaults !== undefined && same(value, defaults)) return out;
  out.push({ path, key: String(path[path.length - 1]), type: t, value: t === "list" ? value.filter((x) => clean(x)).map(clean) : t === "text" ? clean(value) : value });
  return out;
}
// Nummerierte Geschwister als Einträge erkennen: karte1_titel/karte1_text (Nummer in der Mitte) oder
// ueberschrift_1/text_1/icon_1 (Nummer am Ende, gleiche Nummer = gleicher Eintrag).
const MID = /^(.*?[a-z])_?(\d{1,2})_(.+)$/i;
const TRAIL = /^(.*?[a-z])_?(\d{1,2})$/i;
function numberedGroups(fields) {
  const groups = new Map();
  for (const f of fields) {
    const parent = f.path.slice(0, -1).join("/");
    let gk, idx, sub;
    const m = MID.exec(f.key), t = TRAIL.exec(f.key);
    if (m) { gk = `${parent}|${m[1]}`; idx = Number(m[2]); sub = m[3]; }
    else if (t) { gk = `${parent}|#`; idx = Number(t[2]); sub = t[1]; }
    else continue;
    if (!groups.has(gk)) groups.set(gk, new Map());
    const g = groups.get(gk);
    if (!g.has(idx)) g.set(idx, []);
    g.get(idx).push({ ...f, key: sub });
  }
  const out = [];
  for (const [, g] of groups) if (g.size >= 2) out.push([...g.entries()].sort((a, b) => a[0] - b[0]).map(([, fs]) => fs));
  return out;
}
/** Ein Eintrag (Karte, Spalte, Schritt) aus seinen Feldern. */
function toItem(fields) {
  const it = { heading: "", text: [], bullets: [], number: "", byline: "", icon: null, image: null, sources: [] };
  for (const f of fields) {
    const r = role(f.key, f.type, f.value);
    it.sources.push(f);
    if (f.type === "group") { for (const sub of f.items) { const x = toItem(sub); it.bullets.push(...itemLines(x)); } continue; }
    if (r === "icon") it.icon ??= f.value;
    else if (r === "image") it.image ??= f.value;
    else if (r === "list") it.bullets.push(...f.value);
    else if (r === "enum" || r === "meta" || r === "chart" || r === "other") continue;
    else if ((r === "title" || r === "heading" || r === "kicker") && !it.heading) it.heading = f.value;
    else if (r === "number" && !it.number) it.number = String(f.value);
    else if (r === "byline" && !it.byline) it.byline = f.value;
    else it.text.push(String(f.value));
  }
  return it;
}
const itemHasText = (it) => !!(it.heading || it.text.length || it.bullets.length || it.number || it.byline);
function itemLines(it) {
  const body = [...it.text, ...it.bullets].join(" · ");
  const head = [it.number, it.heading].filter(Boolean).join(" ");
  const line = head && body ? `${head}: ${body}` : head || body;
  return line ? [line + (it.byline ? ` (${it.byline})` : "")] : it.byline ? [it.byline] : [];
}

/** Bedeutungsmodell des bisherigen Inhalts. */
function analyse(content, defaults) {
  const all = leaves(content, defaults, [], []);
  const model = { title: [], kicker: [], heading: [], body: [], bullets: [], items: [], number: [], byline: [], meta: [], image: [], icon: [], chart: [], fields: all };
  const grouped = new Set();
  for (const g of numberedGroups(all.filter((f) => f.type !== "group"))) {
    const items = g.map(toItem).filter((it) => itemHasText(it) || it.icon || it.image);
    if (items.length) { model.items.push(...items); g.flat().forEach((f) => grouped.add(f.path.join("/"))); }
  }
  for (const f of all) {
    if (grouped.has(f.path.join("/"))) continue;
    if (f.type === "group") { model.items.push(...f.items.map(toItem).filter((it) => itemHasText(it) || it.icon || it.image)); continue; }
    const r = role(f.key, f.type, f.value);
    const entry = { ...f, role: r };
    if (r === "list") model.bullets.push(entry);
    else if (r === "enum") continue;
    else if (model[r]) model[r].push(entry);
    else model.body.push(entry);
  }
  // Ohne Titelfeld wird die erste Überschrift zum Titel.
  if (!model.title.length && model.heading.length) model.title.push(model.heading.shift());
  if (!model.title.length && model.kicker.length && !model.body.length && !model.items.length) model.title.push(model.kicker.shift());
  return model;
}

// ---------- Ziel zerlegen ----------
function slots(schema, example, path = [], out = []) {
  const t = schemaType(schema);
  if (t === "object") { for (const [k, s] of Object.entries(schema.properties ?? {})) slots(s, isObj(example) ? example[k] : undefined, [...path, k], out); return out; }
  if (t === "other") return out;
  const key = String(path[path.length - 1]);
  if (t === "group") {
    const ex = Array.isArray(example) ? example : [];
    out.push({ path, key, type: t, schema, example: ex, fields: slots(schema.items, ex[0], [], []) });
    return out;
  }
  out.push({ path, key, type: t, schema, example, role: role(key, t, example) });
  return out;
}
// Nummerierte Geschwister im Ziel als feste Gruppe (Einträge = vorhandene Nummern).
function virtualGroups(list) {
  const out = [];
  for (const g of numberedGroups(list.filter((s) => s.type !== "group"))) {
    const entries = g.map((fs) => fs.map((f) => ({ ...f, role: role(f.key, f.type, f.example) })));
    out.push({ type: "vgroup", entries, members: new Set(g.flat().map((f) => f.path.join("/"))) });
  }
  return out;
}

// ---------- Einsetzen ----------
function fitText(slot, text) {
  if (slot.type === "list") {
    const items = String(text).split(/\n+/).map((x) => x.replace(/^[•\-–*]\s*/, "").trim()).filter(Boolean);
    return items.length ? items : undefined;
  }
  return clean(text) ? String(text) : undefined;
}

/**
 * Folie auf ein anderes Layout der Vorlage umstellen.
 * slide: bisherige Folie; from: bisheriges Vorlagen-Layout (für Beispieltexte, darf fehlen); to: neues Layout.
 * Ergebnis: { slide, carried, dropped } – dropped sind Texte, die keinen Platz fanden (stehen auch in den Notizen).
 */
export function relayout(slide, from, to, { notes = true } = {}) {
  const next = slideFromLayout(to);
  if (slide?.id) next.id = slide.id;
  if (slide?.notes) next.notes = slide.notes;
  const eigene = (Array.isArray(slide?.ui?.components) ? slide.ui.components : []).filter(istEigen);
  // Aufgelöstes Layout: Auf einer freien Folie bleiben die Teile, wo sie sind. Sonst fließt ihr Inhalt ins neue Layout zurück.
  const zurueck = slide?.ui?.frei && !istFreiesLayout(to) ? eigene.filter(istAufgeloest) : [];
  const own = eigene.filter((c) => !zurueck.includes(c));
  if (slide?.ui?.frei && !zurueck.length) next.ui = { ...next.ui, frei: true };
  const rest0 = slide?.ui?.components?.filter((c) => !eigene.includes(c)) ?? [];
  if (zurueck.length) rest0.push({ id: "frei", elements: zurueck.flatMap((c) => c.elements ?? []) });
  const prev = readContent(slide?.ui ? { ...slide.ui, components: rest0 } : slide?.ui);
  const defaults = from ? readContent(slideFromLayout(from).ui) : {};
  const schema = contentSchema(next.ui);
  const example = readContent(next.ui);
  const model = analyse(prev, defaults);
  const all = slots(schema, example);
  const vgroups = virtualGroups(all);
  const inV = new Set(vgroups.flatMap((g) => [...g.members]));
  const free = all.filter((s) => !inV.has(s.path.join("/")));
  // Ohne Titelfeld ist die erste Überschrift oben der Titel (slide_heading, ueberschrift …).
  if (!free.some((s) => s.role === "title")) { const h0 = free.find((s) => s.role === "heading"); if (h0) h0.role = "title"; }
  const content = {};
  const filled = new Set();
  const put = (slot, v, path = slot.path) => {
    if (v === undefined) return false;
    setAt(content, path, v); filled.add(slot); return true;
  };
  const used = new Set();
  const take = (arr) => { const x = arr.find((e) => !used.has(e)); if (x) used.add(x); return x; };
  const pool = ["title", "kicker", "heading", "body", "bullets", "number", "byline", "meta", "image", "icon", "chart"];

  // 1. Gleicher Pfad, dann gleicher Feldname (Layouts derselben Familie).
  const scalars = pool.flatMap((p) => model[p]);
  for (const match of [(e, s) => e.path.join("/") === s.path.join("/"), (e, s) => e.key === s.key]) {
    for (const s of free) {
      if (filled.has(s) || s.type === "group") continue;
      const e = scalars.find((x) => !used.has(x) && x.type === s.type && match(x, s));
      if (e) { used.add(e); put(s, s.type === "list" ? listPart(s, e.value) : e.value); }
    }
  }
  // Liste kürzen; was nicht hineinpasst, bleibt als weitere Punkte im Vorrat.
  const listPart = (s, values) => {
    const max = s.schema.maxItems ?? Infinity;
    if (values.length > max) model.bullets.push({ type: "list", key: "_rest", path: [], value: values.slice(max) });
    return values.slice(0, max);
  };
  const fillRole = (r, src) => {
    for (const s of free) {
      if (filled.has(s) || s.type === "group" || s.role !== r) continue;
      const e = take(src);
      if (!e) return;
      if (s.type === "list") put(s, listPart(s, e.type === "list" ? e.value : fitText(s, e.value) ?? []));
      else put(s, e.type === "list" ? e.value.join("\n") : e.value);
    }
  };
  // 2. Titel, Überzeile, Bilder, Icons, Diagramme, Zahlen, Namen, Hilfsfelder.
  fillRole("title", model.title);
  fillRole("title", model.heading);
  // Kein Titelfeld: Titel in eine Überschrift oder Überzeile.
  if (!free.some((s) => s.role === "title")) { fillRole("heading", model.title); fillRole("kicker", model.title); }
  fillRole("kicker", model.kicker);
  fillRole("image", model.image);
  fillRole("icon", model.icon);
  fillRole("chart", model.chart);
  fillRole("byline", model.byline);

  // 3. Einträge (Karten, Spalten, Schritte). Ohne Einträge in der Quelle: Punkte bzw. Absätze als Einträge.
  const texty = (fs) => fs.some((f) => ["title", "heading", "kicker", "body", "list"].includes(f.role));
  const groupsOut = [...free.filter((s) => s.type === "group" && texty(s.fields)), ...vgroups.filter((g) => g.entries.every(texty)),
    ...free.filter((s) => s.type === "group" && !texty(s.fields))];
  let items = model.items.slice();
  let itemsFromBullets = false, itemsFromBody = false;
  if (!items.length && groupsOut.length) {
    const bl = model.bullets.filter((e) => !used.has(e)).flatMap((e) => e.value);
    if (bl.length) { items = bl.map((t) => ({ heading: "", text: [t], bullets: [], number: "", byline: "", icon: null, image: null })); itemsFromBullets = true; }
    else {
      const paras = model.body.filter((e) => !used.has(e)).flatMap((e) => String(e.value).split(/\n{2,}|\n(?=[•\-–*])/)).map(clean).filter(Boolean);
      const heads = model.heading.filter((e) => !used.has(e));
      if (paras.length + heads.length >= 2) {
        items = paras.map((t, i) => ({ heading: heads[i] ? String(heads[i].value) : "", text: [t.replace(/^[•\-–*]\s*/, "")], bullets: [], number: "", byline: "", icon: null, image: null }));
        heads.slice(paras.length).forEach((h) => items.push({ heading: String(h.value), text: [], bullets: [], number: "", byline: "", icon: null, image: null }));
        itemsFromBody = true;
      } else if (!free.some((s) => (s.role === "body" || s.role === "list") && !filled.has(s))) {
        // Nur Einträge im Ziel: Titel/Überschrift und Text werden ein Eintrag.
        const head = model.title.find((e) => !used.has(e)) ?? heads[0];
        if (head || paras.length) { items = [{ heading: head ? String(head.value) : "", text: paras, bullets: [], number: "", byline: "", icon: null, image: null }]; if (head) used.add(head); itemsFromBody = true; }
      }
    }
  }
  // Mehr Punkte als Einträge: Punkte gleichmäßig auf die Einträge verteilen statt sie abzuschneiden.
  const capacity = groupsOut.filter((g) => texty(g.type === "group" ? g.fields : g.entries[0])).reduce((n, g) => n + (g.type === "group" ? g.schema.maxItems ?? Infinity : g.entries.length), 0);
  if (itemsFromBullets && capacity > 0 && items.length > capacity) {
    const per = Math.ceil(items.length / capacity), chunks = [];
    for (let i = 0; i < items.length; i += per) chunks.push({ heading: "", text: [], bullets: items.slice(i, i + per).flatMap((it) => it.text), number: "", byline: "", icon: null, image: null });
    items = chunks;
  }
  const usedItems = new Set();
  const fillEntry = (fields, it, i, setField) => {
    const by = (r) => fields.filter((f) => f.role === r || (r === "heading" && (f.role === "title" || f.role === "kicker") && !fields.some((x) => x.role === "heading")));
    const heads = by("heading"), bodies = by("body"), lists = by("list"), nums = by("number"), bys = by("byline");
    const done = new Set();
    const set = (f, v) => { if (v !== undefined && !done.has(f)) { setField(f, v); done.add(f); return true; } return false; };
    let text = [...it.text], bullets = [...it.bullets], heading = it.heading;
    // Nur Text, aber Platz für Überschrift + Text: kurzer Text → Überschrift, langer → Text.
    if (!heading && text.length === 1 && !bullets.length && heads.length) {
      const sp = /^(.{2,60}?)(?::\s+|\s+[–—-]\s+)(.+)$/s.exec(text[0]);
      if (sp && (bodies.length || lists.length)) { heading = sp[1]; text = [sp[2]]; }
      else if (!bodies.length && !lists.length) { heading = text[0]; text = []; }
    }
    if (heads[0]) set(heads[0], heading || "");
    else if (heading) text.unshift(heading);
    if (nums[0]) set(nums[0], it.number || (nums[0].example && !NUMBER_VALUE.test(clean(nums[0].example)) ? "" : it.number || ""));
    else if (it.number) text.unshift(it.number);
    if (bys[0]) set(bys[0], it.byline || "");
    else if (it.byline) text.push(it.byline);
    if (lists[0]) { const all = [...text, ...bullets]; set(lists[0], all.length ? all.slice(0, lists[0].schema.maxItems ?? Infinity) : [""]); const n = lists[0].schema.maxItems ?? Infinity; const rest = [...text, ...bullets].slice(n); text = rest; bullets = []; }
    if (bodies.length) {
      const parts = [...text, ...bullets];
      bodies.forEach((f, k) => set(f, k === bodies.length - 1 ? parts.slice(k).join("\n") : parts[k] ?? ""));
      text = []; bullets = [];
    }
    for (const f of fields) {
      if (done.has(f)) continue;
      if (f.role === "enum") set(f, enumLike(f.example, i));
      else if (f.role === "icon" && it.icon) set(f, it.icon);
      else if (f.role === "image" && it.image) set(f, it.image);
      else if (f.type === "text" && f.role !== "meta") set(f, "");
    }
    const rest = [...text, ...bullets];
    return rest;
  };
  const leftovers = [];
  for (const g of groupsOut) {
    const gt = texty(g.type === "group" ? g.fields : g.entries[0]);
    const left = items.filter((it) => !usedItems.has(it) && (gt || it.image || it.icon));
    if (!left.length) break;
    if (g.type === "group") {
      const min = Math.max(1, g.schema.minItems ?? 1), max = g.schema.maxItems ?? left.length;
      const chosen = left.slice(0, max);
      const arr = [];
      chosen.forEach((it, i) => {
        usedItems.add(it);
        const entry = {};
        const rest = fillEntry(g.fields, it, i, (f, v) => setAt(entry, f.path, v));
        if (rest.length) leftovers.push(...rest);
        arr.push(entry);
      });
      for (let i = arr.length; i < min; i++) arr.push(structuredClone(g.example[i] ?? g.example[0] ?? {}));
      put(g, arr);
    } else {
      left.slice(0, g.entries.length).forEach((it, i) => {
        usedItems.add(it);
        const rest = fillEntry(g.entries[i], it, i, (f, v) => setAt(content, f.path, v));
        if (rest.length) leftovers.push(...rest);
      });
      // Übrige nummerierte Einträge behalten den Beispieltext der Vorlage als Platzhalter.
    }
  }
  if (itemsFromBullets && items.every((it) => usedItems.has(it))) model.bullets.forEach((e) => used.add(e));
  if (itemsFromBody) { model.body.forEach((e) => used.add(e)); model.heading.forEach((e) => used.add(e)); }
  if (itemsFromBullets && !items.every((it) => usedItems.has(it))) {
    // Teilweise untergebracht: die restlichen Punkte weiterreichen.
    model.bullets.forEach((e) => used.add(e));
    const restItems = items.filter((it) => !usedItems.has(it));
    restItems.forEach((it) => usedItems.add(it));
    model.bullets.push({ type: "list", key: "_rest", path: [], value: restItems.flatMap((it) => it.text) });
  }

  // 4. Punkte in Listen; übrige Einträge als Zeilen.
  const restItemLines = () => items.filter((it) => !usedItems.has(it)).flatMap((it) => { usedItems.add(it); return itemLines(it); });
  for (const s of free) {
    if (filled.has(s) || s.type !== "list" || s.role === "meta") continue;
    const max = s.schema.maxItems ?? Infinity;
    const lines = [];
    for (const e of model.bullets) { if (used.has(e)) continue; if (lines.length + e.value.length > max && lines.length) break; used.add(e); lines.push(...e.value); }
    if (!itemsFromBullets) for (const it of items) {
      if (usedItems.has(it)) continue;
      // Eintrag ohne Überschrift: seine Punkte einzeln übernehmen.
      const l = !it.heading && !it.number && it.bullets.length ? [...it.text, ...it.bullets] : itemLines(it);
      if (lines.length + l.length > max) break;
      usedItems.add(it); lines.push(...l);
    }
    if (!lines.length) {
      const e = take(model.body);
      if (e) lines.push(...(fitText(s, e.value) ?? []));
    }
    if (lines.length) put(s, lines.slice(0, max));
  }

  // 5. Fließtext in Textfelder; Zwischenüberschriften in freie Überschriften.
  fillRole("heading", model.heading);
  fillRole("number", model.number);
  const bodySlots = free.filter((s) => s.type === "text" && s.role === "body" && !filled.has(s));
  const restText = () => [
    ...model.title.filter((e) => !used.has(e)).map((e) => { used.add(e); return String(e.value); }),
    ...model.kicker.filter((e) => !used.has(e)).map((e) => { used.add(e); return String(e.value); }),
    ...model.heading.filter((e) => !used.has(e)).map((e) => { used.add(e); return String(e.value); }),
    ...model.body.filter((e) => !used.has(e)).map((e) => { used.add(e); return String(e.value); }),
    ...model.bullets.filter((e) => !used.has(e)).map((e) => { used.add(e); return e.value.map((x) => "• " + x).join("\n"); }),
    ...restItemLines().map((l) => "• " + l),
    ...model.number.filter((e) => !used.has(e)).map((e) => { used.add(e); return String(e.value); }),
    ...model.byline.filter((e) => !used.has(e)).map((e) => { used.add(e); return String(e.value); }),
  ];
  if (bodySlots.length) {
    const paras = model.body.filter((e) => !used.has(e));
    bodySlots.forEach((s, k) => { const e = paras[k]; if (e) { used.add(e); put(s, String(e.value)); } });
    const rest = restText();
    if (rest.length) {
      const empties = bodySlots.filter((s) => !filled.has(s));
      if (empties.length) empties.forEach((s, k) => { const part = k === empties.length - 1 ? rest.slice(k).join("\n") : rest[k]; if (part) put(s, part); });
      else { const last = bodySlots[bodySlots.length - 1]; setAt(content, last.path, [getAt(content, last.path), ...rest].filter(Boolean).join("\n")); }
    }
  }
  // Ohne Textfeld: Rest an eine Liste hängen, soweit Platz.
  const rest = restText();
  const dropped = [...leftovers];
  for (const t of rest) {
    const lst = free.find((s) => s.type === "list" && s.role !== "meta" && (getAt(content, s.path) ?? []).length < (s.schema.maxItems ?? Infinity));
    if (lst) { setAt(content, lst.path, [...(getAt(content, lst.path) ?? []), ...t.split("\n").map((x) => x.replace(/^•\s*/, ""))].slice(0, lst.schema.maxItems ?? Infinity)); filled.add(lst); }
    else dropped.push(t);
  }

  if (Object.keys(content).length) {
    const fixed = sanitize(schema, content);
    if (!checkContent(schema, fixed).errors.length) next.ui = applyContent(next.ui, fixed);
    else next.ui = applyContent(next.ui, prune(schema, fixed));
  }
  // Eigene Elemente (Einfügen-Leiste, Presentons freie Elemente) mitnehmen.
  if (own.length) next.ui = { ...next.ui, components: [...(next.ui.components ?? []), ...structuredClone(own)] };
  if (Array.isArray(slide?.ui?.elements) && slide.ui.elements.length) next.ui = { ...next.ui, elements: [...(Array.isArray(next.ui.elements) ? next.ui.elements : []), ...structuredClone(slide.ui.elements)] };
  const lost = dropped.map(clean).filter(Boolean);
  if (notes && lost.length) next.notes = [clean(next.notes), `${NOTES_HEAD}\n${lost.map((t) => "- " + t.replace(/\n+/g, " / ")).join("\n")}`].filter(Boolean).join("\n\n").slice(0, 8000);
  const carried = model.fields.length - lost.length;
  return { slide: next, carried: Math.max(0, carried), dropped: lost };
}
function enumLike(example, i) {
  const ex = clean(example);
  const n = i + 1;
  if (/^0\d/.test(ex)) return String(n).padStart(2, "0") + ex.replace(/^\d+/, "");
  if (/^\d/.test(ex)) return String(n) + ex.replace(/^\d+/, "");
  if (/^[ivx]+/i.test(ex)) return ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"][i] ?? String(n);
  if (/^[a-h]/i.test(ex)) return String.fromCharCode((ex[0] === ex[0].toUpperCase() ? 65 : 97) + i) + ex.slice(1);
  return String(n);
}
// Zahlen-Felder erwarten Zahlen, Text-Felder Text – passend machen.
function sanitize(schema, v) {
  if (v === undefined) return undefined;
  if (schema?.type === "number") { const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) ? n : undefined; }
  if (schema?.type === "string") return typeof v === "string" || typeof v === "number" ? String(v) : undefined;
  if (schema?.type === "array") {
    if (!Array.isArray(v)) return undefined;
    const out = v.map((x) => sanitize(schema.items ?? {}, x)).filter((x) => x !== undefined);
    return out.slice(0, schema.maxItems ?? out.length);
  }
  if (schema?.type === "object" && isObj(v)) {
    const out = {};
    for (const [k, x] of Object.entries(v)) if (schema.properties?.[k]) { const y = sanitize(schema.properties[k], x); if (y !== undefined) out[k] = y; }
    return out;
  }
  return v;
}
// Notfall: nur Teile behalten, die für sich gültig sind.
function prune(schema, v) {
  if (schema?.type === "object" && isObj(v)) {
    const out = {};
    for (const [k, x] of Object.entries(v)) { const s = schema.properties?.[k]; if (!s) continue; const y = prune(s, x); if (y !== undefined && !checkContent(s, y).errors.length) out[k] = y; }
    return out;
  }
  return checkContent(schema, v).errors.length ? undefined : v;
}
