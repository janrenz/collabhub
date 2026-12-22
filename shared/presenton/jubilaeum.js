// Vorlage FWU: „75 Jahre FWU“ auf den Titelfolien ist abschaltbar (pmeta.jubilaeum === false).
// Ausgeblendet wird nur beim Anzeigen, in der Folie bleibt das Logo gespeichert: so kommt es beim Einschalten zurück.
export const jubilaeumAn = v => v !== false
const istLogo = e => e?.type === 'image' && e.name === 'jubilaeum' && /(^|\/)75-jahre-[a-z]+\.svg$/.test(e.data || '')

export function jubilaeumWeg (ui) {
  if (!ui?.components?.some(c => c?.elements?.some(istLogo))) return ui
  return { ...ui, components: ui.components.map(c => (c?.elements?.some(istLogo) ? { ...c, elements: c.elements.filter(e => !istLogo(e)) } : c)) }
}
// Rückweg aus dem Editor: ausgeblendete Logos wieder an ihren Platz; ist die Gruppe gelöscht, bleiben sie weg
export function jubilaeumZurueck (ui, vorher) {
  if (!Array.isArray(ui?.components)) return ui
  const components = [...ui.components]
  ;(vorher?.components || []).forEach((alt, i) => {
    if (!alt?.elements?.some(istLogo)) return
    const at = components[i]?.id === alt.id ? i : components.findIndex(c => c?.id === alt.id)
    if (at < 0) return
    const elements = [...(components[at].elements || [])]
    alt.elements.forEach((e, k) => { if (istLogo(e)) elements.splice(Math.min(k, elements.length), 0, e) })
    components[at] = { ...components[at], elements }
  })
  return { ...ui, components }
}
