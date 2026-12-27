// Adapter: verbindet das Whiteboard aus vendor/whiteboard mit CollabHub statt mit Puter.
// Der Editor (web/kinds/tafel.js) hängt die Brücke an den Rahmen: Live-Dokument, Präsenz und Bildablage laufen über
// seine Verbindung. Diese Datei leitet von CollaborationSession ab, damit die Oberfläche unverändert bleibt.
import { CollaborationSession } from '../../vendor/whiteboard/src/collaboration/session.js'

import { hub, call } from './netz.js'

const HUB = Symbol('CollabHub')
const EREIGNISSE = new Set(['attention', 'hand', 'reaction', 'view-left'])
const ZUSTAND = { presence: 'tpraes', view: 'tsicht' }

export class HubSession extends CollaborationSession {
  constructor (opts) {
    super({ ...opts, store: { collaborationRows: async () => [], collaborationPut: async () => {}, collaborationDelete: async () => {} } })
    this.gesehen = new Map() // Sitzung:Art -> letzte Nummer
    this.folge = Date.now()
    this.ereignisse = []
    // Das Netz der anderen: Präsenz über die Awareness des Editors
    this.peers = {
      ticket: {}, isRelay: false, links: new Map([['hub', { connected: true, whiteboardAuthorized: true }]]),
      broadcast: async (kind, data) => this.sende(kind, data),
      update () {}, close () {}
    }
  }

  sende (kind, data) {
    if (this.closed) return
    const n = this.folge = Math.max(Date.now(), this.folge + 1)
    if (ZUSTAND[kind]) hub.setze(ZUSTAND[kind], { n, data })
    else if (EREIGNISSE.has(kind)) {
      this.ereignisse = [...this.ereignisse, { n, kind, data }].slice(-6)
      hub.setze('tereignis', this.ereignisse)
    }
  }

  async connect () {
    await hub.bereit
    if (this.closed) return
    this.applyRole(hub.ich.rolle)
    this.shared.apply(Uint8Array.from(hub.stand()), HUB)
    this.track()
    this.abmelden = [
      hub.beiAenderung(u => this.empfange(Uint8Array.from(u))),
      hub.beiPraesenz(() => this.praesenz()),
      hub.beiDatei(() => this.publish().catch(() => {}))
    ]
    hub.setze('tafel', this.session)
    this.connected = true
    await this.publish()
    this.ready()
    this.viewPulse = setInterval(() => this.renewView(), 1000)
    this.presencePulse = setInterval(() => this.pulsePresence(), 1000)
    this.expire = setInterval(() => this.praesenz(true), 2000)
    this.praesenz()
    this.status(this.savedStatus())
    return { member: { role: this.role } }
  }

  // Eigene Änderungen gehen sofort in das Live-Dokument des Editors; Wiederverbinden und Speichern macht dessen Verbindung
  track () {
    this.shared.doc.on('update', (u, origin) => { if (origin !== HUB) hub.aendere(u) })
  }

  empfange (u) {
    if (this.closed) return
    const { items } = this.shared.applyTracked(u, HUB)
    for (const p of this.people.values()) if (p.settling || p.held?.length || p.live?.length) this.settled(p, items)
    if (this.zeichnet) return
    // Kommt viel auf einmal, wird gebündelt gezeichnet
    this.zeichnet = setTimeout(() => {
      this.zeichnet = null
      const t = performance.now()
      this.publish().catch(e => this.failure(e))
      this.kosten = performance.now() - t
    }, Math.min(1000, Math.max(16, 4 * (this.kosten || 0))))
  }

  praesenz (takt = false) {
    if (this.closed) return
    const leute = hub.leute().filter(p => p.sitzung)
    const vorher = this.leuteStand
    this.leuteStand = leute.map(p => `${p.sitzung}:${p.name}:${p.rolle}`).join()
    if (vorher !== this.leuteStand) this.roster = leute.map(p => ({ session: p.sitzung, user: p.id, username: p.name, role: p.rolle }))
    const da = new Set(leute.map(p => p.sitzung))
    let sichten = vorher !== this.leuteStand
    for (const id of [...this.people.keys()]) if (!da.has(id)) this.people.delete(id)
    for (const id of [...this.views.keys()]) if (!da.has(id)) { this.views.delete(id); sichten = true }
    for (const k of [...this.gesehen.keys()]) if (!da.has(k.split(':')[0])) this.gesehen.delete(k)
    for (const p of leute) {
      if (p.sitzung === this.session) continue
      const ticket = { session: p.sitzung, user: p.id, username: p.name, role: p.rolle }
      const neu = (art, m) => {
        const k = `${p.sitzung}:${art}`
        if (!m || !Number.isSafeInteger(m.n) || m.n <= (this.gesehen.get(k) || 0)) return false
        this.gesehen.set(k, m.n); return true
      }
      // Ereignisse von vor dem eigenen Beitritt (z. B. alte Reaktionen) verfallen in receive() über ihre Zeit
      for (const e of Array.isArray(p.ereignisse) ? p.ereignisse : []) if (EREIGNISSE.has(e?.kind) && neu('e', e)) this.receive(e.kind, e.data, ticket, e.n)
      if (neu('view', p.sicht)) this.receive('view', p.sicht.data, ticket, p.sicht.n)
      if (neu('presence', p.praes)) this.receive('presence', p.praes.data, ticket, p.praes.n)
    }
    if (sichten) this.viewChanged(this.views, this.roster)
    if (sichten || takt) this.activity(this.people, this.roster)
  }

  async commit (board, before) {
    await super.commit(board, before)
    for (const asset of this.pendingAssets) this.uploadAsset(asset)
  }

  async uploadAsset (asset) {
    if ((this.laedt ||= new Set()).has(asset)) return
    this.laedt.add(asset)
    try { await hub.dateiSpeichern(asset, this.assets.get(asset)); this.pendingAssets.delete(asset) } catch (e) { this.rejected({ reason: `Datei konnte nicht gespeichert werden: ${e.message}` }); this.pendingAssets.delete(asset) } finally { this.laedt.delete(asset) }
  }

  async request (op, data = {}) {
    if (op === 'asset.get') return { data: await hub.dateiLaden(data.asset) }
    return call(null, null, { op, ...data })
  }

  savedStatus () { return 'Saved · live' }
  async flush () {}
  scheduleFlush () {}
  async heartbeat () {}
  async synchronize () {}
  async subscribe () {}
  async cache () {}
  close () {
    if (this.closed) return
    clearTimeout(this.zeichnet)
    for (const f of this.abmelden || []) f()
    super.close()
  }
}
