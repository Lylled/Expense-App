import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CategoryActionMenu } from '@/components/category-action-menu';
import { flattenCategories } from '@/components/category-dropdown.shared';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  BottomTabInset,
  MaxContentWidth,
  Spacing,
  TextFieldStyle,
  WebTabBarClearance,
  inputColors,
} from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { alert } from '@/lib/alert';
import { groupByParent, moveCategoryContent, type Category } from '@/lib/categories';
import { supabase } from '@/lib/supabase';

type InlineCategoryFormProps = {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  submitLabel?: string;
  onCancel?: () => void;
  autoFocus?: boolean;
};

function InlineCategoryForm({
  value,
  onChangeText,
  onSubmit,
  placeholder,
  submitLabel = 'Lisää',
  onCancel,
  autoFocus,
}: InlineCategoryFormProps) {
  const theme = useTheme();

  return (
    <View style={styles.addRow}>
      <TextInput
        style={[TextFieldStyle, inputColors(theme), styles.input]}
        placeholder={placeholder}
        placeholderTextColor="#8A8A8E"
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        autoFocus={autoFocus}
      />
      <Pressable style={styles.addButton} onPress={onSubmit}>
        <ThemedText type="smallBold" style={styles.addButtonText}>
          {submitLabel}
        </ThemedText>
      </Pressable>
      {onCancel && (
        <Pressable onPress={onCancel}>
          <ThemedText type="small">Peruuta</ThemedText>
        </Pressable>
      )}
    </View>
  );
}

type CategoryRowProps = {
  category: Category;
  isSubcategory: boolean;
  isEditing: boolean;
  editingName: string;
  onChangeEditingName: (name: string) => void;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onMove: () => void;
  onDelete: () => void;
};

function CategoryRow({
  category,
  isSubcategory,
  isEditing,
  editingName,
  onChangeEditingName,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onMove,
  onDelete,
}: CategoryRowProps) {
  if (isEditing) {
    return (
      <InlineCategoryForm
        value={editingName}
        onChangeText={onChangeEditingName}
        onSubmit={onSaveEdit}
        submitLabel="Tallenna"
        onCancel={onCancelEdit}
        autoFocus
      />
    );
  }

  return (
    <View style={[styles.categoryRow, isSubcategory && styles.subcategoryRow]}>
      <Pressable
        style={styles.categoryRowName}
        onPress={() =>
          router.push({
            pathname: '/category-expenses',
            params: { categoryId: category.id, categoryName: category.name },
          })
        }>
        <ThemedText type={isSubcategory ? 'small' : 'smallBold'}>{category.name}</ThemedText>
      </Pressable>
      <CategoryActionMenu
        label={category.name}
        onEdit={onStartEdit}
        onMove={onMove}
        onDelete={onDelete}
      />
    </View>
  );
}

