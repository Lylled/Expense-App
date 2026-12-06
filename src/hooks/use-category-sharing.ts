import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/hooks/use-auth';
import {
  fetchMyAcceptedInvites,
  fetchMyPendingInvites,
  invitesAddressedTo,
  sharedWithByCategory,
  type CategoryInvite,
} from '@/lib/category-invites';
import { fetchDisplayNames } from '@/lib/profile';

export type CategorySharing = {
  // Top-level categories shared either way - they carry the shared badge.
  sharedCategoryIds: Set<string>;
  // Invites to the caller still waiting for an answer - Luokat's banners.
  pendingInvitesForMe: CategoryInvite[];
  inviterNames: Map<string, string>;
  // For a category the caller owns and has shared, who with - shown under
  // its name, rather than only inside the share sheet.
  sharedWith: Map<string, string[]>;
  reload: () => Promise<void>;
};

async function loadSharing(session: Session): Promise<Omit<CategorySharing, 'reload'>> {
  const [{ data: accepted }, { data: pending }] = await Promise.all([
    fetchMyAcceptedInvites(),
    fetchMyPendingInvites(),
  ]);
  const forMe = invitesAddressedTo(pending, session.user.email);
  const memberIds = accepted
    .filter((invite) => invite.inviter_id === session.user.id)
    .map((invite) => invite.invited_user_id)
    .filter((id): id is string => id !== null);

  const [memberNames, inviterNames] = await Promise.all([
    fetchDisplayNames(memberIds),
    fetchDisplayNames(forMe.map((invite) => invite.inviter_id)),
  ]);

  return {
    sharedCategoryIds: new Set(accepted.map((invite) => invite.category_id)),
    pendingInvitesForMe: forMe,
    inviterNames,
    sharedWith: sharedWithByCategory(accepted, session.user.id, memberNames),
  };
}

/** Luokat's view of category sharing, from the caller's invites (sent and
 * received). Loads on mount; call reload() after anything changes them. */
export function useCategorySharing(): CategorySharing {
  const { session } = useAuth();
  const [state, setState] = useState<Omit<CategorySharing, 'reload'>>({
    sharedCategoryIds: new Set(),
    pendingInvitesForMe: [],
    inviterNames: new Map(),
    sharedWith: new Map(),
  });

  const reload = useCallback(async () => {
    if (!session) return;
    setState(await loadSharing(session));
  }, [session]);

  useEffect(() => {
    if (!session) return;
    loadSharing(session).then(setState);
  }, [session]);

  return { ...state, reload };
}
