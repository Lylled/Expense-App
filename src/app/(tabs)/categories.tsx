import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CategoryActionMenu } from '@/components/category-action-menu';
import { DatePickerModal } from '@/components/date-picker-modal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import {
  BottomTabInset,
  PageGutter,
  PageMaxWidth,
  Spacing,
  TextFieldStyle,
  inputColors,
} from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { useWideLayout } from '@/hooks/use-wide-layout';
import { alert } from '@/lib/alert';
import {
  fetchInvitesForCategory,
  fetchMyAcceptedInvites,
  fetchMyPendingInvites,
  inviteToCategory,
  normalizeInviteEmail,
  respondToInvite,
  revokeInvite,
  type CategoryInvite,
} from '@/lib/category-invites';
import {
  archiveCategory,
  decorateWithOwnerNames,
  describeCategoryError,
  foreignOwnerIds,
  groupByParent,
  isCategoryArchived,
  unarchiveCategory,
  type Category,
} from '@/lib/categories';
import { isoDateToFinnish, todayAsIsoDate } from '@/lib/expenses';
import { fetchDisplayNames } from '@/lib/profile';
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
        placeholderTextColor={theme.textTertiary}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        autoFocus={autoFocus}
      />
      <Button label={submitLabel} size="compact" onPress={onSubmit} />
      {onCancel && (
        <Pressable accessibilityRole="button" onPress={onCancel}>
          <ThemedText type="small">Peruuta</ThemedText>
        </Pressable>
      )}
    </View>
  );
}

// Keeps the caption to one line regardless of how many people a category
// is shared with - past two names it switches to a "+N" count instead of
// letting the list keep growing sideways.
function formatSharedWith(names: string[]): string {
  if (names.length <= 2) return names.join(', ');
  return `${names.slice(0, 2).join(', ')} +${names.length - 2}`;
}

// For the archived section, which doesn't group by parent (an archived
// subcategory's own parent might still be active, so it has no top-level
// entry to render under there) - looks the parent up by id instead, from
// the full unfiltered list, regardless of the parent's own archived state.
function archivedRowLabel(category: Category, allCategories: Category[]): string {
  if (!category.parent_id) return category.name;
  const parent = allCategories.find((c) => c.id === category.parent_id);
  return parent ? `${parent.name} › ${category.name}` : category.name;
}

type CategoryRowProps = {
  category: Category;
  isSubcategory: boolean;
  isShared: boolean;
  isOwner: boolean;
  isEditing: boolean;
  editingName: string;
  onChangeEditingName: (name: string) => void;
  onStartEdit: () => void;
  onArchive: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDelete: () => void;
  onShare?: () => void;
  // Only set on the top-level row (not repeated for every subcategory) -
  // who this owner has shared the category with, so that's visible without
  // opening the share sheet just to check.
  sharedWithNames?: string[];
};

function CategoryRow({
  category,
  isSubcategory,
  isShared,
  isOwner,
  isEditing,
  editingName,
  onChangeEditingName,
  onStartEdit,
  onArchive,
  onSaveEdit,
  onCancelEdit,
  onDelete,
  onShare,
  sharedWithNames,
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
        accessibilityRole="button"
        style={styles.categoryRowName}
        onPress={() =>
          router.push({
            pathname: '/category-expenses',
            params: { categoryId: category.id, categoryName: category.name },
          })
        }>
        <View style={styles.nameRow}>
          {isShared && <Icon name="group" size={16} color="textSecondary" />}
          <ThemedText
            type={isSubcategory ? 'small' : 'smallBold'}
            accessibilityLabel={isShared ? `${category.name}, jaettu luokka` : undefined}>
            {category.name}
          </ThemedText>
        </View>
        {sharedWithNames && sharedWithNames.length > 0 && (
          <ThemedText type="small" themeColor="textSecondary">
            Jaettu: {formatSharedWith(sharedWithNames)}
          </ThemedText>
        )}
      </Pressable>
      {isOwner && (
        <>
          {onShare && (
            <IconButton
              icon="personAdd"
              onPress={onShare}
              accessibilityLabel={`Jaa luokka: ${category.name}`}
            />
          )}
          <CategoryActionMenu
            label={category.name}
            onEdit={onStartEdit}
            onArchive={onArchive}
            onDelete={onDelete}
          />
        </>
      )}
    </View>
  );
}

