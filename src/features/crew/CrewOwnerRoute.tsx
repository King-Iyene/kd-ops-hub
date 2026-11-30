import { Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useCrewOwnerState } from './useCrewOwner';

/** A page that is only for the owner of the Crew. Anyone else is sent home (the database would show them nothing anyway). */
export function CrewOwnerRoute({ children }: { children: ReactNode }) {
  const { isOwner, loading } = useCrewOwnerState();
  if (loading) return null;
  if (!isOwner) return <Navigate to="/" replace />;
  return <>{children}</>;
}
