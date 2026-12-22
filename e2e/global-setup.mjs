// Ein Server für alle E2E-Tests, mit leerem Datenordner
import { startServer } from '../test/helpers.mjs'

export default async function () {
  const srv = await startServer({ NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --import=${new URL('../test/mundo-stub.mjs', import.meta.url)}` }) // nie echte Anfragen an MUNDO
  process.env.E2E_BASE = srv.base
  return async () => { await srv.stop() }
}
