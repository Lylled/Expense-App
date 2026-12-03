import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { categoryCardStyle, categoryRowStyles } from '@/components/categories/category-row';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { archivedRowLabel, type Category } from '@/lib/categories';
import { isoDateToFinnish } from '@/lib/expenses';

type ArchivedCategoriesSectionProps = {
  archived: Category[];
  // Every category, to name an archived subcategory's parent.
  allCategories: Category[];
  onUnarchive: (category: Category) => void;
};

/** Luokat's collapsible "Arkistoidut luokat (N)" list, below the active
 * categories. Renders nothing when there are none. */
export function ArchivedCategoriesSection({ archived, allCategories, onUnarchive }: ArchivedCategoriesSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  if (archived.length === 0) return null;

  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen((current) => !current)}
        style={categoryRowStyles.nameRow}>
        <Icon name={isOpen ? 'chevronDown' : 'chevronRight'} size={18} color="primary" />
        <ThemedText type="linkPrimary">Arkistoidut luokat ({archived.length})</ThemedText>
      </Pressable>

      {isOpen &&
        archived.map((category) => (
          <ThemedView key={category.id} type="surface" style={categoryCardStyle}>
            <View style={categoryRowStyles.row}>
              <View style={categoryRowStyles.name}>
                <ThemedText type="smallBold">{archivedRowLabel(category, allCategories)}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {category.archived_from
                    ? `Arkistoitu ${isoDateToFinnish(category.archived_from)} alkaen`
                    : 'Arkistoitu kokonaan'}
                </ThemedText>
              </View>
              <Pressable accessibilityRole="button" onPress={() => onUnarchive(category)}>
                <ThemedText type="linkPrimary">Palauta</ThemedText>
              </Pressable>
            </View>
          </ThemedView>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
    marginTop: Spacing.three,
  },
});
