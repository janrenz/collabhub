// Ein Server für alle E2E-Tests, mit leerem Datenordner
import { startServer } from '../test/helpers.mjs'

export default async function () {
  const srv = await startServer()
  process.env.E2E_BASE = srv.base
  return async () => { await srv.stop() }
}
