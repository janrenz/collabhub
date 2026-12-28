// Transkript: Stimmen und Abschnitte eines Gesprächs, live geteilt (Server, Editor, Leseansicht).
// Y.Doc: tksprecher (Y.Map Stimme -> Y.Map { name, vorschlag, o }), tkabschnitte (Y.Map Abschnitt -> Y.Map { s, t, e, text: Y.Text, kt, ks, weg }).
// t/e: Sekunden ab Beginn. kt/ks: Text bzw. Stimme von Hand korrigiert, die Quelle überschreibt sie nicht mehr.
// weg: gelöscht; die Kennung bleibt, damit die Quelle den Abschnitt nicht wieder anlegt.
import * as Y from 'yjs'

export const MAX_ABSCHNITTE = 10000
export const MAX_STIMMEN = 100
export const MAX_TEXT = 5000
export const OHNE = 'Ohne Stimme'

const zeile = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
export const cleanName = v => zeile(v, 80)
export const cleanText = v => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, MAX_TEXT)
const cleanId = v => zeile(v, 60)
const zeit = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(Math.round(n * 100) / 100, 360000) : 0 }
export const neueId = () => 'm' + Math.random().toString(36).slice(2, 11)

export const stimmenVon = doc => doc.getMap('tksprecher')
export const abschnitteVon = doc => doc.getMap('tkabschnitte')

/** Alles als einfache Objekte: { sprecher: { id: {…} }, abschnitte: { id: {…} } } */
export const stand = doc => ({ sprecher: stimmenVon(doc).toJSON(), abschnitte: abschnitteVon(doc).toJSON() })
export const leer = () => ({ sprecher: {}, abschnitte: {} })

