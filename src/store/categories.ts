import { createCollectionStore } from './create-collection-store';
import { useExpensesStore } from './expenses';
import { useIncomesStore } from './incomes';
import { useRecurringExpensesStore } from './recurring-expenses';
import { useRecurringIncomesStore } from './recurring-incomes';
import { canDeleteCategory } from '@/lib/lifecycle-records';
import { ADJUSTMENT_CATEGORY_ID } from '@/lib/balance-adjustment';
import { newDocumentId } from '@/lib/document-id';
import { trimName } from '@/lib/text-input';
import type { Category } from '@/types/firestore';

const store = createCollectionStore<Category>('categories');

export const useCategoriesStore = store.useStore;
export const subscribeCategories = store.subscribe;

// Seeded once on a brand-new account (see bootstrapSession in
// src/store/session.ts) — data-model.md §4's isSystemDefault distinguishes
// these from categories the user creates afterward via addCategory below.
export const DEFAULT_CATEGORY_SEED: { name: string; type: Category['type'] }[] = [
  { name: 'Rent', type: 'expense' },
  { name: 'Groceries', type: 'expense' },
  { name: 'Transport', type: 'expense' },
  { name: 'Utilities', type: 'expense' },
  { name: 'Entertainment', type: 'expense' },
  { name: 'Salary', type: 'income' },
  { name: 'Freelance', type: 'income' },
];

let seedInFlight = false;

// Guards against overlapping calls (e.g. React effect double-invoke in dev)
// writing the seed twice — doesn't guard against re-seeding an account that
// later gets purged down to zero categories (Stage 11 territory; a proper
// "already seeded" flag belongs on the users/{uid} settings doc once that
// exists).
export async function seedDefaultCategories() {
  if (seedInFlight) return;
  seedInFlight = true;
  try {
    for (const [index, seed] of DEFAULT_CATEGORY_SEED.entries()) {
      await store.add({
        name: seed.name,
        type: seed.type,
        color: null,
        icon: null,
        order: index,
        isSystemDefault: true,
        lifecycleState: 'active',
        monthlyBudget: null,
      });
    }
  } catch (error) {
    // Fire-and-forget from _layout.tsx (never awaited/.catch()ed) — same
    // reasoning as runRecurringGeneration's catch: an in-flight write here
    // can reject with permission-denied if the uid it was writing for stops
    // being valid mid-seed (e.g. a sign-out race), and an unhandled
    // rejection would otherwise crash rather than just skip a seed attempt
    // that the next app launch's zero-categories check will retry anyway.
    console.warn('[categories] default-category seed failed:', error);
  } finally {
    seedInFlight = false;
  }
}

type NewCategoryInput = {
  name: string;
  type: Category['type'];
  monthlyBudget?: number | null;
  icon?: string | null;
};

function buildNewCategory(input: NewCategoryInput) {
  return {
    name: trimName(input.name),
    type: input.type,
    color: null,
    icon: input.icon ?? null,
    order: Date.now(),
    isSystemDefault: false,
    lifecycleState: 'active' as const,
    // No suggestion is possible yet at creation time — the category doesn't
    // exist, so it can't already be a recurring expense's categoryId (Stage
    // 13). Left unset unless the user typed one in on the create form.
    monthlyBudget: input.monthlyBudget ?? null,
  };
}

export function addCategory(input: NewCategoryInput) {
  return store.add(buildNewCategory(input));
}

// Like addCategory, but hands back the new id immediately instead of after
// the server confirms the write — so a picker can select the category it
// just created even offline, where addCategory's promise would stay pending
// until reconnect (the offline-first rule, FR-10). The id is generated here
// and written with setAt; a write that is really rejected is reported
// through `onError`, since by then the caller has moved on.
export function createCategory(input: NewCategoryInput, onError: (error: unknown) => void): string {
  const id = newDocumentId();
  store.setAt(id, buildNewCategory(input)).catch(onError);
  return id;
}

// The hidden category that holds balance adjustments (data-model.md §4).
// Created the first time the user reconciles their balance, written with a
// fixed id so a repeat can't make a second one, and local-first like
// createCategory so it works offline. Stored archived: every picker and list
// that shows only active categories then leaves it out with no extra filter.
// `name` is passed in because the store has no i18n; it's stored as typed,
// like any user-created category name.
export function ensureAdjustmentCategory(name: string, onError: (error: unknown) => void): string {
  const exists = store.useStore.getState().items.some((item) => item.id === ADJUSTMENT_CATEGORY_ID);
  if (exists) return ADJUSTMENT_CATEGORY_ID;
  store
    .setAt(ADJUSTMENT_CATEGORY_ID, {
      name: trimName(name),
      type: 'both',
      color: null,
      icon: null,
      order: Date.now(),
      isSystemDefault: true,
      lifecycleState: 'archived',
      monthlyBudget: null,
      isAdjustment: true,
    })
    .catch(onError);
  return ADJUSTMENT_CATEGORY_ID;
}

export function updateCategory(
  id: string,
  patch: Partial<
    Pick<
      Category,
      'name' | 'type' | 'color' | 'icon' | 'order' | 'lifecycleState' | 'monthlyBudget'
    >
  >,
) {
  return store.update(
    id,
    patch.name !== undefined ? { ...patch, name: trimName(patch.name) } : patch,
  );
}

export type DeleteCategoryResult = { ok: true } | { ok: false; blockingCount: number };

// Stage 17: categories have no archive/trash lifecycle (see
// src/types/firestore.ts's ArchivableState comment) — this is a real hard
// delete, so it's gated on canDeleteCategory finding zero references across
// every collection and every lifecycle state (active/archived/trashed-but-
// not-purged), not just active ones — a trashed-but-not-purged record is
// still historical data that needs a valid categoryId to point to.
export async function deleteCategory(id: string): Promise<DeleteCategoryResult> {
  const { allowed, blockingCount } = canDeleteCategory(
    id,
    useExpensesStore.getState().items,
    useIncomesStore.getState().items,
    useRecurringExpensesStore.getState().items,
    useRecurringIncomesStore.getState().items,
  );
  if (!allowed) return { ok: false, blockingCount };
  await store.remove(id);
  return { ok: true };
}
