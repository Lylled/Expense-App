import { router } from 'expo-router';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import {
  AskKariCard,
  AttentionCard,
  RecentCard,
  TopCategoriesCard,
  UpcomingCard,
} from '@/components/home/home-cards';
import { MonthStatusBlock } from '@/components/home/month-status';
import { IconButton } from '@/components/icon-button';
import { ThemedRefreshControl } from '@/components/themed-refresh-control';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, FontFamily, PageGutter, PageMaxWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useHomeData } from '@/hooks/use-home-data';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { useWideLayout } from '@/hooks/use-wide-layout';
import { greetingFor } from '@/lib/home';
import { finnishMonthName } from '@/lib/period';

// On the web, taking a receipt photo means picking an image file.
const RECEIPT_LABEL = Platform.OS === 'web' ? 'Lataa kuitti' : 'Kuvaa kuitti';

function openReceiptScan() {
  router.push('/receipt-scan');
}

function openAddExpense() {
  router.push({ pathname: '/expenses', params: { add: '1' } });
}

/** Etusivu (issue #44): the month at a glance, what needs attention and
 * what's coming, with the receipt scan one tap away. A phone (and a narrow
 * browser) gets one column; a wide browser a website layout - a spruce band
 * with the headline and actions, then two columns. */
export default function HomeScreen() {
  const wide = useWideLayout();
  const { session } = useAuth();
  const data = useHomeData();
  const pullToRefresh = usePullToRefresh(data.refresh);

  const greeting = data.displayName
    ? `${greetingFor(new Date().getHours())}, ${data.displayName}`
    : greetingFor(new Date().getHours());
  const monthName = finnishMonthName(new Date().getMonth());
  const isNewUser = !data.isLoading && data.recent.length === 0;

  const status = (
    <MonthStatusBlock
      status={data.status}
      hasHouseholdBudget={data.hasHouseholdBudget}
      monthName={monthName}
      large={wide}
    />
  );
  const newUserHint = isNewUser && (
    <ThemedText type="small" themeColor="textSecondary">
      Täällä näet kuukautesi tilanteen yhdellä silmäyksellä. Aloita kuvaamalla ensimmäinen kuittisi
      tai lisäämällä meno.
    </ThemedText>
  );
  const errorLine = !!data.errorMessage && (
    <ThemedText type="small" themeColor="danger">
      {data.errorMessage}
    </ThemedText>
  );

  if (wide) {
    return (
      <ThemedView style={styles.container}>
        <ScrollView contentContainerStyle={styles.wideScroll}>
          <View style={styles.band}>
            <View style={[styles.pageWidth, styles.bandInner]}>
              <View style={styles.bandMain}>
                <ThemedText style={styles.bandGreeting} accessibilityRole="header">
                  {greeting}
                </ThemedText>
                {status}
              </View>
              <View style={styles.bandActions}>
                <Button label={RECEIPT_LABEL} variant="onBrand" onPress={openReceiptScan} />
                <Button label="Lisää meno" variant="onBrandSecondary" onPress={openAddExpense} />
              </View>
            </View>
          </View>

          <View style={[styles.pageWidth, styles.wideBody]}>
            {errorLine}
            {newUserHint}
            <View style={styles.columns}>
              <View style={[styles.column, styles.mainColumn]}>
                <TopCategoriesCard top={data.top} />
                <RecentCard recent={data.recent} userId={session?.user.id} />
              </View>
              <View style={[styles.column, styles.sideColumn]}>
                <AttentionCard warnings={data.warnings} invites={data.invites} />
                <UpcomingCard upcoming={data.upcoming} userId={session?.user.id} />
                <AskKariCard />
              </View>
            </View>
          </View>
        </ScrollView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          contentContainerStyle={[styles.pageWidth, styles.narrowScroll]}
          refreshControl={<ThemedRefreshControl {...pullToRefresh} />}>
          <View style={styles.headerRow}>
            <ThemedText type="subtitle" style={styles.flex}>
              {greeting}
            </ThemedText>
            {/* On the web Asetukset is in the site header; a phone's tab bar
                has no room for it, so it opens from here. */}
            {Platform.OS !== 'web' && (
              <IconButton
                icon="settings"
                size={24}
                color="text"
                accessibilityLabel="Asetukset"
                onPress={() => router.push('/settings')}
              />
            )}
          </View>

          <View style={styles.actions}>
            <Button label={RECEIPT_LABEL} onPress={openReceiptScan} />
            <Button label="Lisää meno" variant="secondary" onPress={openAddExpense} />
          </View>

          <View style={styles.statusCard}>{status}</View>

          {errorLine}
          {newUserHint}
          <AttentionCard warnings={data.warnings} invites={data.invites} />
          <TopCategoriesCard top={data.top} />
          <UpcomingCard upcoming={data.upcoming} userId={session?.user.id} />
          <RecentCard recent={data.recent} userId={session?.user.id} />
          <AskKariCard />
        </ScrollView>
      </SafeAreaView>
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
  },
  flex: {
    flex: 1,
  },
  // Centers the content at the site header's measure; the scroll area
  // itself stays full width so its web scrollbar sits at the window edge.
  pageWidth: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: PageMaxWidth + 2 * PageGutter,
    paddingHorizontal: PageGutter,
  },
  narrowScroll: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  actions: {
    gap: Spacing.two,
  },
  statusCard: {
    backgroundColor: Brand.spruce,
    borderRadius: Spacing.three,
    padding: Spacing.four,
  },
  wideScroll: {
    paddingBottom: Spacing.six,
  },
  band: {
    backgroundColor: Brand.spruce,
  },
  bandInner: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.six,
    paddingVertical: Spacing.five,
  },
  bandMain: {
    flex: 1,
    maxWidth: 600,
    gap: Spacing.four,
  },
  bandGreeting: {
    fontFamily: FontFamily.semibold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.3,
    color: Brand.markLight,
  },
  bandActions: {
    width: 240,
    gap: Spacing.two,
  },
  wideBody: {
    gap: Spacing.three,
    paddingTop: Spacing.four,
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.four,
  },
  column: {
    gap: Spacing.three,
    minWidth: 0,
  },
  mainColumn: {
    flex: 3,
  },
  sideColumn: {
    flex: 2,
  },
});
