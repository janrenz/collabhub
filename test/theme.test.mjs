import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PRESETS, FONTS, normalizeTheme, applyPreset, contrastWarnings, themeFromOoxml } from '../shared/theme.js'

test('jede Vorlage hat eine bekannte Schrift', () => {
  for (const [k, p] of Object.entries(PRESETS)) assert.ok(FONTS[p.font], `${k}: Schrift ${p.font} fehlt`)
})

test('FWU-Vorlage ohne Kontrastwarnungen', () => {
  assert.deepEqual(contrastWarnings({ preset: 'fwu' }), [])
})

test('FWU-Vorlage: Farben des FWU-Masters und Rethink Sans', () => {
  const t = applyPreset({ footer: 'Statusbericht' }, 'fwu')
  assert.equal(t.preset, 'fwu')
  assert.equal(t.titleBg, '#fe7235')
  assert.equal(t.sectionBg, '#96375c')
  assert.equal(t.font, 'rethink')
  assert.equal(t.footer, 'Statusbericht')
  assert.equal(FONTS.rethink.pptx, 'Rethink Sans')
  assert.equal(normalizeTheme({ preset: 'fwu' }).accent, '#e5601f')
})

test('pptx mit Rethink Sans im Master ergibt Schrift rethink', () => {
  const xml = '<a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:accent1><a:srgbClr val="FE7235"/></a:accent1><a:majorFont><a:latin typeface="Rethink Sans"/></a:majorFont>'
  assert.equal(themeFromOoxml(xml).theme.font, 'rethink')
})
