// Ein Server für alle E2E-Tests, mit leerem Datenordner, dazu der PDF-Dienst
import { spawn } from 'node:child_process'
import { startServer, freePort } from '../test/helpers.mjs'
import { startePdfdienst, PDF_SECRET } from './pdfdienst.mjs'

// macOS: Bildschirm wecken und bis zum Ende des Testlaufs wach halten. Sonst stürzt WindowServer ab
// (microsoft/playwright#43066) und WebKit-Klicks landen daneben (microsoft/playwright#44960).
function bildschirmWach () {
  if (process.platform !== 'darwin') return
  for (const args of [['-u', '-t', '5'], ['-d', '-i', '-w', String(process.pid)]]) {
    spawn('/usr/bin/caffeinate', args, { stdio: 'ignore' }).on('error', () => {}).unref()
  }
}

export default async function () {
  bildschirmWach()
  const port = await freePort()
  const srv = await startServer({ PDF_URL: `http://127.0.0.1:${port}`, PDF_SECRET, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --import=${new URL('../test/mundo-stub.mjs', import.meta.url)}` }) // nie echte Anfragen an MUNDO
  const pdf = await startePdfdienst({ port, hub: srv.base })
  process.env.E2E_BASE = srv.base
  return async () => { await pdf.stop(); await srv.stop() }
}
