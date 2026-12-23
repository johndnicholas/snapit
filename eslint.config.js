// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'node_modules/*', '.expo/*', 'ios/*', 'android/*'],
    settings: {
      // Expo resolves this import to .native.ts or .web.ts at bundle time.
      'import/ignore': ['^@/lib/supabase$'],
    },
    rules: {
      // React Native's Flow-annotated entry file is not parseable by eslint-plugin-import.
      'import/namespace': 'off',
    },
  },
]);
