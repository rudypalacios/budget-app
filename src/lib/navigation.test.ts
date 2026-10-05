// Mocks first — same idiom as the store tests.
/* eslint-disable import/first */
const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn();

jest.mock('expo-router', () => ({
  router: {
    back: (...args: unknown[]) => mockBack(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
    canGoBack: () => mockCanGoBack(),
  },
}));

import { goBack } from '@/lib/navigation';
/* eslint-enable import/first */

beforeEach(() => {
  mockBack.mockReset();
  mockReplace.mockReset();
  mockCanGoBack.mockReset();
});

describe('goBack', () => {
  it('goes back when there is a previous page', () => {
    mockCanGoBack.mockReturnValue(true);

    goBack('/income');

    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('goes to the given route when there is no history (reload or direct link)', () => {
    mockCanGoBack.mockReturnValue(false);

    goBack('/income');

    expect(mockReplace).toHaveBeenCalledWith('/income');
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('lands on whichever route the screen names', () => {
    mockCanGoBack.mockReturnValue(false);

    goBack('/settings');

    expect(mockReplace).toHaveBeenCalledWith('/settings');
  });
});
