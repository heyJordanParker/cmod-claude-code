import { $, Glob } from 'bun'
import plugin from '../.claude-plugin/plugin.json' with { type: 'json' }

const out = 'package'

await $`rm -rf ${out}`
await $`tsc -p tsconfig.package.json`
for await (const path of new Glob(`${out}/**/*.{js,d.ts}`).scan()) {
  const text = await Bun.file(path).text()
  await Bun.write(path, text.replaceAll('node_modules/@cmodjs/core/', '../@cmodjs/core/'))
}
await Bun.write(
  `${out}/package.json`,
  `${JSON.stringify(
    {
      name: 'cmod-claude-code',
      version: plugin.version,
      description: "The Claude Code binding for cmod mods: registerMod, the session over Claude Code's plugin API, and the Claude Code test kit.",
      license: 'MIT',
      type: 'module',
      repository: { type: 'git', url: 'git+https://github.com/heyJordanParker/cmod-claude-code.git' },
      publishConfig: { access: 'public' },
      peerDependencies: { '@cmodjs/core': '^22.0.0' },
      files: ['register.js', 'register.d.ts', 'claude-code/'],
    },
    null,
    2,
  )}\n`,
)
await $`cp LICENSE ${out}/LICENSE`
