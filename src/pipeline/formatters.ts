import { CurrencyCode } from './types';

export function formatCurrency(amount: number, currency: CurrencyCode, compact = false): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  const symbol = currency === 'NPR' ? 'NPR ' : currency === 'INR' ? '₹' : '$';
  if (compact && abs >= 1000) {
    const k = abs / 1000;
    return `${sign}${symbol}${k >= 100 ? Math.round(k) : k.toFixed(1)}k`;
  }
  return `${sign}${symbol}${abs.toLocaleString('en-US')}`;
}

export function formatCategoryLabel(category: string): string {
  if (!category) return 'Uncategorized';
  return category
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

export function formatMonthShort(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[m - 1]} '${String(y).slice(2)}`;
}
