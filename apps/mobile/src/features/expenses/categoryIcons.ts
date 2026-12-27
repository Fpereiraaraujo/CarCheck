import type { IconName } from '@/design-system/tokens';
import type { ExpenseCategory } from '@/expenses/expenses';

export const CATEGORY_ICONS: Record<ExpenseCategory, IconName> = {
  FUEL: 'water-outline',
  MAINTENANCE: 'construct-outline',
  PARTS: 'cog-outline',
  INSURANCE: 'shield-outline',
  TAXES: 'document-text-outline',
  PARKING: 'car-outline',
  WASH: 'sparkles-outline',
  OTHER: 'ellipsis-horizontal-circle-outline',
};
