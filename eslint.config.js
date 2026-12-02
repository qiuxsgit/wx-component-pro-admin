import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'coverage'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // [重要] 业务代码不许直接 fetch —— 所有请求必须经 src/lib/api.ts，
      // 它是信封解包与 401/403 分流的唯一位置（设计 §11）。
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: '请改用 @/lib/api 的 apiGet / apiPost' },
      ],
    },
  },
  {
    // api.ts 本身就是那个出口，测试要 stub 全局 fetch，两处豁免。
    files: ['src/lib/api.ts', '**/*.test.ts', '**/*.test.tsx'],
    rules: { 'no-restricted-globals': 'off' },
  },
  {
    // shadcn 风格的原语层：同一个文件里既导出组件也导出 cva 变体或 Radix
    // 原语的别名（export const Dialog = DialogPrimitive.Root）。
    // 这只影响 HMR 的粒度，不是正确性问题，且拆开会让这层与上游 shadcn 源码对不上。
    files: ['src/components/ui/**'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
)
