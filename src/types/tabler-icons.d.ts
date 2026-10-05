// @tabler/icons-react-native's package.json maps each per-icon entry point
// ("@tabler/icons-react-native/IconHome") to a .d.ts path that doesn't exist
// in the published package (the real files live one folder deeper), so
// TypeScript can't type those imports. Per-icon imports are used on purpose:
// importing from the package root would pull all ~5,000 icons into the
// bundle, since Metro doesn't tree-shake. This restores the types the
// package itself declares for every icon.
declare module '@tabler/icons-react-native/*' {
  import type { Icon } from '@tabler/icons-react-native';

  const TablerIcon: Icon;
  export default TablerIcon;
}
