// Is this person the owner of the Crew (the AI executives)? The answer comes from the database (crew_is_owner), the same rule that
// decides who may read the Crew's messages, so the screens and the data can never disagree. Only a Super Admin can be the owner, so
// nobody else makes the request at all. While the answer is on its way it is "not the owner": nothing of the Crew flashes up for anyone else.
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { cdb } from './crewDb';

export function useCrewOwnerState(): { isOwner: boolean; loading: boolean } {
  const me = useAuthStore((s) => s.profile);
  const asked = me?.role === 'super_admin';
  const q = useQuery({
    queryKey: ['crew', 'is-owner', me?.id],
    enabled: asked,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await cdb.rpc('crew_is_owner');
      if (error) throw error;
      return data === true;
    },
  });
  return { isOwner: asked && q.data === true, loading: asked && q.isLoading };
}

export function useCrewOwner(): boolean {
  return useCrewOwnerState().isOwner;
}
