import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ActionConfirmCard } from '@/components/chat/action-confirm-card';
import { ChartView } from '@/components/chat/chart-view';
import { StatusMessage } from '@/components/status-message';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  MaxContentWidth,
  Spacing,
  TextFieldStyle,
  inputColors,
} from '@/constants/theme';
import { useOwnerNames } from '@/hooks/use-owner-names';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { usePageColumn } from '@/hooks/use-page-column';
import { setBudget } from '@/lib/budgets';
import { categoryDisplayName, fetchCategories, type Category } from '@/lib/categories';
import {
  MAX_CHAT_MESSAGE_LENGTH,
  sendChatMessage,
  type ChartSpec,
  type ChatMessage as ApiChatMessage,
  type ProposedBudget,
  type ProposedExpense,
} from '@/lib/chat-assistant';
import { addExpense, formatAmount, isoDateToFinnish, todayAsIsoDate } from '@/lib/expenses';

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
  const pageColumn = usePageColumn();
  const theme = useTheme();
  const { session } = useAuth();
  const scrollRef = useRef<ScrollView>(null);

  const [messages, setMessages] = useState<DisplayMessage[]>([WELCOME_MESSAGE]);
  const params = useLocalSearchParams<{ q?: string }>();
  const [inputText, setInputText] = useState(params.q ?? '');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);

  // Arriving from Etusivu's "Kysy Karilta": the question waits in the input
  // for the user to send - each message is a paid model call, so nothing is
  // sent on their behalf. Cleared from the URL so it isn't put back later.
  // Filled in during render when the param changes (React's pattern for
  // state that follows a prop), cleared from the URL in the effect.
  const [lastQuestionParam, setLastQuestionParam] = useState(params.q);
  if (params.q !== lastQuestionParam) {
    setLastQuestionParam(params.q);
    if (params.q) setInputText(params.q);
  }
  useEffect(() => {
    if (params.q) router.setParams({ q: undefined });
  }, [params.q]);

  // Loaded once, purely to turn a categoryId back into a readable name
  // (incl. "(owner)" for a shared category) in a proposal card - the chat
  // itself never writes anything here.
  useEffect(() => {
    if (!session) return;
    fetchCategories().then(({ data }) => setCategories(data));
  }, [session]);
  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories]
  );
  const ownerNames = useOwnerNames(categories, session?.user.id);

  function categoryLabel(categoryId: string): string {
    const category = categoriesById.get(categoryId);
    if (!category || !session) return 'tuntematon luokka';
    return categoryDisplayName(category, session.user.id, ownerNames);
  }

  const lastMessage = messages[messages.length - 1];
  const latestReply =
    messages.length > 1 && lastMessage.role === 'assistant' ? `Kari: ${lastMessage.content}` : '';

  function startNewConversation() {
    setMessages([WELCOME_MESSAGE]);
    setErrorMessage('');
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
      // Take the unanswered message back out and return it to the input, so
      // retrying is one tap rather than retyping it.
      setMessages(messages);
      setInputText(text);
      setErrorMessage(error ?? 'Assistenttiin ei saatu yhteyttä.');
      return;
    }
    // Screen readers aren't moved to the new bubble, so read the reply out.
    // Native announces directly; react-native-web's announce is a no-op, so
    // the web build has a hidden live region below instead.
    if (Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility(`Kari: ${data.reply}`);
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
          style={[styles.keyboardAvoiding, pageColumn]}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.titleRow}>
            <ThemedText type="title">Assistentti</ThemedText>
            {messages.length > 1 && (
              <Button
                label="Uusi keskustelu"
                variant="secondary"
                size="compact"
                onPress={startNewConversation}
                disabled={isSending}
              />
            )}
          </View>

          {Platform.OS === 'web' && (
            <Text style={styles.visuallyHidden} accessibilityLiveRegion="polite">
              {latestReply}
            </Text>
          )}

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

          <StatusMessage message={errorMessage} style={styles.error} />

          <View style={styles.inputRow}>
            <TextInput
              accessibilityLabel="Viesti Karille"
              style={[TextFieldStyle, inputColors(theme), styles.input]}
              value={inputText}
              onChangeText={setInputText}
              placeholder="Kysy sovelluksen käytöstä tai kuluistasi..."
              placeholderTextColor={theme.textTertiary}
              maxLength={MAX_CHAT_MESSAGE_LENGTH}
              multiline
            />
            <Button
              label="Lähetä"
              size="compact"
              onPress={handleSend}
              disabled={!inputText.trim() && !isSending}
              loading={isSending}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  visuallyHidden: {
    position: 'absolute',
    left: -10000,
    width: 1,
    height: 1,
    overflow: 'hidden',
  },
  container: { flex: 1 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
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
});
