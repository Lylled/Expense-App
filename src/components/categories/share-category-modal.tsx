import { useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { sheetStyles } from '@/components/categories/sheet.styles';
import { StatusMessage } from '@/components/status-message';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { alert } from '@/lib/alert';
import {
  fetchInvitesForCategory,
  inviteToCategory,
  normalizeInviteEmail,
  revokeInvite,
  type CategoryInvite,
} from '@/lib/category-invites';
import type { Category } from '@/lib/categories';

const STATUS_LABELS: Record<CategoryInvite['status'], string> = {
  accepted: 'Hyväksynyt',
  declined: 'Hylkäsi',
  pending: 'Odottaa vastausta',
};

type ShareCategoryModalProps = {
  // Null keeps the sheet closed. Give the component a `key` of the
  // category's id so its state starts fresh for every category.
  category: Category | null;
  subcategoryNames: string[];
  userId: string;
  onClose: () => void;
  // An invite was sent or revoked - the screen's "shared with" captions
  // need refreshing.
  onInvitesChanged: () => void;
};

/** Luokat's share sheet: who a category is shared with, inviting someone by
 * email, and revoking an invite. */
export function ShareCategoryModal({
  category,
  subcategoryNames,
  userId,
  onClose,
  onInvitesChanged,
}: ShareCategoryModalProps) {
  const theme = useTheme();
  const [invites, setInvites] = useState<CategoryInvite[]>([]);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  function applyInvites({ data, error }: Awaited<ReturnType<typeof fetchInvitesForCategory>>) {
    if (error) setMessage(error);
    else setInvites(data);
  }

  async function loadInvites() {
    if (!category) return;
    applyInvites(await fetchInvitesForCategory(category.id));
  }

  useEffect(() => {
    if (!category) return;
    fetchInvitesForCategory(category.id).then(applyInvites);
  }, [category]);

  async function sendInvite() {
    if (!category) return;
    const normalized = normalizeInviteEmail(email);
    if (!normalized) {
      setMessage('Anna kelvollinen sähköpostiosoite.');
      return;
    }

    const { dbError, mailError } = await inviteToCategory(category.id, userId, normalized);
    if (dbError) {
      setMessage(dbError);
      return;
    }
    setEmail('');
    setMessage(
      mailError
        ? `Kutsu tallennettu, mutta sähköpostin lähetys epäonnistui: ${mailError}`
        : `Kutsu lähetetty osoitteeseen ${normalized}.`
    );
    loadInvites();
    onInvitesChanged();
  }

  function confirmRevokeInvite(invite: CategoryInvite) {
    alert('Poista kutsu', `Poistetaanko kutsu osoitteelle ${invite.invited_email}?`, [
      { text: 'Peruuta', style: 'cancel' },
      {
        text: 'Poista',
        style: 'destructive',
        onPress: async () => {
          const error = await revokeInvite(invite.id);
          if (error) {
            setMessage(error);
            return;
          }
          loadInvites();
          onInvitesChanged();
        },
      },
    ]);
  }

  return (
    <Modal visible={category !== null} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={sheetStyles.keyboardAvoiding}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable accessibilityRole="button" style={sheetStyles.backdrop} onPress={onClose} />
        <ThemedView type="surface" style={sheetStyles.sheet}>
          <ThemedText type="smallBold">Jaa luokka &quot;{category?.name}&quot;</ThemedText>

          {subcategoryNames.length > 0 && (
            <ThemedView type="backgroundSelected" style={styles.warning}>
              <ThemedText type="small">
                Jakaminen koskee myös alaluokkia: {subcategoryNames.join(', ')}.
              </ThemedText>
            </ThemedView>
          )}

          <FlatList
            data={invites}
            keyExtractor={(invite) => invite.id}
            style={styles.list}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary">
                Ei vielä jaettu kenellekään.
              </ThemedText>
            }
            renderItem={({ item: invite }) => (
              <View style={[styles.inviteRow, { borderBottomColor: theme.border }]}>
                <View style={styles.inviteInfo}>
                  <ThemedText type="small">{invite.invited_email}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {STATUS_LABELS[invite.status]}
                  </ThemedText>
                </View>
                <Pressable accessibilityRole="button" onPress={() => confirmRevokeInvite(invite)}>
                  <ThemedText type="small">Poista</ThemedText>
                </Pressable>
              </View>
            )}
          />

          <View style={sheetStyles.addRow}>
            <TextInput
              accessibilityLabel="Sähköposti"
              style={[TextFieldStyle, inputColors(theme), sheetStyles.input]}
              placeholder="Sähköposti"
              placeholderTextColor={theme.textTertiary}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={sendInvite}
            />
            <Button label="Kutsu" size="compact" onPress={sendInvite} />
          </View>

          <StatusMessage message={message} />

          <Pressable accessibilityRole="button" onPress={onClose} style={sheetStyles.closeButton}>
            <ThemedText type="smallBold">Sulje</ThemedText>
          </Pressable>
        </ThemedView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  warning: {
    borderRadius: Spacing.two,
    padding: Spacing.three,
  },
  list: {
    flexGrow: 0,
  },
  inviteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  inviteInfo: {
    flex: 1,
  },
});
