// Startet den PDF-Dienst (pdf/server.js) mit dem Chromium von Playwright. Mit PDF_IMAGE läuft stattdessen das
// gebaute Container-Image, so abgeschottet wie im Betrieb (CI, nur Linux wegen --network host).
import { spawn } from 'node:child_process'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ROOT } from '../test/helpers.mjs'

export const PDF_SECRET = 'test-geheimnis-fuer-den-pdf-dienst'
export async function startePdfdienst ({ port, hub }) {
  const env = { PORT: String(port), HOST: '127.0.0.1', HUB_URL: hub, HUB_PUBLIC_URL: hub, PDF_SECRET }
  const image = process.env.PDF_IMAGE
  const proc = image
    ? spawn('docker', ['run', '--rm', '--init', '--network', 'host', '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true', '--tmpfs', '/tmp:size=512m,mode=1777', '--memory', '1500m', '--pids-limit', '400', ...Object.entries(env).flatMap(([k, v]) => ['-e', `${k}=${v}`]), image], { stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn(process.execPath, [path.join(ROOT, 'pdf/server.js')], { env: { ...process.env, ...env, CHROMIUM_PATH: chromium.executablePath() }, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  proc.stdout.on('data', d => { log += d }); proc.stderr.on('data', d => { log += d })
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/healthz`)).ok) break } catch {}
    if (proc.exitCode !== null) throw new Error('PDF-Dienst beendet:\n' + log)
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  return { log: () => log, stop: () => new Promise(resolve => { if (proc.exitCode !== null) return resolve(); proc.on('exit', resolve); proc.kill() }) }
}
