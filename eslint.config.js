// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    ignores: ['dist/*'],
  },
  {
    rules: {
      // eslint-plugin-import's resolver doesn't read package.json "exports",
      // so it can't find @tabler/icons-react-native's per-icon entry points
      // (e.g. '@tabler/icons-react-native/IconHome'), which TypeScript and
      // Metro both resolve fine. Per-icon imports keep the other ~5,000
      // icons out of the bundle — see src/types/tabler-icons.d.ts.
      'import/no-unresolved': ['error', { ignore: ['^@tabler/icons-react-native/'] }],
      // Leaving a screen goes through goBack(fallbackHref) in
      // src/lib/navigation.ts — never a bare router.back(), which does
      // nothing when the history is empty (reload / direct URL on web).
      'no-restricted-properties': [
        'error',
        ...['back', 'dismiss', 'dismissAll'].map((property) => ({
          object: 'router',
          property,
          message:
            'Use goBack(fallbackHref) from @/lib/navigation: every screen needs a route to return to when there is no history (web reload / direct URL).',
        })),
      ],
    },
  },
  {
    // The one place allowed to call router.back(), behind the history check.
    files: ['src/lib/navigation.ts'],
    rules: { 'no-restricted-properties': 'off' },
  },
]);
