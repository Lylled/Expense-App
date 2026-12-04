import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import { StyleSheet } from 'react-native';

// Web tabs: routing only. The visible navigation is SiteHeader, rendered by
// the root layout above every signed-in page (see site-header.web.tsx), so
// the TabList here stays hidden - it exists because expo-router/ui reads
// the tab set from its triggers. The tab set itself must match app-tabs.tsx
// and SITE_SECTIONS in src/lib/site-sections.ts - see CLAUDE.md. Asetukset
// isn't a tab: it's a page in the root stack, linked from the site header.
export default function AppTabs() {
  return (
    <Tabs style={styles.root}>
      <TabList style={styles.hidden}>
        <TabTrigger name="index" href="/" />
        <TabTrigger name="expenses" href="/expenses" />
        <TabTrigger name="categories" href="/categories" />
        <TabTrigger name="summary" href="/summary" />
        <TabTrigger name="chat" href="/chat" />
      </TabList>
      <TabSlot style={styles.root} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
});
