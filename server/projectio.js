// Projekte exportieren (ZIP mit allen Assets) und als Vorlage kopieren (Blaupause).
import { zipSync, strToU8 } from 'fflate'
import { person } from './store.js'
import * as docs from './docs.js'
import * as projects from './projects.js'
import { plugin, FEHLT } from './plugins.js'

export const MAX_ZIP_BYTES = 200 * 1024 * 1024

// Dateiname ohne Sonderzeichen (Ordner und Namen im ZIP)
export const safeName = (s, fallback = 'Ohne Titel') => String(s || '').replace(/[^\p{L}\p{N} ._-]+/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80) || fallback

const collect = async stream => { const chunks = []; for await (const c of stream) chunks.push(Buffer.from(c)); return Buffer.concat(chunks) }

// Inhalt eines Dokuments als Datei im Standardformat seiner Art (zip im Plugin): { ext, data (Uint8Array) }
export async function docFile (meta) {
  const p = plugin(docs.kindOf(meta))
  if (!p.exporte?.[p.zip]) throw new Error('Für diese Art gibt es keinen Export')
  const { daten } = await p.exporte[p.zip]({ meta, room: docs.getRoom(meta.id), name: safeName(meta.title), query: {} })
  return { ext: p.zip, data: typeof daten === 'string' ? strToU8(daten) : new Uint8Array(typeof daten?.pipe === 'function' ? await collect(daten) : daten) }
}

// Ganzes Projekt als ZIP: Ordner mit dem Projektnamen, darin je Asset eine Datei (Nummer = Reihenfolge)
// und LIESMICH.md mit Beschreibung, Mitgliedern und Liste der Assets. Nur Assets, die actor sehen darf.
export async function projectZip (actor, pr, { base, datei = async () => null, melde = () => {} } = {}) {
  const dir = safeName(pr.title, 'Projekt')
  const items = projects.items(actor, pr)
  const tree = {}
  const used = new Set()
  const lines = []
  let total = 0; let fertig = 0
  // Reihenfolge wie auf der Projektseite: erst die Ordner, dann was direkt im Projekt liegt
  const names = new Set(['liesmich.md'])
  const groups = [...projects.folders(pr), null].map(f => {
    const list = items.filter(m => projects.folderOf(pr, m) === f)
    let sub = f ? safeName(f.title, 'Ordner') : ''
    while (sub && names.has(sub.toLowerCase())) sub += ' (2)'
    names.add(sub.toLowerCase())
    return { f, sub: sub && sub + '/', list }
  }).filter(g => g.list.length)
  for (const { f: ordner, sub, list } of groups) {
   if (groups.length > 1 || ordner) lines.push(lines.length ? '' : null, `### ${ordner ? ordner.title : 'Direkt im Projekt'}`, '')
   const pad = String(list.length).length
   for (const [i, m] of list.entries()) {
    let f
    // datei: anderes Format je Asset (z. B. PDF); null = Standardformat der Art
    try { f = await datei(m) || await docFile(m) } catch (e) { lines.push(`- ${m.title}: nicht exportiert (${e.message})`); continue } finally { melde(++fertig, items.length) }
    let name = `${sub}${String(i + 1).padStart(Math.max(2, pad), '0')} ${safeName(m.title)}.${f.ext}`
    while (used.has(name.toLowerCase())) name = name.replace(/(\.\w+)$/, ' (2)$1')
    used.add(name.toLowerCase())
    total += f.data.length
    if (total > MAX_ZIP_BYTES) throw Object.assign(new Error('Das Projekt ist zu groß für einen ZIP-Export.'), { status: 413 })
    tree[`${dir}/${name}`] = f.data
    lines.push(`- [${m.title}](${encodeURI(name)}) – ${plugin(docs.kindOf(m)).name}, ${person(m.owner)?.name || ''}${base ? `, online: ${base}/d/${m.id}` : ''}`)
   }
  }
  const owner = person(pr.owner)?.name || ''
  const members = (pr.members || []).map(id => person(id)?.name).filter(Boolean)
  const readme = [
    `# ${pr.title}`, '',
    pr.description ? pr.description + '\n' : '',
    `Projekt aus CollabHub${base ? ` (${base}/p/${pr.id})` : ''}, exportiert am ${new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}.`,
    `Besitzt: ${owner}${members.length ? ` · Mitglieder: ${members.join(', ')}` : ''}`, '',
    `## Assets (${items.length})`, '',
    ...lines.filter(l => l !== null), ''
  ].join('\n')
  tree[`${dir}/LIESMICH.md`] = strToU8(readme)
  return { name: dir, data: Buffer.from(zipSync(tree, { level: 6 })), count: items.length }
}

// Als Vorlage kopieren: neues Projekt (Besitz: actor), Kopien aller sichtbaren Assets in gleicher Reihenfolge und denselben Ordnern.
// Mitglieder, Kanal, Freigaben, Kommentare und App-Daten werden nicht übernommen (wie copyDoc).
export function copyProject (actor, pr, title) {
  const copy = projects.create(actor, { title: title || `${pr.title} (Kopie)`, description: pr.description })
  copy.copiedFrom = pr.id
  let n = 0
  const neu = new Map(projects.folders(pr).map(f => [f, projects.addFolder(copy, f.title)]))
  for (const m of projects.items(actor, pr)) {
    if (docs.kindOf(m) === FEHLT) continue // ohne Plugin nicht lesbar, also auch nicht kopierbar
    const meta = docs.copyDoc(actor, m.id, m.title)
    projects.move(meta, copy, neu.get(projects.folderOf(pr, m)) || null)
    n++
  }
  return { project: copy, count: n }
}
