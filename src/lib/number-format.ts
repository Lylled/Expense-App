// Finnish number formatting: a decimal comma, and thousands grouped with a
// space (SFS 4175 / Kielitoimisto - never a comma or a period). The space is
// a no-break space, as is the one before "€" and "%", so a figure never
// wraps across two lines.
export const NO_BREAK_SPACE = ' ';

/** `value` with `decimals` decimals, a decimal comma and space-grouped
 * thousands: 25307.19 -> "25 307,19". */
export function formatNumber(value: number, decimals: number): string {
  const fixed = Math.abs(value).toFixed(decimals);
  const [whole, fraction] = fixed.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, NO_BREAK_SPACE);
  const sign = value < 0 && Number(fixed) !== 0 ? '-' : '';
  return `${sign}${grouped}${fraction ? `,${fraction}` : ''}`;
}

/** A percentage: 17.4 -> "17 %"; with `signed`, an increase gets a "+". */
export function formatPercent(value: number, decimals = 0, options: { signed?: boolean } = {}): string {
  const formatted = formatNumber(value, decimals);
  const plus = options.signed && Number(formatted.replace(/\s/g, '').replace(',', '.')) > 0 ? '+' : '';
  return `${plus}${formatted}${NO_BREAK_SPACE}%`;
}
