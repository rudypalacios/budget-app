import IconBarbell from '@tabler/icons-react-native/IconBarbell';
import IconBook from '@tabler/icons-react-native/IconBook';
import IconBulb from '@tabler/icons-react-native/IconBulb';
import IconBus from '@tabler/icons-react-native/IconBus';
import IconCalendar from '@tabler/icons-react-native/IconCalendar';
import IconCar from '@tabler/icons-react-native/IconCar';
import IconCash from '@tabler/icons-react-native/IconCash';
import IconCode from '@tabler/icons-react-native/IconCode';
import IconCoffee from '@tabler/icons-react-native/IconCoffee';
import IconCoin from '@tabler/icons-react-native/IconCoin';
import IconCreditCard from '@tabler/icons-react-native/IconCreditCard';
import IconDeviceMobile from '@tabler/icons-react-native/IconDeviceMobile';
import IconDeviceTv from '@tabler/icons-react-native/IconDeviceTv';
import IconDroplet from '@tabler/icons-react-native/IconDroplet';
import IconFirstAidKit from '@tabler/icons-react-native/IconFirstAidKit';
import IconGasStation from '@tabler/icons-react-native/IconGasStation';
import IconGift from '@tabler/icons-react-native/IconGift';
import IconHeart from '@tabler/icons-react-native/IconHeart';
import IconHome from '@tabler/icons-react-native/IconHome';
import IconMovie from '@tabler/icons-react-native/IconMovie';
import IconPaw from '@tabler/icons-react-native/IconPaw';
import IconPizza from '@tabler/icons-react-native/IconPizza';
import IconPlane from '@tabler/icons-react-native/IconPlane';
import IconReceipt2 from '@tabler/icons-react-native/IconReceipt2';
import IconSchool from '@tabler/icons-react-native/IconSchool';
import IconShirt from '@tabler/icons-react-native/IconShirt';
import IconShoppingCart from '@tabler/icons-react-native/IconShoppingCart';
import IconTool from '@tabler/icons-react-native/IconTool';
import IconUsers from '@tabler/icons-react-native/IconUsers';
import IconWifi from '@tabler/icons-react-native/IconWifi';
import type { Icon } from '@tabler/icons-react-native';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import type { SelectOption } from '@/components/ui/select';
import { isCategoryIconKey, type CategoryIconKey } from '@/constants/category-icons';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { categoryDisplayName } from '@/lib/category-display';
import type { WithId } from '@/lib/firebase/firestore.types';
import type { Category } from '@/types/firestore';

// One Tabler component per key in CATEGORY_ICON_KEYS — typed as a full
// Record so adding a key there without an icon here fails to compile.
const ICON_COMPONENTS: Record<CategoryIconKey, Icon> = {
  'shopping-cart': IconShoppingCart,
  home: IconHome,
  bus: IconBus,
  car: IconCar,
  'gas-station': IconGasStation,
  wifi: IconWifi,
  droplet: IconDroplet,
  bulb: IconBulb,
  'device-mobile': IconDeviceMobile,
  'credit-card': IconCreditCard,
  cash: IconCash,
  coin: IconCoin,
  'receipt-2': IconReceipt2,
  movie: IconMovie,
  'device-tv': IconDeviceTv,
  coffee: IconCoffee,
  pizza: IconPizza,
  gift: IconGift,
  plane: IconPlane,
  book: IconBook,
  school: IconSchool,
  'first-aid-kit': IconFirstAidKit,
  barbell: IconBarbell,
  shirt: IconShirt,
  paw: IconPaw,
  heart: IconHeart,
  users: IconUsers,
  tool: IconTool,
  code: IconCode,
  calendar: IconCalendar,
};

export type CategoryIconProps = {
  // Category.icon as stored: an icon-set key, a legacy emoji, or null.
  icon: string | null | undefined;
  size?: number;
  color?: string;
};

// The drawn icon alone, for use next to categoryDisplayName's text. Renders
// nothing for a legacy emoji or no icon — the emoji is already part of that
// text, so drawing it here too would show it twice. Decorative: the name
// next to it is what screen readers read.
export function CategoryIcon({ icon, size = 16, color }: CategoryIconProps) {
  const theme = useTheme();
  if (!isCategoryIconKey(icon)) return null;
  const Glyph = ICON_COMPONENTS[icon];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Glyph size={size} color={color ?? theme.textSecondary} strokeWidth={2} />
    </View>
  );
}

export type CategoryIconCircleTone = 'accent' | 'neutral' | 'success' | 'danger';

export type CategoryIconCircleProps = {
  icon: string | null | undefined;
  // Shown as its initial when there's no icon at all.
  name: string;
  size?: number;
  // Accent by default (Settings/Budget); the Panel's rows tint it by state —
  // danger when overdue, success for income, neutral otherwise.
  tone?: CategoryIconCircleTone;
};

// The icon in the prototype's accent circle (`.cic`): the drawn icon, a
// legacy emoji, or the name's initial when there's no icon.
export function CategoryIconCircle({
  icon,
  name,
  size = 36,
  tone = 'accent',
}: CategoryIconCircleProps) {
  const theme = useTheme();
  const glyphSize = Math.round(size / 2);
  const colors = {
    accent: { background: theme.tintSurface, glyph: theme.tint },
    neutral: { background: theme.backgroundSelected, glyph: theme.textSecondary },
    success: { background: theme.successSurface, glyph: theme.success },
    danger: { background: theme.dangerSurface, glyph: theme.danger },
  }[tone];

  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.background },
      ]}
    >
      {isCategoryIconKey(icon) ? (
        <CategoryIcon icon={icon} size={glyphSize} color={colors.glyph} />
      ) : (
        <ThemedText type="smallBold" style={{ color: colors.glyph }}>
          {icon ?? (name.trim().charAt(0).toUpperCase() || '?')}
        </ThemedText>
      )}
    </View>
  );
}

// A category as a caption line in a list row: its icon, then its name.
export function CategoryLabel({
  category,
}: {
  category: Pick<Category, 'name' | 'icon'> | undefined | null;
}) {
  if (!category) return null;
  return (
    <View style={styles.label}>
      <CategoryIcon icon={category.icon} size={14} />
      <ThemedText type="caption">{categoryDisplayName(category)}</ThemedText>
    </View>
  );
}

// A category as a Select option, with its icon — shared by every form's
// category picker.
export function categorySelectOption(category: WithId<Category>): SelectOption<string> {
  return {
    value: category.id,
    label: categoryDisplayName(category),
    icon: <CategoryIcon icon={category.icon} />,
  };
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
});
