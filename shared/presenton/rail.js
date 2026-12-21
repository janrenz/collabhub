// Folienleiste: reine Hilfen für Umsortieren, Mehrfachauswahl, Duplizieren, Löschen und Rückgängig.
// Folien sind Objekte mit eindeutiger id; alles arbeitet auf Kopien.

/** Folien mit ids an Position `to` verschieben (to = Index in der ursprünglichen Liste, vor dem eingefügt wird). */
export function moveSlides(slides, ids, to) {
  const set = new Set(ids);
  const moving = slides.filter((s) => set.has(s.id));
  if (!moving.length) return slides.slice();
  const before = slides.slice(0, Math.max(0, Math.min(to, slides.length))).filter((s) => !set.has(s.id)).length;
  const rest = slides.filter((s) => !set.has(s.id));
  return [...rest.slice(0, before), ...moving, ...rest.slice(before)];
}

/** Ausgewählte Folien je eine Position nach oben (dir -1) oder unten (dir 1) schieben, als Block. */
export function nudgeSlides(slides, ids, dir) {
  const set = new Set(ids);
  const idx = slides.map((s, i) => (set.has(s.id) ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return slides.slice();
  if (dir < 0) return idx[0] === 0 ? slides.slice() : moveSlides(slides, ids, idx[0] - 1);
  const last = idx[idx.length - 1];
  return last === slides.length - 1 ? slides.slice() : moveSlides(slides, ids, last + 2);
}

/** Kopien der ausgewählten Folien direkt hinter die letzte ausgewählte setzen. Gibt Folien und neue ids zurück. */
export function duplicateSlides(slides, ids, newId) {
  const set = new Set(ids);
  const picked = slides.filter((s) => set.has(s.id));
  if (!picked.length) return { slides: slides.slice(), ids: [] };
  const copies = picked.map((s) => ({ ...structuredClone(s), id: newId() }));
  let last = -1;
  slides.forEach((s, i) => { if (set.has(s.id)) last = i; });
  return { slides: [...slides.slice(0, last + 1), ...copies, ...slides.slice(last + 1)], ids: copies.map((c) => c.id) };
}

/** Ausgewählte Folien entfernen; gibt Folien und den Index der Folie zurück, die danach aktiv sein soll. */
export function deleteSlides(slides, ids) {
  const set = new Set(ids);
  const first = slides.findIndex((s) => set.has(s.id));
  const out = slides.filter((s) => !set.has(s.id));
  return { slides: out, at: Math.max(0, Math.min(first < 0 ? 0 : first, out.length - 1)) };
}

/** Auswahl nach Klick: plain → nur diese, toggle (⌘/Strg) → umschalten, range (⇧) → Bereich ab Anker. */
export function selectAfterClick(slides, selected, anchor, id, mode) {
  if (mode === "toggle") {
    const next = new Set(selected);
    if (next.has(id) && next.size > 1) next.delete(id); else next.add(id);
    return { selected: slides.filter((s) => next.has(s.id)).map((s) => s.id), anchor: id };
  }
  if (mode === "range") {
    const a = slides.findIndex((s) => s.id === anchor), b = slides.findIndex((s) => s.id === id);
    if (a < 0 || b < 0) return { selected: [id], anchor: id };
    const [lo, hi] = a < b ? [a, b] : [b, a];
    return { selected: slides.slice(lo, hi + 1).map((s) => s.id), anchor };
  }
  return { selected: [id], anchor: id };
}

/**
 * Verlauf für Rückgängig/Wiederholen. record(vorher, art) vor jeder Änderung; gleichartige Änderungen
 * kurz hintereinander (Tippen, Ziehen auf der Folie) werden zu einem Schritt zusammengefasst.
 */
export function createHistory({ limit = 100, merge = 1200, now = () => Date.now() } = {}) {
  let past = [], future = [], lastKind = "", lastAt = 0;
  return {
    record(prev, kind = "edit") {
      const t = now();
      const coalesce = kind === "edit" && lastKind === "edit" && t - lastAt < merge && past.length;
      if (!coalesce && past[past.length - 1] !== prev) { past.push(prev); if (past.length > limit) past.shift(); }
      future = [];
      lastKind = kind; lastAt = t;
    },
    undo(current) {
      if (!past.length) return null;
      future.push(current); lastKind = "";
      return past.pop();
    },
    redo(current) {
      if (!future.length) return null;
      past.push(current); lastKind = "";
      return future.pop();
    },
    clear() { past = []; future = []; lastKind = ""; },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
  };
}
