import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import electron from 'electron'

const server = await createServer({ server: { host: '127.0.0.1' } })
await server.listen()
server.printUrls()
const child = spawn(electron, ['.', `--renderer=${server.resolvedUrls.local[0]}`], {
  stdio: 'inherit',
})
child.on('exit', async code => {
  await server.close()
  process.exitCode = code ?? 0
})
