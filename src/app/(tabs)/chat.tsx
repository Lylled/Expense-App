import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionConfirmCard } from '@/components/chat/action-confirm-card';
import { ChartView } from '@/components/chat/chart-view';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  MaxContentWidth,
  PillButtonDisabledStyle,
  PillButtonStyle,
  Spacing,
  TextFieldStyle,
  WebTabBarClearance,
  inputColors,
} from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { setBudget } from '@/lib/budgets';
import { categoryDisplayName, fetchCategories, foreignOwnerIds, type Category } from '@/lib/categories';
import {
  sendChatMessage,
  type ChartSpec,
  type ChatMessage as ApiChatMessage,
  type ProposedBudget,
  type ProposedExpense,
} from '@/lib/chat-assistant';
import { addExpense, formatAmount, isoDateToFinnish, todayAsIsoDate } from '@/lib/expenses';
import { fetchDisplayNames } from '@/lib/profile';

// A chat message as shown on screen - chart/proposedExpense/proposedBudget
// only ever come from the assistant's latest reply (the edge function
// doesn't store them, so they're attached to the message that introduced
// them rather than re-sent on every turn).
type DisplayMessage = {
  role: 'user' | 'assistant';
  content: string;
  chart?: ChartSpec | null;
  proposedExpense?: ProposedExpense | null;
  proposedBudget?: ProposedBudget | null;
};

const WELCOME_MESSAGE: DisplayMessage = {
  role: 'assistant',
  content:
    'Hei, olen henkilökohtainen talousassistenttisi Kari! Voit kysyä minulta apua sovelluksen käyttöön tai talouden suunnitteluun. Voin esimerkiksi näyttää yhteenvetoja eri kuluista sekä auttaa budjettien teossa.',
};

