import { usePathname } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  BottomTabInset,
  MinTouchTarget,
  Spacing,
  TopBarInset,
  WebBottomNavHeight,
  WebFixedPosition,
} from '@/constants/theme';
import { useIsCompactWebNav } from '@/hooks/use-nav-layout';
import { useTheme } from '@/hooks/use-theme';
import {
  hideActionToasts,
  hideToast,
  runToastAction,
  useToastStore,
  type ToastItem,
} from '@/store/toast';

// Mounted once at the app root (src/app/_layout.tsx) so any screen can call
// showToast() without rendering anything itself. Renders nothing when there's
// no active message.
//
// Deliberately anchored at different edges per platform (fix/ux-polish-round-3,
// explicit user request reversing the original top-only placement): bottom
// on native, clearing the tab bar via the same BottomTabInset constant
// already used elsewhere for that purpose; top on wide web, below the
// floating pill nav via TopBarInset. Compact web now has its own bottom
// WebBottomTabBar (app-tabs.web.tsx) instead of that pill, so it anchors at
// the bottom too, same as native.
function usePositionStyle() {
  const isCompactWebNav = useIsCompactWebNav();
  if (Platform.OS !== 'web') {
    return { bottom: BottomTabInset + Spacing.two };
  }
  // Pinned to the screen on mobile web, like the bottom bar it sits above
  // (see WebFixedPosition).
  return isCompactWebNav
    ? { bottom: WebBottomNavHeight + Spacing.two, position: WebFixedPosition }
    : { top: TopBarInset + Spacing.two };
}

export function Toast() {
  const toasts = useToastStore((state) => state.toasts);
  const positionStyle = usePositionStyle();
  const pathname = usePathname();

  // Toasts with actions belong to the page they were raised on (an Undo for
  // a row the user can no longer see), so changing page closes them.
  useEffect(() => {
    hideActionToasts();
  }, [pathname]);

  if (toasts.length === 0) return null;

  // box-none: the empty space around the toasts must not swallow touches.
  return (
    <View pointerEvents="box-none" style={[styles.stack, positionStyle]}>
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} />
      ))}
    </View>
  );
}

function ToastCard({ toast }: { toast: ToastItem }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const surface = [styles.card, { backgroundColor: theme.text }];

  // Informational toast: tap anywhere to dismiss early.
  if (toast.actions.length === 0) {
    return (
      <Pressable
        onPress={() => hideToast(toast.id)}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={surface}
      >
        <ThemedText type="smallBold" style={{ color: theme.background }}>
          {toast.message}
        </ThemedText>
      </Pressable>
    );
  }

  // Toast with actions: only an action or ✕ closes it (or its 15 s timer),
  // so the message itself is not a dismiss target.
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[surface, styles.withActions]}
    >
      <View style={styles.messageRow}>
        <ThemedText type="smallBold" style={[styles.message, { color: theme.background }]}>
          {toast.message}
        </ThemedText>
        <Pressable
          onPress={() => hideToast(toast.id)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          style={styles.closeButton}
        >
          <SymbolView
            name={{ ios: 'xmark', android: 'close', web: 'close' }}
            size={16}
            tintColor={theme.background}
          />
        </Pressable>
      </View>
      <View style={styles.actions}>
        {toast.actions.map((action) => (
          <Pressable
            key={action.label}
            onPress={() => runToastAction(toast.id, action)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
          >
            <ThemedText type="smallBold" style={{ color: theme.background }}>
              {action.label}
            </ThemedText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Positions the whole stack; each card sizes itself.
  stack: {
    position: 'absolute',
    alignSelf: 'center',
    alignItems: 'center',
    maxWidth: '90%',
    gap: Spacing.two,
  },
  card: {
    maxWidth: '100%',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  // Wide enough that two actions never get squeezed.
  withActions: {
    width: 440,
    paddingBottom: Spacing.one,
    gap: Spacing.one,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  message: {
    flex: 1,
  },
  closeButton: {
    minWidth: MinTouchTarget / 2,
    alignItems: 'center',
    paddingTop: Spacing.half,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  actionButton: {
    minHeight: MinTouchTarget,
    paddingHorizontal: Spacing.two,
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
