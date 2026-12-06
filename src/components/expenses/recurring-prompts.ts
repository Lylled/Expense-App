import { showActionSheet } from '@/lib/action-sheet-store';
import { alert } from '@/lib/alert';
import type { ExpenseWithCategory } from '@/lib/expenses';

/** Editing one occurrence of a recurring expense: change just it, or it
 * and every later one. */
export function askRecurringEditScope(onThisOnly: () => void, onThisAndFuture: () => void) {
  showActionSheet({
    title: 'Toistuva meno',
    message: 'Tehdäänkö muutos vain tälle kerralle vai tälle ja kaikille tuleville esiintymille?',
    actions: [
      { label: 'Vain tälle', onPress: onThisOnly },
      { label: 'Tälle ja tuleville', onPress: onThisAndFuture },
    ],
  });
}

type DeleteChoices = {
  justThis: () => void;
  thisAndFuture: (seriesId: string) => void;
  wholeSeries: (seriesId: string) => void;
};

/** Asks before deleting an expense; a recurring one also asks which of its
 * occurrences go. */
export function confirmDeleteExpense(expense: ExpenseWithCategory, choices: DeleteChoices) {
  if (expense.recurring_expense_id) {
    const seriesId = expense.recurring_expense_id;
    // Four choices: more than Android's native Alert can show (it keeps
    // only the first three buttons), hence the action sheet.
    showActionSheet({
      title: 'Poista toistuva meno',
      message: 'Mitkä esiintymät poistetaan?',
      actions: [
        { label: 'Vain tämä', destructive: true, onPress: choices.justThis },
        { label: 'Tämä ja tulevat', destructive: true, onPress: () => choices.thisAndFuture(seriesId) },
        { label: 'Kaikki esiintymät', destructive: true, onPress: () => choices.wholeSeries(seriesId) },
      ],
    });
    return;
  }

  alert('Poista meno', 'Haluatko varmasti poistaa tämän menon?', [
    { text: 'Peruuta', style: 'cancel' },
    { text: 'Poista', style: 'destructive', onPress: choices.justThis },
  ]);
}