export default function CategoriesScreen() {
  const { session } = useAuth();
  const theme = useTheme();

  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [newCategoryName, setNewCategoryName] = useState('');
  const [subcategoryParentId, setSubcategoryParentId] = useState<string | null>(null);
  const [newSubcategoryName, setNewSubcategoryName] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const [moveSource, setMoveSource] = useState<{ id: string; name: string } | null>(null);
  const [moveQuery, setMoveQuery] = useState('');

  useEffect(() => {
    fetchCategories();
  }, []);

  async function fetchCategories() {
    setIsLoading(true);
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) setErrorMessage(error.message);
    else setCategories(data ?? []);
    setIsLoading(false);
  }

  async function handleAddCategory() {
    const name = newCategoryName.trim();
    if (!name || !session) return;

    const { error } = await supabase
      .from('categories')
      .insert({ name, user_id: session.user.id, parent_id: null });

    if (error) {
      setErrorMessage(error.message);
      return;
    }
    setNewCategoryName('');
    fetchCategories();
  }

  async function handleAddSubcategory(parentId: string) {
    const name = newSubcategoryName.trim();
    if (!name || !session) return;

    const { error } = await supabase
      .from('categories')
      .insert({ name, user_id: session.user.id, parent_id: parentId });

    if (error) {
      setErrorMessage(error.message);
      return;
    }
    setNewSubcategoryName('');
    setSubcategoryParentId(null);
    fetchCategories();
  }

  function startEditing(id: string, name: string) {
    setEditingId(id);
    setEditingName(name);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditingName('');
  }

  async function saveEditing() {
    const name = editingName.trim();
    if (!editingId || !name) {
      cancelEditing();
      return;
    }

    const { error } = await supabase.from('categories').update({ name }).eq('id', editingId);
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    cancelEditing();
    fetchCategories();
  }

  function confirmDelete(id: string, name: string, childCount: number) {
    alert('Poista luokka', `Haluatko varmasti poistaa luokan "${name}"?`, [
      { text: 'Peruuta', style: 'cancel' },
      {
        text: 'Poista',
        style: 'destructive',
        onPress: () => {
          if (childCount > 0) {
            confirmDeleteWithChildren(id, name);
          } else {
            deleteCategory(id);
          }
        },
      },
    ]);
  }

  function confirmDeleteWithChildren(id: string, name: string) {
    alert(
      'Alaluokat poistuvat myös',
      `Luokan "${name}" poistaminen poistaa myös kaikki sen alaluokat. Oletko varma?`,
      [
        { text: 'Peruuta', style: 'cancel' },
        { text: 'Poista', style: 'destructive', onPress: () => deleteCategory(id) },
      ]
    );
  }

  async function deleteCategory(id: string) {
    const { error } = await supabase.from('categories').delete().eq('id', id);
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    fetchCategories();
  }

  function openMovePicker(id: string, name: string) {
    setMoveSource({ id, name });
    setMoveQuery('');
  }

  function closeMovePicker() {
    setMoveSource(null);
    setMoveQuery('');
  }

  function confirmMove(targetId: string, targetName: string) {
    if (!moveSource) return;
    const { id: sourceId, name: sourceName } = moveSource;
    alert(
      'Siirrä sisältö',
      `Siirretäänkö luokan "${sourceName}" kulut ja toistuvat menot luokkaan "${targetName}"? Luokka "${sourceName}" jää tyhjäksi, mutta säilyy.`,
      [
        { text: 'Peruuta', style: 'cancel' },
        {
          text: 'Siirrä',
          onPress: async () => {
            const error = await moveCategoryContent(sourceId, targetId);
            if (error) {
              setErrorMessage(error);
              return;
            }
            closeMovePicker();
            fetchCategories();
          },
        },
      ]
    );
  }

  const grouped = groupByParent(categories);
  const moveNeedle = moveQuery.trim().toLowerCase();
  const moveOptions = flattenCategories(grouped).filter(
    (option) => option.id !== moveSource?.id && option.label.toLowerCase().includes(moveNeedle)
  );

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <ThemedText type="title" style={styles.title}>
            Luokat
          </ThemedText>

          <InlineCategoryForm
            value={newCategoryName}
            onChangeText={setNewCategoryName}
            onSubmit={handleAddCategory}
            placeholder="Uuden luokan nimi"
          />

          {errorMessage !== '' && (
            <ThemedText type="small" style={styles.centerText}>
              {errorMessage}
            </ThemedText>
          )}
        </View>

        {isLoading ? (
          <ActivityIndicator />
        ) : (
          <FlatList
            data={grouped}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                Ei vielä luokkia. Lisää ensimmäinen yllä.
              </ThemedText>
            }
            renderItem={({ item }) => (
              <ThemedView type="backgroundElement" style={styles.categoryCard}>
                <CategoryRow
                  category={item}
                  isSubcategory={false}
                  isEditing={editingId === item.id}
                  editingName={editingName}
                  onChangeEditingName={setEditingName}
                  onStartEdit={() => startEditing(item.id, item.name)}
                  onSaveEdit={saveEditing}
                  onCancelEdit={cancelEditing}
                  onMove={() => openMovePicker(item.id, item.name)}
                  onDelete={() => confirmDelete(item.id, item.name, item.children.length)}
                />

                {item.children.map((child) => (
                  <CategoryRow
                    key={child.id}
                    category={child}
                    isSubcategory
                    isEditing={editingId === child.id}
                    editingName={editingName}
                    onChangeEditingName={setEditingName}
                    onStartEdit={() => startEditing(child.id, child.name)}
                    onSaveEdit={saveEditing}
                    onCancelEdit={cancelEditing}
                    onMove={() => openMovePicker(child.id, child.name)}
                    onDelete={() => confirmDelete(child.id, child.name, 0)}
                  />
                ))}

                {subcategoryParentId === item.id ? (
                  <InlineCategoryForm
                    value={newSubcategoryName}
                    onChangeText={setNewSubcategoryName}
                    onSubmit={() => handleAddSubcategory(item.id)}
                    placeholder="Alaluokan nimi"
                    autoFocus
                  />
                ) : (
                  <Pressable onPress={() => setSubcategoryParentId(item.id)}>
                    <ThemedText type="linkPrimary">+ Lisää alaluokka</ThemedText>
                  </Pressable>
                )}
              </ThemedView>
            )}
          />
        )}
      </SafeAreaView>

      <Modal
        visible={moveSource !== null}
        animationType="slide"
        transparent
        onRequestClose={closeMovePicker}>
        <Pressable style={styles.moveBackdrop} onPress={closeMovePicker} />
        <ThemedView type="backgroundElement" style={styles.moveSheet}>
          <ThemedText type="smallBold">
            Siirrä luokan &quot;{moveSource?.name}&quot; sisältö luokkaan
          </ThemedText>
          <TextInput
            style={[TextFieldStyle, inputColors(theme)]}
            placeholder="Etsi kohdeluokka…"
            placeholderTextColor="#8A8A8E"
            value={moveQuery}
            onChangeText={setMoveQuery}
            autoFocus
          />
          <FlatList
            data={moveOptions}
            keyExtractor={(option) => option.id}
            style={styles.moveList}
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary">
                Ei muita luokkia.
              </ThemedText>
            }
            renderItem={({ item: option }) => (
              <Pressable
                onPress={() => confirmMove(option.id, option.label)}
                style={styles.moveOptionRow}>
                <ThemedText type="small">{option.label}</ThemedText>
              </Pressable>
            )}
          />
          <Pressable onPress={closeMovePicker} style={styles.closeButton}>
            <ThemedText type="smallBold">Peruuta</ThemedText>
          </Pressable>
        </ThemedView>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  // See listContent below for why this (and not safeArea) carries the
  // centering - this is the part above the scrolling list.
  header: {
    gap: Spacing.three,
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
  },
  title: {
    textAlign: 'center',
    marginTop: WebTabBarClearance,
  },
  centerText: {
    textAlign: 'center',
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  input: {
    flex: 1,
  },
  addButton: {
    backgroundColor: '#208AEF',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    justifyContent: 'center',
    borderRadius: Spacing.two,
  },
  addButtonText: {
    color: '#ffffff',
  },
  // Full width (not centered) so the FlatList measures its web scrollbar
  // against the real viewport edge; alignSelf/maxWidth below centers the
  // rendered rows within that full-width scroll area instead.
  listContent: {
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.three,
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
  },
  categoryCard: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  subcategoryRow: {
    paddingLeft: Spacing.three,
  },
  categoryRowName: {
    flex: 1,
  },
  moveBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  moveSheet: {
    maxHeight: '70%',
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  moveList: {
    flexGrow: 0,
  },
  moveOptionRow: {
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#8A8A8E',
  },
  closeButton: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
  },
});
