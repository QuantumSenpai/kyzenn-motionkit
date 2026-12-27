import { dispatcher } from './hosts/cep/build.mjs'
import { build } from 'vite'
import { cp, readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
await build({ base: './', build: { outDir: 'dist/preview' } })
for (const host of ['cep', 'cep-owner', 'uxp']) {
  const owner = host === 'cep-owner', cep = host !== 'uxp',
    dir = 'dist/' + host
  await build({
    base: './',
    define: { __CEP_BUILD__: JSON.stringify(cep), __OWNER_BUILD__: JSON.stringify(owner) },
    publicDir: cep ? 'public' : false,
    build: {
      outDir: dir,
      rolldownOptions: { external: ['uxp'] },
      target: cep ? 'chrome99' : 'es2020',
      lib: {
        entry: cep ? 'src/main.tsx' : 'hosts/uxp/panel.ts',
        name: 'MotionKit',
        formats: [cep ? 'iife' : 'cjs'],
        fileName: () => 'panel.js',
        cssFileName: 'panel',
      },
    },
  })
  await cp('hosts/' + (cep ? 'cep' : host), dir, { recursive: true, filter: (path) => !/\.(ts|jsxinc|mjs)$/.test(path) })
  if (cep) {
    await writeFile(dir + '/host.jsx', await dispatcher(owner))
    const html = await readFile('index.html', 'utf8')
    await writeFile(
      dir + '/index.html',
      html
        .replace('type="module" src="./src/main.tsx"', 'src="./panel.js"')
        .replace('</head>', '<link rel="stylesheet" href="./panel.css"></head>'),
    )
  }
  let size = 0
  for (const f of ['index.html', 'panel.js', ...(cep ? ['panel.css'] : [])])
    size += gzipSync(await readFile(dir + '/' + f)).length
  console.log(host, 'gzip bytes (HTML + JS + CSS)', size)
}
