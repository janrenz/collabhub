// Ein Server für alle E2E-Tests, mit leerem Datenordner, dazu der PDF-Dienst
import { startServer, freePort } from '../test/helpers.mjs'
import { startePdfdienst, PDF_SECRET } from './pdfdienst.mjs'

export default async function () {
  const port = await freePort()
  const srv = await startServer({ PDF_URL: `http://127.0.0.1:${port}`, PDF_SECRET })
  const pdf = await startePdfdienst({ port, hub: srv.base })
  process.env.E2E_BASE = srv.base
  return async () => { await pdf.stop(); await srv.stop() }
}
