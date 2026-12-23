// Schnellsuche der Oberfläche: Projekte, Assets, Agenten und Skills. Nur, was die Person sehen darf.
import * as docs from './docs.js'
import * as projects from './projects.js'
import * as merken from './merken.js'
import { listGrants } from './auth.js'
import { plugin, an } from './plugins.js'
import { ago, esc } from './pages.js'
import { worte, falte, rang, markiert } from '../shared/suche.js'
import { icon, kindTile } from '../shared/icons.js'

export const JE_GRUPPE = 30 // so viele schickt der Server, die Leiste zeigt unter „Alle“ fünf
export const offen = (me, t = 'd') => new Map(merken.recent(me.id).filter(e => e.t === t).map(e => [e.id, e.at]))

const zugriff = s => s.team ? 'für alle im Team' : s.members.length ? `${s.members.length + 1} Mitglieder` : 'nur du'
const projektInfo = (me, pr) => { const s = projects.summary(me, pr); return `Projekt · ${s.count} ${s.count === 1 ? 'Asset' : 'Assets'} · ${zugriff(s)}` }
// Projekte nach Name, dann nach Beschreibung
export function projekte (me, q) {
  const w = worte(q); const at = offen(me, 'p')
  return projects.list(me).filter(pr => !pr.trashed).map(pr => ({ pr, rang: rang(w, falte(pr.title), falte(pr.description)) })).filter(h => h.rang >= 0)
    .sort((a, b) => a.rang - b.rang || (at.get(b.pr.id) || 0) - (at.get(a.pr.id) || 0) || b.pr.updated - a.pr.updated)
    .map(({ pr }) => ({ id: pr.id, title: pr.title, info: projektInfo(me, pr) }))
}
const zeile = (href, tile, titel, info, w, snip = '') => ({ href, html: `${tile}<span class="qs-text"><b>${markiert(titel, w)}</b>${snip ? `<span class="qs-snip">${markiert(snip, w)}</span>` : ''}<small>${esc(info)}</small></span>` })
const PROJEKT = `<span class="ktile">${icon('folder')}</span>`; const AGENT = `<span class="ktile agent">${icon('sparkle')}</span>`
const assetZeile = (m, w, projektVon, snip, at = m.updated) => { const k = docs.kindOf(m); return zeile(`/d/${m.id}`, kindTile(k), m.title, [plugin(k).name, projektVon(m)?.title, ago(at)].filter(Boolean).join(' · '), w, snip) }
const gruppe = (id, liste, bau) => ({ id, zahl: liste.length, zeilen: liste.slice(0, JE_GRUPPE).map(bau) })

export function schnell (me, q, { inhalt, sichtbar, projektVon }) {
  const w = worte(q)
  const hits = docs.finde(me, q, { inhalt, offen: offen(me), filter: m => sichtbar(m) || docs.kindOf(m) === 'skill' })
  const istSkill = h => docs.kindOf(h.m) === 'skill'
  const namen = [...new Set(listGrants(me.id).map(g => g.agent).filter(Boolean))].filter(n => rang(w, falte(n)) >= 0).sort((a, b) => a.localeCompare(b, 'de'))
  return {
    text: an('text'),
    gruppen: [
      gruppe('projekte', projekte(me, q), p => zeile(`/p/${p.id}`, PROJEKT, p.title, p.info, w)),
      gruppe('assets', hits.filter(h => !istSkill(h)), h => assetZeile(h.m, w, projektVon, h.ausschnitt)),
      gruppe('agenten', namen, n => zeile('/agenten', AGENT, n, 'Dein Agent', w)),
      gruppe('skills', hits.filter(istSkill), h => assetZeile(h.m, w, projektVon, h.ausschnitt))
    ]
  }
}
// Zuletzt geöffnet: vom Server, damit es auf jedem Gerät stimmt und nichts zu sehen ist, was die Person nicht mehr darf
export function zuletzt (me, { sichtbar, projektVon }) {
  const zeilen = []
  for (const e of merken.recent(me.id)) {
    if (zeilen.length >= 8) break
    if (e.t === 'd') { const m = docs.getMeta(e.id); if (m && docs.canAccess(me, m) && (sichtbar(m) || docs.kindOf(m) === 'skill')) zeilen.push({ at: e.at, art: docs.kindOf(m) === 'skill' ? 'skills' : 'assets', ...assetZeile(m, [], projektVon, '', e.at) }) } else {
      const pr = projects.get(e.id); if (pr && !pr.trashed && projects.canSee(me, pr)) zeilen.push({ at: e.at, art: 'projekte', ...zeile(`/p/${pr.id}`, PROJEKT, pr.title, projektInfo(me, pr), []) })
    }
  }
  return { zuletzt: zeilen }
}
