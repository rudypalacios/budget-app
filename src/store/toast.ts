import { create } from 'zustand';

export type ToastAction = {
  label: string;
  onPress: () => void;
};

export interface ToastItem {
  id: number;
  message: string;
  actions: ToastAction[];
}

interface ToastState {
  toasts: ToastItem[];
}

const INFO_DISMISS_MS = 2500;
// A toast with actions (typically Undo) lingers long enough to read and
// decide, but not forever — Ingresos redesign, owner decision.
const ACTION_DISMISS_MS = 15_000;

export const useToastStore = create<ToastState>(() => ({ toasts: [] }));

// One timer per toast, so each action toast expires on its own clock.
const dismissTimers = new Map<number, ReturnType<typeof setTimeout>>();
let nextId = 1;

function clearTimer(id: number) {
  const timer = dismissTimers.get(id);
  if (timer) clearTimeout(timer);
  dismissTimers.delete(id);
}

function removeWhere(shouldRemove: (toast: ToastItem) => boolean) {
  const { toasts } = useToastStore.getState();
  const removed = toasts.filter(shouldRemove);
  if (removed.length === 0) return;
  removed.forEach((toast) => clearTimer(toast.id));
  useToastStore.setState({ toasts: toasts.filter((toast) => !shouldRemove(toast)) });
}

// Confirmation banner (e.g. "Moved to Trash") for actions that have no other
// visible feedback once their row disappears from the list it was in. A small
// custom store rather than a toast library — see docs/history.md, Stage 12.
//
// Two kinds, by whether they carry actions:
// - Informational: one at a time (a new one replaces the previous
//   informational one), auto-dismisses after 2.5 s, tap to dismiss early.
// - With actions (up to two, e.g. Undo / Edit): they stack — each action
//   stays until the user acts, closes it, or 15 s pass on its own timer, and
//   an informational toast never replaces one, so an Undo isn't lost.
//   They also close when the user changes page (see Toast in ui/toast.tsx).
export function showToast(message: string, options?: { actions?: ToastAction[] }) {
  const actions = options?.actions ?? [];
  const hasActions = actions.length > 0;
  if (!hasActions) removeWhere((toast) => toast.actions.length === 0);

  const id = nextId++;
  useToastStore.setState((state) => ({ toasts: [...state.toasts, { id, message, actions }] }));
  dismissTimers.set(
    id,
    setTimeout(() => hideToast(id), hasActions ? ACTION_DISMISS_MS : INFO_DISMISS_MS),
  );
}

export function hideToast(id: number) {
  removeWhere((toast) => toast.id === id);
}

export function hideAllToasts() {
  removeWhere(() => true);
}

// Closes only the toasts that carry actions — used when the user navigates:
// an Undo for something on the page they just left no longer makes sense,
// while a plain "Saved" shown right before navigating back should survive.
export function hideActionToasts() {
  removeWhere((toast) => toast.actions.length > 0);
}

// Runs an action and closes the toast it belongs to.
export function runToastAction(toastId: number, action: ToastAction) {
  hideToast(toastId);
  action.onPress();
}
