// Ersatz für die Ablage im Browser: Inhalte liegen in CollabHub, auf dem Gerät bleibt nichts zurück.
const boards = new Map(); const vorlagen = new Map()
const nichts = async () => {}
export const speicher = {
  ids: async () => [...boards.keys()], list: async () => [...boards.values()], get: async id => boards.get(id),
  save: async b => { boards.set(b.id, b); return b }, remove: async id => { boards.delete(id) },
  revisions: async () => [], checkpoint: nichts, nameRevision: nichts, removeRevision: nichts, removeRevisions: nichts,
  templates: async () => [...vorlagen.values()], saveTemplate: async v => { vorlagen.set(v.id, v); return v }, removeTemplate: async id => { vorlagen.delete(id) },
  collaborationRows: async () => [], collaborationPut: nichts, collaborationDelete: nichts, collaborationClear: nichts,
  collaborationBoardRows: async () => [], collaborationClearBoard: nichts
}
