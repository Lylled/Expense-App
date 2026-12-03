import { useEffect, useMemo, useState } from 'react';

import { foreignOwnerIds, type Category } from '@/lib/categories';
import { fetchDisplayNames } from '@/lib/profile';

const NO_NAMES = new Map<string, string>();

/** Display names for a set of user ids (e.g. who added which expense in a
 * shared category). Empty until loaded. Refetches only when the set of ids
 * changes - not on every new array with the same ids - and ignores a
 * response that a newer set has superseded. */
export function useDisplayNames(userIds: string[]): Map<string, string> {
  const idsKey = useMemo(() => Array.from(new Set(userIds)).sort().join(','), [userIds]);
  const [names, setNames] = useState(NO_NAMES);

  useEffect(() => {
    if (!idsKey) return;
    let isCurrent = true;
    fetchDisplayNames(idsKey.split(',')).then((loaded) => {
      if (isCurrent) setNames(loaded);
    });
    return () => {
      isCurrent = false;
    };
  }, [idsKey]);

  return idsKey ? names : NO_NAMES;
}

/** Display names of the owners of every category in `categories` that isn't
 * the signed-in user's own (i.e. shared with them), for
 * decorateWithOwnerNames/categoryDisplayName - which fall back to the bare
 * category name until these load. */
export function useOwnerNames(categories: Category[], userId: string | undefined): Map<string, string> {
  const ownerIds = useMemo(() => (userId ? foreignOwnerIds(categories, userId) : []), [categories, userId]);
  return useDisplayNames(ownerIds);
}
