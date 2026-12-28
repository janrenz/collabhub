import * as Y from 'yjs'
import { connect, shell, api, esc } from './core.js'
import { ergaenzeArt } from '../shared/arten.js'
import * as text from './kinds/text.js'
import * as sheet from './kinds/sheet.js'
import * as slides from './kinds/slides.js'
import * as app from './kinds/app.js'
import * as db from './kinds/db.js'
import * as einheit from './kinds/einheit.js'
import * as board from './kinds/board.js'
import * as tafel from './kinds/tafel.js'
import * as skill from './kinds/skill.js'
import * as transkript from './kinds/transkript.js'
import * as presenton from './kinds/presenton.js'

const KINDS = { text, sheet, slides, app, db, einheit, board, tafel, skill, presenton, transkript }

function starte (root, cfg, mod) {
  const conn = connect(cfg)
  const ctx = shell(root, cfg, conn, { views: mod.VIEWS, narrowView: mod.NARROW_VIEW, defaultView: mod.defaultView?.(cfg) })
  mod.mount(ctx)
  return ctx
}

// Eingebaute Arten stecken im Bündel; die Oberfläche eines eigenen Plugins (cfg.plugin.web) lädt erst hier (docs/PLUGINS.md)
export function start (root, cfg) {
  const p = cfg.plugin
  if (!p?.web) return starte(root, cfg, KINDS[cfg.kind] || text)
  ergaenzeArt(p)
  return import(new URL(p.web, cfg.base || location.origin).href)
    .then(mod => starte(root, cfg, { ...mod, mount: ctx => mod.mount(Object.assign(ctx, { Y, esc, api: (path, opts) => api(cfg, path, opts) })) }))
    .catch(e => { console.error('Plugin', p.id, e); root.innerHTML = `<p class="error" role="alert" style="padding:16px">Das Plugin „${esc(p.name)}“ ließ sich nicht laden. Der Inhalt ist gespeichert.</p>` })
}
