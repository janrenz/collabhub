// Jede Art lässt sich anlegen und öffnet ohne Fehler
import { test, expect, createDoc } from './fixtures.mjs'

for (const [kind, name] of [['text', 'Text'], ['sheet', 'Tabelle'], ['slides', 'Folien'], ['app', 'App'], ['db', 'Datenbank'], ['einheit', 'Lerneinheit'], ['skill', 'Skill']]) {
  test(`${name} anlegen und öffnen`, async ({ person }) => {
    const p = await person()
    await createDoc(p, kind, `E2E ${name}`)
    await expect(p.locator('.work')).toBeVisible()
    await expect(p.locator('#status')).toHaveAttribute('data-s', 'connected')
    await p.goto('/')
    // Skills nur unter /skills, nicht in der Übersicht
    if (kind === 'skill') await expect(p.locator('#tiles')).not.toContainText(`E2E ${name}`)
    else await expect(p.locator('body')).toContainText(`E2E ${name}`)
  })
}

test('Übersicht: Suche und Hauptnavigation', async ({ person }) => {
  const p = await person()
  await createDoc(p, 'text', 'Suchziel Zebra')
  await p.goto('/?q=Zebra')
  await expect(p.locator('body')).toContainText('Suchziel Zebra')
  for (const path of ['/agenten', '/protokoll', '/personen', '/neu', '/hilfe']) {
    const r = await p.goto(path)
    expect(r.status(), path).toBe(200)
  }
})
