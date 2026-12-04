import OfficePage from '@/features/office/OfficePage';

/**
 * Crew HQ: mission control for the AI executives, now a glass layer on the agents' office (the Overlay design).
 * Super Admin only (the route guard and every database policy check the role). They read, advise and propose; nothing they propose
 * changes anything until you approve it. The screens live in features/crew/hq; the layer itself is HqLayer.
 */
export default function Crew() {
  return <OfficePage hq />;
}
