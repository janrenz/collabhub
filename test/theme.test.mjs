import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PRESETS, FONTS, normalizeTheme, applyPreset, contrastWarnings, themeFromOoxml } from '../shared/theme.js'

test('jede Vorlage hat eine bekannte Schrift', () => {
  for (const [k, p] of Object.entries(PRESETS)) assert.ok(FONTS[p.font], `${k}: Schrift ${p.font} fehlt`)
})

test('FWU-Vorlage: Farben genau wie im Master, Warnung für Nude auf Orange', () => {
  const w = contrastWarnings({ preset: 'fwu' })
  assert.ok(w.some(x => x.startsWith('Titelfolie')), 'Original-Farben liegen unter 4,5:1, das Design sagt es')
})

test('FWU-Vorlage: Farben des FWU-Masters, Rethink Sans und Master-Rahmen', () => {
  const t = applyPreset({ footer: 'Statusbericht' }, 'fwu')
  assert.equal(t.preset, 'fwu')
  assert.equal(t.titleBg, '#fe7235')
  assert.equal(t.titleFg, '#fef3e9')
  assert.equal(t.sectionBg, '#fe7235')
  assert.equal(t.accent, '#fe7235')
  assert.equal(t.font, 'rethink')
  assert.equal(t.master, 'fwu')
  assert.equal(t.claim, 'Das Medieninstitut der Länder')
  assert.equal(t.footer, 'Statusbericht')
  assert.equal(FONTS.rethink.pptx, 'Rethink Sans')
})

test('Master: ältere FWU-Sätze bekommen den Rahmen, andere Vorlagen nicht; Wechsel entfernt ihn', () => {
  assert.equal(normalizeTheme({ preset: 'fwu' }).master, 'fwu')
  assert.equal(normalizeTheme({ preset: 'minze' }).master, '')
  assert.equal(normalizeTheme({ preset: 'minze', master: 'quatsch' }).master, '')
  const fwu = applyPreset({}, 'fwu')
  const back = applyPreset(fwu, 'klassisch')
  assert.equal(back.master, '')
  // eigene Farben behalten den Rahmen
  assert.equal(normalizeTheme({ ...fwu, preset: 'eigen', accent: '#000000' }).master, 'fwu')
  // eigene Zeile oben links bleibt beim erneuten Wählen erhalten, Zeilenumbrüche fallen weg
  assert.equal(applyPreset({ ...fwu, claim: 'Eigene\nZeile' }, 'fwu').claim, 'Eigene Zeile')
  assert.equal(normalizeTheme({ preset: 'fwu', logo2: 'javascript:alert(1)' }).logo2, '')
  assert.equal(normalizeTheme({ preset: 'fwu', date: 'x'.repeat(99) }).date.length, 30)
})

test('Master: Kapitelnummer und -titel aus der letzten Kapitelfolie', async () => {
  const { chapters } = await import('../web/kinds/slidemaster.js')
  const c = chapters([{ layout: 'title' }, { layout: 'section', title: 'Status' }, { layout: 'text' }, { layout: 'section', title: 'Plan' }, { layout: 'text' }])
  assert.deepEqual(c, [null, { nr: '01', title: 'Status' }, { nr: '01', title: 'Status' }, { nr: '02', title: 'Plan' }, { nr: '02', title: 'Plan' }])
  // Y.Map-artig (get)
  const m = o => ({ get: k => o[k] })
  assert.deepEqual(chapters([m({ layout: 'section', title: 'A' })]), [{ nr: '01', title: 'A' }])
})

test('pptx mit Rethink Sans im Master ergibt Schrift rethink', () => {
  const xml = '<a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:accent1><a:srgbClr val="FE7235"/></a:accent1><a:majorFont><a:latin typeface="Rethink Sans"/></a:majorFont>'
  assert.equal(themeFromOoxml(xml).theme.font, 'rethink')
})
