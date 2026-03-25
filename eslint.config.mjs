// ESLint flat config — strict rules for clean, consistent code
import tsPlugin from '@typescript-eslint/eslint-plugin'
import tsParser from '@typescript-eslint/parser'
import reactPlugin from 'eslint-plugin-react'
import reactHooksPlugin from 'eslint-plugin-react-hooks'

export default [
  // Ignore build output and dependencies
  {
    ignores: ['out/**', 'dist/**', 'node_modules/**']
  },

  // TypeScript files — strict rules
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: { jsx: true }
      }
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
      react: reactPlugin,
      'react-hooks': reactHooksPlugin
    },
    settings: {
      react: { version: 'detect' }
    },
    rules: {
      // ─── TypeScript strict rules ───

      // No "any" — forces you to define proper types
      '@typescript-eslint/no-explicit-any': 'error',

      // No unused variables (but allow _prefixed ones for intentional skips)
      '@typescript-eslint/no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_'
      }],

      // Prefer const over let when the variable is never reassigned
      'prefer-const': 'error',

      // No var — always use let or const
      'no-var': 'error',

      // No console.log left in code (warn during dev, can upgrade to error later)
      'no-console': ['warn', { allow: ['warn', 'error'] }],

      // No duplicate imports from the same module
      'no-duplicate-imports': 'error',

      // ─── React rules ───

      // React 17+ JSX transform — no need to import React in every file
      'react/react-in-jsx-scope': 'off',

      // Warn if a list is missing key props
      'react/jsx-key': 'error',

      // No unused state or props (covered by no-unused-vars above)
      'react/jsx-no-useless-fragment': 'warn',

      // ─── React Hooks rules ───

      // Enforce rules of hooks (no hooks inside conditions, etc.)
      'react-hooks/rules-of-hooks': 'error',

      // Warn about missing dependencies in useEffect/useCallback
      'react-hooks/exhaustive-deps': 'warn',

      // ─── General code quality ───

      // Always use === instead of ==
      eqeqeq: ['error', 'always'],

      // No unreachable code after return/throw
      'no-unreachable': 'error',

      // No empty functions (unless marked with a comment)
      'no-empty-function': 'off',
      '@typescript-eslint/no-empty-function': 'warn'
    }
  },

  // Config files (vite, eslint, etc.) — looser rules
  {
    files: ['*.config.ts', '*.config.mjs', '*.config.js'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module'
      }
    },
    plugins: {
      '@typescript-eslint': tsPlugin
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off'
    }
  }
]