export default function CategoriesScreen() {
  const { session } = useAuth();
  const theme = useTheme();
  const wide = useWideLayout();

  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [newCategoryName, setNewCategoryName] = useState('');
  const [subcategoryParentId, setSubcategoryParentId] = useState<string | null>(null);
  const [newSubcategoryName, setNewSubcategoryName] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  // Accepted invites (either side) tell us which top-level categories carry
  // the shared badge; pending ones addressed to my own email are the
  // accept/decline banner. inviterNames is only needed for that banner.
  const [sharedCategoryIds, setSharedCategoryIds] = useState<Set<string>>(new Set());
  const [pendingInvitesForMe, setPendingInvitesForMe] = useState<CategoryInvite[]>([]);
  const [inviterNames, setInviterNames] = useState<Map<string, string>>(new Map());

  // For a category I own and have shared, who it's shared with - shown
  // directly under the category name instead of only behind "👥+", which
  // isn't an obvious place to look to see who already has access.
  const [sharedWithByCategory, setSharedWithByCategory] = useState<Map<string, string[]>>(new Map());

  // Display names of everyone who owns a category shown here other than
  // the caller - a shared category can otherwise have the exact same name
  // as one the caller already had themselves (e.g. each has their own
  // "Koti"), with nothing to tell the two apart in this list or in any
  // category picker elsewhere in the app.
  const [ownerNames, setOwnerNames] = useState<Map<string, string>>(new Map());

  const [shareCategory, setShareCategory] = useState<Category | null>(null);
  const [shareInvites, setShareInvites] = useState<CategoryInvite[]>([]);
  const [shareEmail, setShareEmail] = useState('');
  const [shareMessage, setShareMessage] = useState('');

  const [archiveCategoryTarget, setArchiveCategoryTarget] = useState<Category | null>(null);
  const [archiveFromDate, setArchiveFromDate] = useState(todayAsIsoDate());
  const [isArchiveDatePickerOpen, setIsArchiveDatePickerOpen] = useState(false);
  const [archiveMessage, setArchiveMessage] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    if (!session) return;
    const ownerIds = foreignOwnerIds(categories, session.user.id);
    if (ownerIds.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOwnerNames(new Map());
      return;
    }
    fetchDisplayNames(ownerIds).then(setOwnerNames);
  }, [categories, session]);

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

  const fetchSharingInfo = useCallback(async () => {
    if (!session) return;

    const [{ data: accepted }, { data: pending }] = await Promise.all([
      fetchMyAcceptedInvites(),
      fetchMyPendingInvites(),
    ]);

    setSharedCategoryIds(new Set(accepted.map((invite) => invite.category_id)));

    // Only invites I sent myself - an invited (non-owner) member can't see
    // their fellow invitees' rows under RLS, so this is owner-only info.
    const ownedAccepted = accepted.filter((invite) => invite.inviter_id === session.user.id);
    const memberIds = ownedAccepted
      .map((invite) => invite.invited_user_id)
      .filter((id): id is string => id !== null);
    const mine = pending.filter((invite) => invite.invited_email === session.user.email);

    const [memberNames, inviterNames] = await Promise.all([
      fetchDisplayNames(memberIds),
      fetchDisplayNames(mine.map((invite) => invite.inviter_id)),
    ]);

    const sharedWith = new Map<string, string[]>();
    for (const invite of ownedAccepted) {
      const name = (invite.invited_user_id && memberNames.get(invite.invited_user_id)) || invite.invited_email;
      sharedWith.set(invite.category_id, [...(sharedWith.get(invite.category_id) ?? []), name]);
    }
    setSharedWithByCategory(sharedWith);
    setPendingInvitesForMe(mine);
    setInviterNames(inviterNames);
  }, [session]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchCategories();
    fetchSharingInfo();
  }, [fetchSharingInfo]);

  async function handleAddCategory() {
    const name = newCategoryName.trim();
    if (!name || !session) return;

    const { error } = await supabase
      .from('categories')
      .insert({ name, user_id: session.user.id, parent_id: null });

    if (error) {
      setErrorMessage(describeCategoryError(error, false));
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
      setErrorMessage(describeCategoryError(error, true));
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
      const isSubcategory = categories.find((c) => c.id === editingId)?.parent_id !== null;
      setErrorMessage(describeCategoryError(error, isSubcategory));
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

  function openArchiveModal(category: Category) {
    setArchiveCategoryTarget(category);
    setArchiveFromDate(todayAsIsoDate());
    setArchiveMessage('');
  }

  function closeArchiveModal() {
    setArchiveCategoryTarget(null);
    setArchiveMessage('');
  }

  // archivedFrom null archives the whole history (mode 1); a date archives
  // only from that point on (mode 2) - see archiveCategory's own doc comment.
  async function handleArchive(archivedFrom: string | null) {
    if (!archiveCategoryTarget) return;
    const error = await archiveCategory(archiveCategoryTarget.id, archivedFrom);
    if (error) {
      setArchiveMessage(error);
      return;
    }
    closeArchiveModal();
    fetchCategories();
  }

  function confirmUnarchive(category: Category) {
    alert('Palauta luokka', `Palautetaanko luokka "${category.name}" käyttöön?`, [
      { text: 'Peruuta', style: 'cancel' },
      {
        text: 'Palauta',
        onPress: async () => {
          const error = await unarchiveCategory(category.id);
          if (error) setErrorMessage(error);
          else fetchCategories();
        },
      },
    ]);
  }

  async function openShareModal(category: Category) {
    setShareCategory(category);
    setShareEmail('');
    setShareMessage('');
    const { data, error } = await fetchInvitesForCategory(category.id);
    if (error) setShareMessage(error);
    else setShareInvites(data);
  }

  function closeShareModal() {
    setShareCategory(null);
    setShareInvites([]);
    setShareEmail('');
    setShareMessage('');
  }

  async function refreshShareModal() {
    if (!shareCategory) return;
    const { data, error } = await fetchInvitesForCategory(shareCategory.id);
    if (error) setShareMessage(error);
    else setShareInvites(data);
    fetchSharingInfo();
  }

  async function sendInvite() {
    if (!session || !shareCategory) return;
    const email = normalizeInviteEmail(shareEmail);
    if (!email) {
      setShareMessage('Anna kelvollinen sähköpostiosoite.');
      return;
    }

    const { dbError, mailError } = await inviteToCategory(shareCategory.id, session.user.id, email);
    if (dbError) {
      setShareMessage(dbError);
      return;
    }
    setShareEmail('');
    setShareMessage(
      mailError
        ? `Kutsu tallennettu, mutta sähköpostin lähetys epäonnistui: ${mailError}`
        : `Kutsu lähetetty osoitteeseen ${email}.`
    );
    refreshShareModal();
  }

  function confirmRevokeInvite(inviteId: string, email: string) {
    alert('Poista kutsu', `Poistetaanko kutsu osoitteelle ${email}?`, [
      { text: 'Peruuta', style: 'cancel' },
      {
        text: 'Poista',
        style: 'destructive',
        onPress: async () => {
          const error = await revokeInvite(inviteId);
          if (error) setShareMessage(error);
          else refreshShareModal();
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
    fetchCategories();
    fetchSharingInfo();
  }

  // A still-pending invite makes the category row readable (so the banner
  // below can name it, via migration 010's RLS policy), but it shouldn't
  // appear as a normal row in the list until actually accepted. An archived
  // top-level category is excluded the same way - its own section below
  // handles it instead.
  const pendingCategoryIds = useMemo(
    () => new Set(pendingInvitesForMe.map((invite) => invite.category_id)),
    [pendingInvitesForMe]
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

          {pendingInvitesForMe.map((invite) => (
            <ThemedView key={invite.id} type="backgroundSelected" style={styles.inviteBanner}>
              <ThemedText type="small">
                {inviterNames.get(invite.inviter_id) || 'Joku'} kutsui sinut jakamaan luokan &quot;
                {pendingInviteCategoryNames.get(invite.category_id) ?? '…'}&quot;.
              </ThemedText>
              <View style={styles.inviteBannerActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => respondToPendingInvite(invite.id, true)}>
                  <ThemedText type="linkPrimary">Hyväksy</ThemedText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => respondToPendingInvite(invite.id, false)}>
                  <ThemedText type="small">Hylkää</ThemedText>
                </Pressable>
              </View>
            </ThemedView>
          ))}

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
            // numColumns can't change on a mounted list, so the key remounts
            // it when the layout switches between one and two columns.
            key={wide ? 'grid' : 'list'}
            numColumns={wide ? 2 : 1}
            columnWrapperStyle={wide ? styles.gridRow : undefined}
            data={grouped}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                Ei vielä luokkia. Lisää ensimmäinen yllä.
              </ThemedText>
            }
            renderItem={({ item }) => {
              const isOwner = item.user_id === session?.user.id;
              const isShared = sharedCategoryIds.has(item.id);

              return (
                <ThemedView type="surface" style={[styles.categoryCard, wide && styles.gridCell]}>
                  <CategoryRow
                    category={item}
                    isSubcategory={false}
                    isShared={isShared}
                    isOwner={isOwner}
                    isEditing={editingId === item.id}
                    editingName={editingName}
                    onChangeEditingName={setEditingName}
                    onStartEdit={() => startEditing(item.id, item.name)}
                    onArchive={() => openArchiveModal(item)}
                    onSaveEdit={saveEditing}
                    onCancelEdit={cancelEditing}
                    onDelete={() => confirmDelete(item.id, item.name, item.children.length)}
                    onShare={() => openShareModal(item)}
                    sharedWithNames={sharedWithByCategory.get(item.id)}
                  />

                  {item.children.map((child) => (
                    <CategoryRow
                      key={child.id}
                      category={child}
                      isSubcategory
                      isShared={isShared}
                      isOwner={isOwner}
                      isEditing={editingId === child.id}
                      editingName={editingName}
                      onChangeEditingName={setEditingName}
                      onStartEdit={() => startEditing(child.id, child.name)}
                      onArchive={() => openArchiveModal(child)}
                      onSaveEdit={saveEditing}
                      onCancelEdit={cancelEditing}
                      onDelete={() => confirmDelete(child.id, child.name, 0)}
                    />
                  ))}

                  {isOwner &&
                    (subcategoryParentId === item.id ? (
                      <InlineCategoryForm
                        value={newSubcategoryName}
                        onChangeText={setNewSubcategoryName}
                        onSubmit={() => handleAddSubcategory(item.id)}
                        placeholder="Alaluokan nimi"
                        autoFocus
                      />
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setSubcategoryParentId(item.id)}
                        style={styles.addSubcategory}>
                        <Icon name="add" size={18} color="primary" />
                        <ThemedText type="linkPrimary">Lisää alaluokka</ThemedText>
                      </Pressable>
                    ))}
                </ThemedView>
              );
            }}
            ListFooterComponent={
              archivedCategories.length > 0 ? (
                <View style={styles.archivedSection}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showArchived }}
                    onPress={() => setShowArchived((current) => !current)}
                    style={styles.nameRow}>
                    <Icon name={showArchived ? 'chevronDown' : 'chevronRight'} size={18} color="primary" />
                    <ThemedText type="linkPrimary">
                      Arkistoidut luokat ({archivedCategories.length})
                    </ThemedText>
                  </Pressable>

                  {showArchived &&
                    archivedCategories.map((category) => (
                      <ThemedView key={category.id} type="surface" style={styles.categoryCard}>
                        <View style={styles.categoryRow}>
                          <View style={styles.categoryRowName}>
                            <ThemedText type="smallBold">
                              {archivedRowLabel(category, categories)}
                            </ThemedText>
                            <ThemedText type="small" themeColor="textSecondary">
                              {category.archived_from
                                ? `Arkistoitu ${isoDateToFinnish(category.archived_from)} alkaen`
                                : 'Arkistoitu kokonaan'}
                            </ThemedText>
                          </View>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => confirmUnarchive(category)}>
                            <ThemedText type="linkPrimary">Palauta</ThemedText>
                          </Pressable>
                        </View>
                      </ThemedView>
                    ))}
                </View>
              ) : null
            }
          />
        )}
      </SafeAreaView>

      <Modal
        visible={shareCategory !== null}
        animationType="slide"
        transparent
        onRequestClose={closeShareModal}>
        <KeyboardAvoidingView
          style={styles.shareKeyboardAvoiding}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable
            accessibilityRole="button"
            style={styles.shareBackdrop}
            onPress={closeShareModal}/>
          <ThemedView type="surface" style={styles.shareSheet}>
            <ThemedText type="smallBold">Jaa luokka &quot;{shareCategory?.name}&quot;</ThemedText>

            {shareCategory &&
              (() => {
                const children = groupedAll.find((c) => c.id === shareCategory.id)?.children ?? [];
                return children.length > 0 ? (
                  <ThemedView type="backgroundSelected" style={styles.shareWarning}>
                    <ThemedText type="small">
                      Jakaminen koskee myös alaluokkia: {children.map((c) => c.name).join(', ')}.
                    </ThemedText>
                  </ThemedView>
                ) : null;
              })()}

            <FlatList
              data={shareInvites}
              keyExtractor={(invite) => invite.id}
              style={styles.shareList}
              ListEmptyComponent={
                <ThemedText type="small" themeColor="textSecondary">
                  Ei vielä jaettu kenellekään.
                </ThemedText>
              }
              renderItem={({ item: invite }) => (
                <View style={[styles.shareInviteRow, { borderBottomColor: theme.border }]}>
                  <View style={styles.shareInviteInfo}>
                    <ThemedText type="small">{invite.invited_email}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {invite.status === 'accepted'
                        ? 'Hyväksynyt'
                        : invite.status === 'declined'
                          ? 'Hylkäsi'
                          : 'Odottaa vastausta'}
                    </ThemedText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => confirmRevokeInvite(invite.id, invite.invited_email)}>
                    <ThemedText type="small">Poista</ThemedText>
                  </Pressable>
                </View>
              )}
            />

            <View style={styles.addRow}>
              <TextInput
                style={[TextFieldStyle, inputColors(theme), styles.input]}
                placeholder="Sähköposti"
                placeholderTextColor={theme.textTertiary}
                autoCapitalize="none"
                keyboardType="email-address"
                value={shareEmail}
                onChangeText={setShareEmail}
                onSubmitEditing={sendInvite}
              />
              <Button label="Kutsu" size="compact" onPress={sendInvite} />
            </View>

            {shareMessage !== '' && <ThemedText type="small">{shareMessage}</ThemedText>}

            <Pressable
              accessibilityRole="button"
              onPress={closeShareModal}
              style={styles.closeButton}>
              <ThemedText type="smallBold">Sulje</ThemedText>
            </Pressable>
          </ThemedView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={archiveCategoryTarget !== null}
        animationType="slide"
        transparent
        onRequestClose={closeArchiveModal}>
        <Pressable
          accessibilityRole="button"
          style={styles.shareBackdrop}
          onPress={closeArchiveModal}/>
        <ThemedView type="surface" style={styles.shareSheet}>
          <ThemedText type="smallBold">Arkistoi luokka &quot;{archiveCategoryTarget?.name}&quot;</ThemedText>

          <Pressable
            accessibilityRole="button"
            onPress={() => handleArchive(null)}
            style={styles.archiveOption}>
            <ThemedText type="smallBold">Koko historia</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Luokka ja sen aiemmatkin menot katoavat kokonaan näkyvistä.
            </ThemedText>
          </Pressable>

          <View style={styles.archiveOption}>
            <ThemedText type="smallBold">Tietystä päivästä alkaen</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Luokka ja sen menot näkyvät yhä Koosteissa ennen tätä päivää, mutta ei enää sen jälkeen
              eikä uusille menoille.
            </ThemedText>
            <Pressable accessibilityRole="button" onPress={() => setIsArchiveDatePickerOpen(true)}>
              <View style={[TextFieldStyle, inputColors(theme)]}>
                <ThemedText type="small">{isoDateToFinnish(archiveFromDate)}</ThemedText>
              </View>
            </Pressable>
            <Button
              label="Arkistoi tästä päivästä alkaen"
              size="compact"
              onPress={() => handleArchive(archiveFromDate)}
            />
          </View>

          {archiveMessage !== '' && <ThemedText type="small">{archiveMessage}</ThemedText>}

          <Pressable
            accessibilityRole="button"
            onPress={closeArchiveModal}
            style={styles.closeButton}>
            <ThemedText type="smallBold">Peruuta</ThemedText>
          </Pressable>
        </ThemedView>
      </Modal>

      <DatePickerModal
        visible={isArchiveDatePickerOpen}
        value={archiveFromDate}
        onSelect={setArchiveFromDate}
        onClose={() => setIsArchiveDatePickerOpen(false)}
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
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  input: {
    flex: 1,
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
  gridCell: {
    flex: 1,
  },
  // Rows are already 44pt tall (their "..." buttons' touch target), so the
  // card adds no gap of its own between them.
  categoryCard: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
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
  addSubcategory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: 44,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  inviteBanner: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  inviteBannerActions: {
    flexDirection: 'row',
    gap: Spacing.four,
  },
  shareKeyboardAvoiding: {
    flex: 1,
  },
  shareBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  shareSheet: {
    maxHeight: '80%',
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  shareWarning: {
    borderRadius: Spacing.two,
    padding: Spacing.three,
  },
  shareList: {
    flexGrow: 0,
  },
  shareInviteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  shareInviteInfo: {
    flex: 1,
  },
  closeButton: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
  },
  archivedSection: {
    gap: Spacing.two,
    marginTop: Spacing.three,
  },
  archiveOption: {
    gap: Spacing.one,
  },
});
