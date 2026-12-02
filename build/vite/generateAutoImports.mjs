import { fileURLToPath } from 'node:url'
import { rollup } from 'rollup'
import AutoImport from 'unplugin-auto-import/rollup'
import { autoImportOptions } from './autoImports.mjs'

// 仅对无依赖的配置模块运行插件生命周期，不打包应用，也不沿用上次发现的声明。
const bundle = await rollup({
  input: fileURLToPath(new URL('./autoImports.mjs', import.meta.url)),
  plugins: [AutoImport({ ...autoImportOptions, dtsMode: 'overwrite' })]
})
await bundle.close()
