import { useUserSettingsStore } from './user-settings';
import type { CurrencyCode } from '@/types/firestore';

// The currency a derived default-currency figure (amountInDefaultCurrency)
// is rounded in. Read synchronously, same cross-store pattern as
// trashRetentionDays in expenses.ts; GTQ until settings have loaded.
export function getDefaultCurrency(): CurrencyCode {
  return useUserSettingsStore.getState().data?.defaultCurrency ?? 'GTQ';
}
