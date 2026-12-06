import { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArchiveCategoryModal } from '@/components/categories/archive-category-modal';
import { ArchivedCategoriesSection } from '@/components/categories/archived-categories-section';
import { CategoryCard, InlineCategoryForm } from '@/components/categories/category-row';
import { PendingInviteBanner } from '@/components/categories/pending-invite-banner';
import { ShareCategoryModal } from '@/components/categories/share-category-modal';
import { ListSkeleton } from '@/components/list-skeleton';
import { StatusMessage } from '@/components/status-message';
import { ThemedRefreshControl } from '@/components/themed-refresh-control';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, PageGutter, PageMaxWidth, Spacing } from '@/constants/theme';
import { useOwnerNames } from '@/hooks/use-owner-names';
import { useAuth } from '@/hooks/use-auth';
import { useCategorySharing } from '@/hooks/use-category-sharing';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { useWideLayout } from '@/hooks/use-wide-layout';
import { alert } from '@/lib/alert';
import { respondToInvite } from '@/lib/category-invites';
import {
  decorateWithOwnerNames,
  createCategory,
  fetchCategories,
  removeCategory,
  renameCategory,
  groupByParent,
  isCategoryArchived,
  unarchiveCategory,
  type Category,
} from '@/lib/categories';

export default function CategoriesScreen() {
  const { session } = useAuth();
  const wide = useWideLayout();

  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [newCategoryName, setNewCategoryName] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const sharing = useCategorySharing();

  const [shareCategory, setShareCategory] = useState<Category | null>(null);
  const [archiveCategoryTarget, setArchiveCategoryTarget] = useState<Category | null>(null);

  const ownerNames = useOwnerNames(categories, session?.user.id);

  // The full pääluokka/alaluokka tree, reused for the main list, the
  // "sharing this also shares its subcategories" warning, and the
  // pending-invite name lookup below - rebuilding it more than once per
  // render would just redo the same grouping work. Names are decorated
  // with each category's owner first, so every consumer just reading
  // `.name` (including category-expenses' header, reached via its
  // categoryId/categoryName route params below) shows the disambiguated
  // version automatically.
  const groupedAll = useMemo(() => {
    const displayCategories = session
      ? decorateWithOwnerNames(categories, session.user.id, ownerNames)
      : categories;
    return groupByParent(displayCategories);
  }, [categories, session, ownerNames]);

  function applyCategories({ data, error }: Awaited<ReturnType<typeof fetchCategories>>) {
    if (error) setErrorMessage(error);
    else setCategories(data);
    setIsLoading(false);
  }

  async function reloadCategories() {
    setIsLoading(true);
    applyCategories(await fetchCategories());
  }

  useEffect(() => {
    fetchCategories().then(applyCategories);
  }, []);

  // Pull-to-refresh keeps the list on screen while it reloads.
  const pullToRefresh = usePullToRefresh(async () => {
    const [result] = await Promise.all([fetchCategories(), sharing.reload()]);
    applyCategories(result);
  });

  async function handleAddCategory() {
    const name = newCategoryName.trim();
    if (!name || !session) return;

    const error = await createCategory(session.user.id, name, null);
    if (error) {
      setErrorMessage(error);
      return;
    }
    setNewCategoryName('');
    reloadCategories();
  }

  async function handleAddSubcategory(parentId: string, name: string): Promise<boolean> {
    if (!session) return false;
    const error = await createCategory(session.user.id, name, parentId);
    if (error) {
      setErrorMessage(error);
      return false;
    }
    reloadCategories();
    return true;
  }

  function startEditing(category: Category) {
    setEditingId(category.id);
    setEditingName(category.name);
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

    const editing = categories.find((category) => category.id === editingId);
    const error = await renameCategory({ id: editingId, parent_id: editing?.parent_id ?? null }, name);
    if (error) {
      setErrorMessage(error);
      return;
    }
    cancelEditing();
    reloadCategories();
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
    const error = await removeCategory(id);
    if (error) {
      setErrorMessage(error);
      return;
    }
    reloadCategories();
  }

  function confirmUnarchive(category: Category) {
    alert('Palauta luokka', `Palautetaanko luokka "${category.name}" käyttöön?`, [
      { text: 'Peruuta', style: 'cancel' },
      {
        text: 'Palauta',
        onPress: async () => {
          const error = await unarchiveCategory(category.id);
          if (error) setErrorMessage(error);
          else reloadCategories();
        },
      },
    ]);
  }

  async function respondToPendingInvite(inviteId: string, accept: boolean) {
    if (!session) return;
    const error = await respondToInvite(inviteId, session.user.id, accept);
    if (error) {
      setErrorMessage(error);
      return;
    }
    reloadCategories();
    sharing.reload();
  }

  // A still-pending invite makes the category row readable (so the banner
  // below can name it, via migration 010's RLS policy), but it shouldn't
  // appear as a normal row in the list until actually accepted. An archived
  // top-level category is excluded the same way - its own section below
  // handles it instead.
  const pendingCategoryIds = useMemo(
    () => new Set(sharing.pendingInvitesForMe.map((invite) => invite.category_id)),
    [sharing.pendingInvitesForMe]
  );
  const grouped = useMemo(
    () =>
      groupedAll
        .filter((category) => !pendingCategoryIds.has(category.id) && !isCategoryArchived(category))
        .map((category) => ({
          ...category,
          children: category.children.filter((child) => !isCategoryArchived(child)),
        })),
    [groupedAll, pendingCategoryIds]
  );
  const pendingInviteCategoryNames = useMemo(
    () =>
      new Map(
        categories
          .filter((category) => pendingCategoryIds.has(category.id))
          .map((category) => [category.id, category.name])
      ),
    [categories, pendingCategoryIds]
  );

  // Only my own - an invited (non-owner) member has no RLS access to
  // unarchive someone else's category, so there's nothing to show them.
  const archivedCategories = useMemo(
    () =>
      categories
        .filter((category) => category.user_id === session?.user.id && isCategoryArchived(category))
        .sort((a, b) => (b.archived_at ?? '').localeCompare(a.archived_at ?? '')),
    [categories, session]
  );

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <ThemedText type="title">Luokat</ThemedText>

          {sharing.pendingInvitesForMe.map((invite) => (
            <PendingInviteBanner
              key={invite.id}
              inviterName={sharing.inviterNames.get(invite.inviter_id)}
              categoryName={pendingInviteCategoryNames.get(invite.category_id)}
              onRespond={(accept) => respondToPendingInvite(invite.id, accept)}
            />
          ))}

          <InlineCategoryForm
            value={newCategoryName}
            onChangeText={setNewCategoryName}
            onSubmit={handleAddCategory}
            placeholder="Uuden luokan nimi"
          />

          <StatusMessage message={errorMessage} style={styles.centerText} />
        </View>

        {isLoading ? (
          <View style={styles.listContent}>
            <ListSkeleton />
          </View>
        ) : (
          <FlatList
            // numColumns can't change on a mounted list, so the key remounts
            // it when the layout switches between one and two columns.
            key={wide ? 'grid' : 'list'}
            numColumns={wide ? 2 : 1}
            columnWrapperStyle={wide ? styles.gridRow : undefined}
            data={grouped}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            refreshControl={<ThemedRefreshControl {...pullToRefresh} />}
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                Ei vielä luokkia. Lisää ensimmäinen yllä.
              </ThemedText>
            }
            renderItem={({ item }) => (
              <CategoryCard
                category={item}
                isOwner={item.user_id === session?.user.id}
                isShared={sharing.sharedCategoryIds.has(item.id)}
                sharedWithNames={sharing.sharedWith.get(item.id)}
                editingId={editingId}
                editingName={editingName}
                onChangeEditingName={setEditingName}
                onStartEdit={startEditing}
                onSaveEdit={saveEditing}
                onCancelEdit={cancelEditing}
                onArchive={setArchiveCategoryTarget}
                onDelete={(category, subcategoryCount) => confirmDelete(category.id, category.name, subcategoryCount)}
                onShare={setShareCategory}
                onAddSubcategory={(name) => handleAddSubcategory(item.id, name)}
                wide={wide}
              />
            )}
            ListFooterComponent={
              <ArchivedCategoriesSection
                archived={archivedCategories}
                allCategories={categories}
                onUnarchive={confirmUnarchive}
              />
            }
          />
        )}
      </SafeAreaView>

      {session && (
        <ShareCategoryModal
          key={`share-${shareCategory?.id ?? 'none'}`}
          category={shareCategory}
          subcategoryNames={
            groupedAll.find((category) => category.id === shareCategory?.id)?.children.map((c) => c.name) ?? []
          }
          userId={session.user.id}
          onClose={() => setShareCategory(null)}
          onInvitesChanged={sharing.reload}
        />
      )}

      <ArchiveCategoryModal
        key={`archive-${archiveCategoryTarget?.id ?? 'none'}`}
        category={archiveCategoryTarget}
        onClose={() => setArchiveCategoryTarget(null)}
        onArchived={() => {
          setArchiveCategoryTarget(null);
          reloadCategories();
        }}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  // See listContent below for why this (and not safeArea) carries the
  // centering - this is the part above the scrolling list.
  header: {
    gap: Spacing.three,
    alignSelf: 'center',
    maxWidth: PageMaxWidth + 2 * PageGutter,
    width: '100%',
    paddingHorizontal: PageGutter,
  },
  centerText: {
    textAlign: 'center',
  },
  // Full width (not centered) so the FlatList measures its web scrollbar
  // against the real viewport edge; alignSelf/maxWidth below centers the
  // rendered rows within that full-width scroll area instead.
  listContent: {
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.three,
    alignSelf: 'center',
    maxWidth: PageMaxWidth + 2 * PageGutter,
    width: '100%',
    paddingHorizontal: PageGutter,
  },
  gridRow: {
    gap: Spacing.three,
    alignItems: 'flex-start',
  },
});
