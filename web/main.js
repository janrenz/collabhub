import { connect, shell } from './core.js'
import * as text from './kinds/text.js'
import * as sheet from './kinds/sheet.js'
import * as slides from './kinds/slides.js'
import * as app from './kinds/app.js'
import * as db from './kinds/db.js'
import * as einheit from './kinds/einheit.js'
import * as board from './kinds/board.js'
import * as skill from './kinds/skill.js'
import * as presenton from './kinds/presenton.js'

const KINDS = { text, sheet, slides, app, db, einheit, board, skill, presenton }

export function start (root, cfg) {
  const mod = KINDS[cfg.kind] || text
  const conn = connect(cfg)
  const ctx = shell(root, cfg, conn, { views: mod.VIEWS, narrowView: mod.NARROW_VIEW, defaultView: mod.defaultView?.(cfg) })
  mod.mount(ctx)
  return ctx
}