export const stimmen = s => Object.entries(s.sprecher).map(([id, x]) => ({ id, ...x })).sort((a, b) => (a.o ?? 0) - (b.o ?? 0) || (a.id < b.id ? -1 : 1))
export const abschnitte = s => Object.entries(s.abschnitte).filter(([, a]) => !a.weg).map(([id, a]) => ({ id, ...a })).sort((a, b) => (a.t || 0) - (b.t || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
export const stimmenName = (s, id) => { const x = id && s.sprecher[id]; return x ? x.name || `Stimme ${(x.o ?? 0) + 1}` : OHNE }

export function uhr (sek) {
  const n = Math.max(0, Math.floor(Number(sek) || 0)); const z = x => String(x).padStart(2, '0')
  const h = Math.floor(n / 3600); const rest = `${z(Math.floor(n / 60) % 60)}:${z(n % 60)}`
  return h ? `${h}:${rest}` : rest
}

/** Aufeinanderfolgende Abschnitte derselben Person zusammen, zum Lesen */
export function gruppen (s) {
  const out = []
  for (const a of abschnitte(s)) {
    if (!a.text) continue
    const name = stimmenName(s, a.s); const letzte = out.at(-1)
    if (letzte?.name === name) letzte.texte.push(a.text); else out.push({ name, t: a.t || 0, texte: [a.text] })
  }
  return out
}

// ---------- Ändern ----------
const stimmeSicher = (s, roh) => {
  const id = cleanId(roh); if (!id) return null
  if (!Object.hasOwn(s.sprecher, id)) {
    const da = Object.values(s.sprecher)
    if (da.length >= MAX_STIMMEN) throw new Error(`Höchstens ${MAX_STIMMEN} Stimmen.`)
    s.sprecher[id] = { name: '', o: Math.max(-1, ...da.map(x => x.o ?? 0)) + 1 }
  }
  return id
}
const abschnittVon = (s, id) => { const a = Object.hasOwn(s.abschnitte, id) && s.abschnitte[id]; if (!a || a.weg) throw new Error(`Abschnitt ${id} nicht gefunden.`); return a }

/** ops auf einen Stand anwenden, ohne ihn zu verändern. Wirft beim ersten Fehler (alles oder nichts). */
export function wende (vorher, ops) {
  const s = structuredClone(vorher)
  const geaendert = []; const behalten = []
  let anzahl = Object.values(s.abschnitte).filter(a => !a.weg).length
  for (const o of ops) {
    if (o.op === 'add') {
      const id = cleanId(o.segment) || neueId(); const text = cleanText(o.text)
      const alt = Object.hasOwn(s.abschnitte, id) ? s.abschnitte[id] : null
      if (alt?.weg) { behalten.push(id); continue }
      if (!alt) {
        if (!text) continue
        if (++anzahl > MAX_ABSCHNITTE) throw new Error(`Höchstens ${MAX_ABSCHNITTE} Abschnitte.`)
        const t = zeit(o.start)
        s.abschnitte[id] = { s: stimmeSicher(s, o.speaker), t, e: Math.max(t, zeit(o.end)), text }
      } else {
        // Dieselbe Kennung noch einmal: Die Quelle hat nachgebessert. Was Menschen korrigiert haben, bleibt.
        if (o.start !== undefined) alt.t = zeit(o.start)
        if (o.end !== undefined) alt.e = Math.max(alt.t || 0, zeit(o.end))
        const neueStimme = o.speaker === undefined ? alt.s : stimmeSicher(s, o.speaker)
        if ((alt.kt && text && text !== alt.text) || (alt.ks && neueStimme !== alt.s)) behalten.push(id)
        if (!alt.kt && text) alt.text = text
        if (!alt.ks) alt.s = neueStimme
      }
      geaendert.push(id)
    } else if (o.op === 'speaker') {
      const id = stimmeSicher(s, o.speaker); if (!id) throw new Error('speaker fehlt.')
      const x = s.sprecher[id]
      if (o.name !== undefined) { x.name = cleanName(o.name); delete x.vorschlag }
      // Ein Vorschlag wartet auf eine Bestätigung; steht der Name schon fest, ist er überflüssig
      if (o.suggestion !== undefined && !x.name) { const v = cleanName(o.suggestion); if (v) x.vorschlag = v; else delete x.vorschlag }
    } else if (o.op === 'update') {
      const a = abschnittVon(s, o.segment)
      if (o.text !== undefined) { const text = cleanText(o.text); if (!text) throw new Error('text ist leer. Zum Löschen remove verwenden.'); a.text = text; a.kt = true }
      if (o.speaker !== undefined) { a.s = stimmeSicher(s, o.speaker); a.ks = true }
      geaendert.push(o.segment)
    } else if (o.op === 'remove') {
      abschnittVon(s, o.segment); s.abschnitte[o.segment] = { weg: true }; anzahl--
    } else throw new Error(`Unbekannte Aktion „${o.op}“.`)
  }
  return { neu: s, geaendert, behalten: [...new Set(behalten)] }
}

/** Text ändern, ohne die Teile anzufassen, an denen gerade andere schreiben */
export function setzeText (ytext, neu) {
  const alt = ytext.toString(); if (alt === neu) return
  let a = 0; while (a < alt.length && a < neu.length && alt[a] === neu[a]) a++
  let b = 0; while (b < alt.length - a && b < neu.length - a && alt[alt.length - 1 - b] === neu[neu.length - 1 - b]) b++
  if (alt.length - a - b) ytext.delete(a, alt.length - a - b)
  if (neu.length - a - b) ytext.insert(a, neu.slice(a, neu.length - b))
}

export function neuerAbschnitt ({ text = '', ...rest }) {
  const m = new Y.Map()
  for (const [k, v] of Object.entries(rest)) if (v !== undefined && v !== null) m.set(k, v)
  if (!rest.weg) m.set('text', new Y.Text(text))
  return m
}
export function loesche (map, id) { map.set(id, neuerAbschnitt({ weg: true })) }

/** Einen Stand ins Dokument schreiben: nur, was sich unterscheidet */
export function schreibe (doc, neu, origin) {
  const sp = stimmenVon(doc); const ab = abschnitteVon(doc)
  const felder = (m, x, ohne = []) => {
    for (const k of [...m.keys()]) if (!ohne.includes(k) && (x[k] === undefined || x[k] === null)) m.delete(k)
    for (const [k, v] of Object.entries(x)) if (!ohne.includes(k) && v !== undefined && v !== null && m.get(k) !== v) m.set(k, v)
  }
  doc.transact(() => {
    for (const id of [...sp.keys()]) if (!Object.hasOwn(neu.sprecher, id)) sp.delete(id)
    for (const [id, x] of Object.entries(neu.sprecher)) { if (!sp.has(id)) sp.set(id, new Y.Map()); felder(sp.get(id), x) }
    for (const id of [...ab.keys()]) if (!Object.hasOwn(neu.abschnitte, id)) ab.delete(id)
    for (const [id, x] of Object.entries(neu.abschnitte)) {
      const m = ab.get(id)
      if (!m || !!m.get('weg') !== !!x.weg) ab.set(id, neuerAbschnitt(x))
      else if (!x.weg) { felder(m, x, ['text']); setzeText(m.get('text'), x.text || '') }
    }
  }, origin)
}

/** Gespeicherten oder fremden Stand prüfen (Versionen, Import) */
export function lesbar (text) {
  let d; try { d = JSON.parse(text || '{}') } catch { d = {} }
  const s = leer()
  for (const [id, x] of Object.entries(d?.sprecher || {}).slice(0, MAX_STIMMEN)) if (cleanId(id) === id) s.sprecher[id] = { name: cleanName(x?.name), o: Number(x?.o) || 0, ...(x?.vorschlag ? { vorschlag: cleanName(x.vorschlag) } : {}) }
  for (const [id, a] of Object.entries(d?.abschnitte || {})) {
    if (cleanId(id) !== id || !a) continue
    const t = zeit(a.t)
    s.abschnitte[id] = a.weg ? { weg: true } : { s: Object.hasOwn(s.sprecher, a.s) ? a.s : null, t, e: Math.max(t, zeit(a.e)), text: cleanText(a.text), ...(a.kt ? { kt: true } : {}), ...(a.ks ? { ks: true } : {}) }
  }
  return s
}

/** Was Menschen gegenüber der Quelle geändert haben: Das holt sich ein mitschreibendes Programm zurück */
export function korrekturen (s) {
  const alle = Object.entries(s.abschnitte)
  return [
    ...alle.filter(([, a]) => a.weg).map(([id]) => ({ segment: id, removed: true })),
    ...abschnitte(s).filter(a => a.kt || a.ks).map(a => ({ segment: a.id, start: a.t || 0, ...(a.kt ? { text: a.text } : {}), ...(a.ks ? { speaker: a.s || null } : {}) }))
  ]
}

// ---------- Untertitel-Dateien ----------
const stempel = (sek, trenner = '.') => { const ms = Math.round((Number(sek) || 0) * 1000); const z = (x, n = 2) => String(x).padStart(n, '0'); return `${z(Math.floor(ms / 3600000))}:${z(Math.floor(ms / 60000) % 60)}:${z(Math.floor(ms / 1000) % 60)}${trenner}${z(ms % 1000, 3)}` }
const maskiert = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export function alsVtt (s) {
  const liste = abschnitte(s).filter(a => a.text)
  return 'WEBVTT\n' + liste.map((a, i) => {
    const t = a.t || 0; const ende = a.e > t ? a.e : Math.max(t + 1, Math.min(t + 5, liste[i + 1]?.t ?? t + 5))
    return `\n${stempel(t)} --> ${stempel(ende)}\n<v ${maskiert(stimmenName(s, a.s))}>${maskiert(a.text.replace(/\n+/g, ' '))}</v>\n`
  }).join('')
}
export const alsMd = (s, titel = '') => `${titel ? `# ${titel}\n\n` : ''}${gruppen(s).map(g => `**${g.name.replace(/([\\*_`[\]<])/g, '\\$1')}** (${uhr(g.t)})  \n${g.texte.join(' ').replace(/([\\*_`[\]<])/g, '\\$1')}`).join('\n\n')}\n`

const ZEIT = /^\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s+-->\s+((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/
const sekunden = t => t.replace(',', '.').split(':').reduce((n, x) => n * 60 + Number(x), 0)
// Zeichen für Zeichen statt per Suchmuster: Auch aus „<scr<b>ipt>“ bleibt keine spitze Klammer übrig
const ohneMarken = t => t.split('<').map((x, i) => i ? x.slice(x.indexOf('>') + 1) : x).join('')
const nackt = t => ohneMarken(t).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const VORSATZ = /^([\p{Lu}][\p{L}\p{N} .,'()-]{0,60}?):\s+(.+)$/u

/** WebVTT (auch aus Teams und Zoom) und SRT einlesen */
export function ausUntertiteln (text) {
  const teile = []
  for (const block of String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const zeilen = block.split('\n'); const i = zeilen.findIndex(z => ZEIT.test(z)); if (i < 0) continue
    const [, von, bis] = ZEIT.exec(zeilen[i]); const inhalt = zeilen.slice(i + 1).join(' ')
    const zeiten = { t: sekunden(von), e: sekunden(bis) }
    const stimmig = [...inhalt.matchAll(/<v(?:\.[^\s>]*)?\s+([^>]+)>([\s\S]*?)(?=<\/v>|<v[\s.]|$)/g)]
    if (stimmig.length) for (const [, name, t] of stimmig) teile.push({ ...zeiten, name: cleanName(nackt(name)), text: nackt(t) })
    else teile.push({ ...zeiten, name: '', text: nackt(inhalt) })
  }
  // Zoom schreibt „Name: Text“. Nur glauben, wenn die meisten Einträge so aussehen.
  const mitVorsatz = teile.filter(x => !x.name && VORSATZ.test(x.text)).length
  if (mitVorsatz > 1 && mitVorsatz * 2 >= teile.length) for (const x of teile) { const m = !x.name && VORSATZ.exec(x.text); if (m) { x.name = cleanName(m[1]); x.text = m[2] } }
  const s = leer(); const ids = new Map(); let letzter = null
  for (const x of teile.filter(x => x.text)) {
    if (x.name && !ids.has(x.name)) {
      if (ids.size >= MAX_STIMMEN) throw new Error(`Die Datei hat mehr als ${MAX_STIMMEN} Stimmen.`)
      const id = `s${ids.size + 1}`; s.sprecher[id] = { name: x.name, o: ids.size }; ids.set(x.name, id)
    }
    const wer = ids.get(x.name) || null
    // Untertitel zerhacken Sätze: Stücke derselben Person ohne Pause gehören zusammen
    if (letzter && letzter.s === wer && x.t - letzter.e < 2 && letzter.text.length + x.text.length < 400) { letzter.text += ' ' + x.text; letzter.e = Math.max(letzter.e, x.e); continue }
    const n = Object.keys(s.abschnitte).length + 1
    if (n > MAX_ABSCHNITTE) throw new Error(`Die Datei hat mehr als ${MAX_ABSCHNITTE} Abschnitte.`)
    letzter = s.abschnitte[`i${String(n).padStart(5, '0')}`] = { s: wer, t: x.t, e: x.e, text: cleanText(x.text) }
  }
  return s
}
