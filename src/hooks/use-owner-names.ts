import { useEffect, useMemo, useState } from 'react';

import { foreignOwnerIds, type Category } from '@/lib/categories';
import { fetchDisplayNames } from '@/lib/profile';

const NO_NAMES = new Map<string, string>();

/** Display names of the owners of every category in `categories` that isn't
 * the signed-in user's own (i.e. shared with them), for
 * decorateWithOwnerNames/categoryDisplayName. Empty until loaded - those
 * helpers fall back to the bare category name meanwhile. Refetches only when
 * the set of owners changes, and ignores a response that a newer set has
 * superseded. */
export function useOwnerNames(categories: Category[], userId: string | undefined): Map<string, string> {
  const ownerIdsKey = useMemo(
    () => (userId ? foreignOwnerIds(categories, userId).sort().join(',') : ''),
    [categories, userId]
  );
  const [names, setNames] = useState(NO_NAMES);

  useEffect(() => {
    if (!ownerIdsKey) return;
    let isCurrent = true;
    fetchDisplayNames(ownerIdsKey.split(',')).then((loaded) => {
      if (isCurrent) setNames(loaded);
    });
    return () => {
      isCurrent = false;
    };
  }, [ownerIdsKey]);

  return ownerIdsKey ? names : NO_NAMES;
}
