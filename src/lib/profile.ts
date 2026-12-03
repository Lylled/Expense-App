import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Profile = Database['public']['Tables']['profiles']['Row'];

export async function fetchMyProfile(userId: string): Promise<{ data: Profile | null; error: string | null }> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
  return { data: data ?? null, error: error?.message ?? null };
}

// Same limit as the profiles_display_name_length check (migration 019).
export const MAX_DISPLAY_NAME_LENGTH = 60;

/** A display name as it's saved (trimmed), or an error message. */
export function validateDisplayName(value: string): { name: string } | { error: string } {
  const name = value.trim();
  if (!name) return { error: 'Anna nimi.' };
  if (name.length > MAX_DISPLAY_NAME_LENGTH) {
    return { error: `Nimi saa olla enintään ${MAX_DISPLAY_NAME_LENGTH} merkkiä.` };
  }
  return { name };
}

export async function updateDisplayName(userId: string, displayName: string): Promise<string | null> {
  const validated = validateDisplayName(displayName);
  if ('error' in validated) return validated.error;
  const { error } = await supabase
    .from('profiles')
    .update({ display_name: validated.name })
    .eq('id', userId);
  return error?.message ?? null;
}

/** Looks up display names for a batch of user ids at once (e.g. everyone
 * who has added an expense to a category), so callers don't issue one
 * request per row. Falls back to an empty string for anyone without a
 * profile row, which callers should render as something like "Käyttäjä". */
export async function fetchDisplayNames(userIds: string[]): Promise<Map<string, string>> {
  const uniqueIds = Array.from(new Set(userIds));
  if (uniqueIds.length === 0) return new Map();

  const { data } = await supabase.from('profiles').select('id, display_name').in('id', uniqueIds);
  return new Map((data ?? []).map((row) => [row.id, row.display_name]));
}
