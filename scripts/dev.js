import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

const serverDir = path.join(root, 'server')
const clientDir = path.join(root, 'client')

function run(name, dir, cmd, args, color) {
  const isWindows = process.platform === 'win32'
  const command = isWindows ? 'cmd.exe' : cmd
  const cmdArgs = isWindows ? ['/c', cmd, ...args] : args

  const p = spawn(command, cmdArgs, {
    cwd: dir,
    shell: false,
    stdio: ['inherit', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '1' },
  })

  const prefix = `${color}[${name}]\x1b[0m `

  p.stdout?.on('data', (d) => {
    process.stdout.write(prefix + d.toString().replace(/\n(?=.)/g, `\n${prefix}`))
  })

  p.stderr?.on('data', (d) => {
    process.stderr.write(prefix + d.toString().replace(/\n(?=.)/g, `\n${prefix}`))
  })

  p.on('close', (code) => {
    console.log(`${prefix}exited with code ${code}`)
  })

  return p
}

console.log('\x1b[36mStarting Ella\'s Couture full-stack development servers...\x1b[0m\n')

const server = run('server', serverDir, 'npm', ['run', 'dev'], '\x1b[35m')
const client = run('client', clientDir, 'npm', ['run', 'dev'], '\x1b[32m')

function shutdown() {
  console.log('\n\x1b[33mShutting down servers...\x1b[0m')
  try { server.kill() } catch {}
  try { client.kill() } catch {}
  process.exit()
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