export default function ChatScreen() {
  const theme = useTheme();
  const { session } = useAuth();
  const scrollRef = useRef<ScrollView>(null);

  const [messages, setMessages] = useState<DisplayMessage[]>([WELCOME_MESSAGE]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [categoriesById, setCategoriesById] = useState<Map<string, Category>>(new Map());
  const [ownerNames, setOwnerNames] = useState<Map<string, string>>(new Map());

  // Loaded once, purely to turn a categoryId back into a readable name
  // (incl. "(owner)" for a shared category) in a proposal card - the chat
  // itself never writes anything here.
  useEffect(() => {
    if (!session) return;
    fetchCategories().then(async ({ data }) => {
      setCategoriesById(new Map(data.map((category) => [category.id, category])));
      setOwnerNames(await fetchDisplayNames(foreignOwnerIds(data, session.user.id)));
    });
  }, [session]);

  function categoryLabel(categoryId: string): string {
    const category = categoriesById.get(categoryId);
    if (!category || !session) return 'tuntematon luokka';
    return categoryDisplayName(category, session.user.id, ownerNames);
  }

  async function handleSend() {
    const text = inputText.trim();
    if (!text || isSending || !session) return;

    const nextMessages: DisplayMessage[] = [...messages, { role: 'user', content: text }];
    setMessages(nextMessages);
    setInputText('');
    setIsSending(true);
    setErrorMessage('');

    const apiMessages: ApiChatMessage[] = nextMessages.map((message) => ({
      role: message.role,
      content: message.content,
    }));
    const { data, error } = await sendChatMessage(apiMessages);
    setIsSending(false);

    if (error || !data) {
      setErrorMessage(error ?? 'Avustajaan ei saatu yhteyttä.');
      return;
    }
    setMessages((current) => [
      ...current,
      {
        role: 'assistant',
        content: data.reply,
        chart: data.chart,
        proposedExpense: data.proposedExpense,
        proposedBudget: data.proposedBudget,
      },
    ]);
  }

  async function handleConfirmExpense(proposal: ProposedExpense): Promise<string | null> {
    if (!session) return 'Ei kirjautunut sisään.';
    return addExpense(session.user.id, proposal.categoryId, proposal.amount, {
      description: proposal.description,
      expenseDate: proposal.expenseDate,
    });
  }

  async function handleConfirmBudget(proposal: ProposedBudget): Promise<string | null> {
    if (!session) return 'Ei kirjautunut sisään.';
    return setBudget(session.user.id, proposal.categoryId, proposal.periodKind, proposal.amount);
  }

  function describeExpenseProposal(proposal: ProposedExpense): string {
    const date = proposal.expenseDate ?? todayAsIsoDate();
    const parts = [
      `Lisätään meno: ${formatAmount(proposal.amount)}`,
      `luokkaan "${categoryLabel(proposal.categoryId)}"`,
      isoDateToFinnish(date),
    ];
    if (proposal.description) parts.push(`– ${proposal.description}`);
    return parts.join(' · ');
  }

  function describeBudgetProposal(proposal: ProposedBudget): string {
    const periodLabel = proposal.periodKind === 'month' ? '/ kk' : '/ koko aika';
    const target = proposal.categoryId ? categoryLabel(proposal.categoryId) : 'Koko talous';
    return `Asetetaan budjetti: ${formatAmount(proposal.amount)} ${periodLabel} · ${target}`;
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          style={styles.keyboardAvoiding}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ThemedText type="title" style={styles.title}>
            Avustaja
          </ThemedText>

          <ScrollView
            ref={scrollRef}
            style={styles.messageList}
            contentContainerStyle={styles.messageListContent}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
            {messages.map((message, index) => (
              <View
                key={index}
                style={[styles.bubbleRow, message.role === 'user' && styles.bubbleRowUser]}>
                <ThemedView
                  type={message.role === 'user' ? 'primarySoft' : 'surface'}
                  style={styles.bubble}>
                  <ThemedText type="small">{message.content}</ThemedText>
                </ThemedView>

                {message.chart && (
                  <View style={styles.extraCard}>
                    <ChartView spec={message.chart} textColor={theme.text} secondaryTextColor={theme.textSecondary} />
                  </View>
                )}
                {message.proposedExpense && (
                  <View style={styles.extraCard}>
                    <ActionConfirmCard
                      description={describeExpenseProposal(message.proposedExpense)}
                      onConfirm={() => handleConfirmExpense(message.proposedExpense!)}
                    />
                  </View>
                )}
                {message.proposedBudget && (
                  <View style={styles.extraCard}>
                    <ActionConfirmCard
                      description={describeBudgetProposal(message.proposedBudget)}
                      onConfirm={() => handleConfirmBudget(message.proposedBudget!)}
                    />
                  </View>
                )}
              </View>
            ))}
            {isSending && (
              <View style={styles.bubbleRow}>
                <ThemedView type="surface" style={styles.bubble}>
                  <ActivityIndicator color={theme.textSecondary} />
                </ThemedView>
              </View>
            )}
          </ScrollView>

          {!!errorMessage && (
            <ThemedText type="small" style={styles.error}>
              {errorMessage}
            </ThemedText>
          )}

          <View style={styles.inputRow}>
            <TextInput
              style={[TextFieldStyle, inputColors(theme), styles.input]}
              value={inputText}
              onChangeText={setInputText}
              placeholder="Kysy sovelluksen käytöstä tai kuluistasi..."
              placeholderTextColor={theme.textSecondary}
              multiline
            />
            <Pressable
              style={[
                styles.sendButton,
                { backgroundColor: theme.primary },
                (!inputText.trim() || isSending) && styles.sendButtonDisabled,
              ]}
              disabled={!inputText.trim() || isSending}
              onPress={handleSend}>
              <ThemedText type="smallBold" themeColor="onPrimary">
                Lähetä
              </ThemedText>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  keyboardAvoiding: {
    flex: 1,
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
  },
  title: {
    textAlign: 'center',
    marginTop: WebTabBarClearance,
  },
  messageList: { flex: 1 },
  messageListContent: {
    gap: Spacing.two,
    paddingVertical: Spacing.three,
  },
  bubbleRow: {
    gap: Spacing.two,
    alignItems: 'flex-start',
  },
  bubbleRowUser: {
    alignItems: 'flex-end',
  },
  bubble: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    maxWidth: '85%',
  },
  extraCard: {
    width: '100%',
  },
  error: {
    paddingVertical: Spacing.one,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
  },
  input: {
    flex: 1,
    maxHeight: 120,
  },
  sendButton: {
    ...PillButtonStyle,
    paddingHorizontal: Spacing.four,
    justifyContent: 'center',
  },
  sendButtonDisabled: PillButtonDisabledStyle,
});
