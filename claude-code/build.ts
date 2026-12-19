import { $, Glob } from 'bun'

await $`tsc -p tsconfig.build.json`
for (const pattern of ['*.js', '*.d.ts', 'testing/*.js', 'testing/*.d.ts']) {
  for await (const path of new Glob(pattern).scan()) {
    const text = await Bun.file(path).text()
    await Bun.write(path, text.replaceAll('../node_modules/@cmodjs/core/', 'core/'))
  }
}
