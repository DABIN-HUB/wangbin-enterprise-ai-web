/** @satisfies {import('unplugin-auto-import/types').Options} */
export const autoImportOptions = {
  imports: [
    'vue',
    'vue-router',
    {
      '@/hooks/web/useI18n': ['useI18n'],
      '@/hooks/web/useMessage': ['useMessage'],
      '@/hooks/web/useTable': ['useTable'],
      '@/utils/formRules': ['required'],
      '@/utils/dict': ['DICT_TYPE']
    }
  ],
  dts: 'src/types/auto-imports.d.ts'
}
