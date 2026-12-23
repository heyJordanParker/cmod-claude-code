import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join, posix, relative } from 'node:path'
import type { TextFile } from '@cmodjs/core/plugins.js'
import { bundleOptions } from '@cmodjs/core/records.js'
import { messageOf } from '@cmodjs/core/utils/text.js'
import { tilde } from './files.js'
import { readPlugin } from './plugin.js'

// The files of hooks/ a release holds in place of the checkout's: the hooks
// module with its packages in one file, and the hooks.json that names it.
export async function bundledFiles(root: string): Promise<TextFile[]> {
  const bundled = await bundledHooks(root)
  if (bundled === undefined) return []
  const { hooks, module, code, vendored } = bundled
  const bundle = posix.join(posix.dirname(module), `${posix.basename(module, posix.extname(module))}.js`)
  return [
    { path: posix.join('hooks', bundle), text: escapeControlCharacters(code) },
    ...vendored.map(({ name, text }) => ({ path: posix.join('hooks', posix.dirname(bundle), name), text: escapeControlCharacters(text) })),
    { path: 'hooks/hooks.json', text: `${JSON.stringify({ ...hooks, modules: [`./${bundle}`] }, null, 2)}\n` },
  ]
}

const vendoredLibrary = /\/node_modules\/@cmodjs\/core\/(vendor(?:-markdown)?\.js)$/

async function bundledHooks(root: string, tree = root): Promise<{ hooks: Record<string, unknown>; module: string; code: string; vendored: readonly { readonly name: string; readonly text: string }[] } | undefined> {
  const hooksPath = join(tree, 'hooks', 'hooks.json')
  if (!existsSync(hooksPath)) return undefined
  const hooks = JSON.parse(await readFile(hooksPath, 'utf8')) as Record<string, unknown>
  const [module] = Array.isArray(hooks['modules']) ? hooks['modules'] : []
  if (typeof module !== 'string') return undefined
  const failed = (reason: string) => {
    const install = existsSync(join(root, 'node_modules')) ? '' : ` ${tilde(root)} has no node_modules, so run bun install there, then run the command again.`
    return new Error(`Bundling hooks/${module} failed: ${reason}${install}`)
  }
  const { steps } = await readPlugin(root)
  const vendored = new Map<string, string>()
  const keepVendored: Bun.BunPlugin = {
    name: 'the vendored libraries of @cmodjs/core',
    setup: (build) =>
      void build.onResolve({ filter: /vendor(-markdown)?\.js$/ }, ({ path, importer }) => {
        const source = join(dirname(importer), path)
        const library = vendoredLibrary.exec(source)?.[1]
        if (library === undefined) return undefined
        vendored.set(`cmod-${library}`, source)
        return { path: `./cmod-${library}`, external: true }
      }),
  }
  const tsconfig = join(root, 'tsconfig.json')
  const built = await Bun.build({ entrypoints: [join(tree, 'hooks', module)], ...bundleOptions(steps), ...(existsSync(tsconfig) ? { tsconfig } : {}), plugins: [keepVendored] }).catch((error: unknown) => {
    throw failed(error instanceof AggregateError ? error.errors.map(String).join('\n') : messageOf(error))
  })
  const [bundled] = built.outputs
  if (!built.success || bundled === undefined) throw failed(built.logs.map(String).join('\n'))
  return { hooks, module, code: fromRoot(await bundled.text(), root), vendored: await Promise.all([...vendored].map(async ([name, source]) => ({ name, text: await readFile(source, 'utf8') }))) }
}

function fromRoot(code: string, root: string): string {
  const folder = relative(process.cwd(), root)
  return folder === '' ? code : code.replaceAll(`// ${folder}/`, '// ')
}

function escapeControlCharacters(code: string): string {
  return Array.from(code, (character) => {
    const point = character.charCodeAt(0)
    const isControl = (point < 0x20 && !'\t\n\r'.includes(character)) || point === 0x7f
    return isControl ? `\\u${point.toString(16).padStart(4, '0')}` : character
  }).join('')
}
