// App-Rechte: was eine App darf. Die Besitzer:in legt sie fest, der Server erzwingt sie.
// tools: none (keine Werkzeuge) | read (nur lesende) | write (auch ändernde, jede Änderung bestätigt die Person)
export const READ_TOOLS = ['whoami', 'list', 'read', 'open', 'history', 'search', 'activity', 'export_table', 'export_slides', 'app_guide', 'skill_list', 'skill_get']
export const WRITE_TOOLS = ['create', 'copy', 'write', 'edit', 'replace_section', 'insert', 'sheet_set', 'sheet_structure', 'sheet_view', 'sheet_select', 'sheet_format', 'slides_edit', 'slides_theme', 'app_data', 'comment', 'restore', 'rename', 'import_table', 'import_slides', 'skill_files', 'import_skill']
// Einbett-Schlüssel (MCP App) gelten für genau ein Dokument: nur Werkzeuge, die allein dieses Dokument lesen oder ändern.
// Nichts Kontoweites (list, search, create, copy, import_*, project_*, skill_list/skill_get).
export const EMBED_TOOLS = ['read', 'history', 'activity', 'export_table', 'export_slides', 'board_preview', 'write', 'edit', 'replace_section', 'insert', 'db_edit', 'transkript_edit', 'transkript_corrections', 'presenton_edit', 'presenton_template', 'board_edit', 'einheit_edit', 'sheet_set', 'sheet_structure', 'sheet_view', 'sheet_select', 'sheet_format', 'slides_edit', 'slides_theme', 'app_data', 'comment', 'restore', 'rename', 'skill_files']
// Verweist ein Aufruf auf ein anderes Dokument (Folien: from_sheet, Datenbank: _assets/_refs)?
export function foreignRef (v, id, depth = 0) {
  if (!v || typeof v !== 'object' || depth > 10) return false
  if (Array.isArray(v)) return v.some(x => foreignRef(x, id, depth + 1))
  for (const [k, x] of Object.entries(v)) {
    if (k === 'from_sheet' && x && String(x.doc ?? '') !== id) return true
    if ((k === '_assets' || k === '_refs') && x != null && [].concat(x).some(r => !String(r ?? '').endsWith(id))) return true
    if (foreignRef(x, id, depth + 1)) return true
  }
  return false
}
export const DEFAULT_POLICY = { tools: 'write', deny: [], llm: true, mine: true, shared: 'rw' }
export const policyOf = meta => ({ ...DEFAULT_POLICY, ...(meta?.policy || {}) })
// null = erlaubt, sonst Grund
export function toolBlocked (policy, name, args) {
  const reads = READ_TOOLS.includes(name) || (name === 'app_data' && !args?.set)
  if (policy.tools === 'none') return 'Diese App darf keine Werkzeuge nutzen.'
  if (policy.tools === 'read' && !reads) return `Diese App darf nur lesen (${name} ändert).`
  if ((policy.deny || []).includes(name)) return `Werkzeug ${name} ist für diese App gesperrt.`
  // Audit #13: „gemeinsamer Speicher nur lesen“ auch auf dem Server, nicht nur in der App-Brücke
  if (name === 'app_data' && args?.set && policy.shared === 'ro') return 'Gemeinsamer Speicher ist für diese App nur lesbar.'
  return null
}
