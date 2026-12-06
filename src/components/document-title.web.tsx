import { usePathname } from 'expo-router';
import { useEffect } from 'react';

import { pageTitleFor } from '@/lib/site-sections';

// Sets the browser tab title from the current route.
export function DocumentTitle() {
  const pathname = usePathname();
  useEffect(() => {
    document.title = pageTitleFor(pathname);
  }, [pathname]);
  return null;
}
