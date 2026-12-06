import { useState } from 'react';

/** State for a pull-to-refresh gesture: the spinner shows until `load`
 * settles, whether it succeeded or not (the screen shows its own error). */
export function usePullToRefresh(load: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);

  async function onRefresh() {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }

  return { refreshing, onRefresh };
}
