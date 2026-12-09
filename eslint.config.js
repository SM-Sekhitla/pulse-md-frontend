//  @ts-check

import { tanstackConfig } from '@tanstack/eslint-config'

export default [
  ...tanstackConfig,
  {
    rules: {
      'import/no-cycle': 'off',
      'import/order': 'off',
      'sort-imports': 'off',
      '@typescript-eslint/array-type': 'off',
      '@typescript-eslint/require-await': 'off',
      'pnpm/json-enforce-catalog': 'off',
    },
  },
  {
    // Project rule: every dropdown has a search field. Use SearchSelect.
    files: ['src/**/*.tsx'],
    ignores: ['src/components/ui/select.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXOpeningElement[name.name='select']",
          message:
            'Use <SearchSelect> from @/components/ui/search-select (every dropdown needs a search field).',
        },
        {
          selector: "ImportDeclaration[source.value='@/components/ui/select']",
          message:
            'Use <SearchSelect> from @/components/ui/search-select instead of the Radix Select.',
        },
      ],
    },
  },
  {
    ignores: ['eslint.config.js', 'prettier.config.js'],
  },
]
