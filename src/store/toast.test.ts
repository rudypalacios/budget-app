import {
  hideActionToasts,
  hideAllToasts,
  hideToast,
  runToastAction,
  showToast,
  useToastStore,
} from './toast';

const messages = () => useToastStore.getState().toasts.map((toast) => toast.message);
const undo = () => [{ label: 'Undo', onPress: jest.fn() }];

describe('toast store', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    hideAllToasts();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  describe('informational toasts', () => {
    it('auto-dismiss after 2.5 s', () => {
      showToast('Moved to Trash');
      expect(messages()).toEqual(['Moved to Trash']);
      jest.advanceTimersByTime(2500);
      expect(messages()).toEqual([]);
    });

    it('replace the previous informational toast', () => {
      showToast('First');
      showToast('Second');
      expect(messages()).toEqual(['Second']);
      jest.advanceTimersByTime(2500);
      expect(messages()).toEqual([]);
    });
  });

  describe('toasts with actions', () => {
    it('stay past the informational timeout, then expire after 15 s', () => {
      showToast('Archived', { actions: undo() });
      jest.advanceTimersByTime(14_999);
      expect(messages()).toEqual(['Archived']);
      jest.advanceTimersByTime(1);
      expect(messages()).toEqual([]);
    });

    it('stack, oldest first', () => {
      showToast('A archived', { actions: undo() });
      showToast('B archived', { actions: undo() });
      expect(messages()).toEqual(['A archived', 'B archived']);
    });

    it('each expires on its own 15 s clock', () => {
      showToast('A archived', { actions: undo() });
      jest.advanceTimersByTime(10_000);
      showToast('B archived', { actions: undo() });
      jest.advanceTimersByTime(5_000);
      expect(messages()).toEqual(['B archived']);
      jest.advanceTimersByTime(10_000);
      expect(messages()).toEqual([]);
    });

    it('are not replaced by an informational toast', () => {
      showToast('Archived', { actions: undo() });
      showToast('Saved');
      expect(messages()).toEqual(['Archived', 'Saved']);
      jest.advanceTimersByTime(2500);
      expect(messages()).toEqual(['Archived']);
    });

    it('closing one leaves the others', () => {
      showToast('A archived', { actions: undo() });
      showToast('B archived', { actions: undo() });
      hideToast(useToastStore.getState().toasts[0].id);
      expect(messages()).toEqual(['B archived']);
    });

    it('running an action calls it and closes only that toast', () => {
      const onPress = jest.fn();
      showToast('A archived', { actions: [{ label: 'Undo', onPress }] });
      showToast('B archived', { actions: undo() });
      const [first] = useToastStore.getState().toasts;
      runToastAction(first.id, first.actions[0]);
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(messages()).toEqual(['B archived']);
    });

    it('a closed toast does not fire its timer on a later toast', () => {
      showToast('A archived', { actions: undo() });
      hideToast(useToastStore.getState().toasts[0].id);
      jest.advanceTimersByTime(10_000);
      showToast('B archived', { actions: undo() });
      jest.advanceTimersByTime(5_001);
      expect(messages()).toEqual(['B archived']);
    });
  });

  describe('hideActionToasts (navigation)', () => {
    it('closes toasts with actions and keeps informational ones', () => {
      showToast('Archived', { actions: undo() });
      showToast('Saved');
      hideActionToasts();
      expect(messages()).toEqual(['Saved']);
    });
  });
});
