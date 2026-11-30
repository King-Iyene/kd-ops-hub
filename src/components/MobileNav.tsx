import { useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  CreditCard,
  Receipt,
  Truck,
  Inbox,
  Menu,
  X,
  Search,
  LogOut,
  User,
  ChevronRight,
  ChevronDown,
  Users,
  Settings,
  Landmark,
  Layers,
  Contact2,
  Globe,
  CalendarDays,
  Clock,
  Building2,
  CheckSquare,
  Bot,
} from 'lucide-react';
import { useApprovalStore } from '@/store/approvalStore';
import { useAuthStore, useEffectiveRole } from '@/store/authStore';
import { useCrewOwner } from '@/features/crew/useCrewOwner';
import { cn } from '@/lib/utils';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { TaskSidebarNav } from '@/components/TaskSidebarNav';
import { OpsAgentSidebarNav } from '@/components/OpsAgentSidebarNav';
import type { Role } from '@/lib/roles';
import {
  ALL_NAV,
  CREW_OWNER_ONLY_TITLES,
  NAV_GROUPS,
  SIDEBAR_HUBS,
  filterNavByRoleAndPermissions,
} from '@/lib/navConfig';
import { supabase } from '@/lib/supabase';

const MOBILE_HUB_ICONS: Record<string, typeof Users> = {
  Users, Settings, Landmark, Truck, Layers, Contact2, Globe, Clock, Building2, CheckSquare, Bot,
};

type TabDef = {
  title: string;
  url: string;
  icon: typeof LayoutDashboard;
  badge?: 'approvals';
  roles?: Role[];
  permission?: string;
};

const ROLE_TABS: Record<string, TabDef[]> = {
  super_admin: [
    { title: 'Home',      url: '/',          icon: LayoutDashboard },
    { title: 'Approvals', url: '/approvals', icon: Inbox, badge: 'approvals' },
    { title: 'Payments',  url: '/payments',  icon: CreditCard },
    { title: 'Expenses',  url: '/expenses',  icon: Receipt },
  ],
  admin: [
    { title: 'Home',      url: '/',          icon: LayoutDashboard },
    { title: 'Approvals', url: '/approvals', icon: Inbox, badge: 'approvals' },
    { title: 'Payments',  url: '/payments',  icon: CreditCard },
    { title: 'Expenses',  url: '/expenses',  icon: Receipt },
  ],
  finance: [
    { title: 'Home',      url: '/',          icon: LayoutDashboard },
    { title: 'Approvals', url: '/approvals', icon: Inbox, badge: 'approvals' },
    { title: 'Payments',  url: '/payments',  icon: CreditCard },
    { title: 'Expenses',  url: '/expenses',  icon: Receipt },
  ],
  // Fleet is an Operations module page, restricted to admin/super_admin
  // only — replaced with Leave in the non-admin bottom tabs.
  operations: [
    { title: 'Home',      url: '/',          icon: LayoutDashboard },
    { title: 'Leave',     url: '/leave',     icon: CalendarDays },
    { title: 'Expenses',  url: '/expenses',  icon: Receipt },
  ],
  field_staff: [
    { title: 'Home',      url: '/',          icon: LayoutDashboard },
    { title: 'Leave',     url: '/leave',     icon: CalendarDays },
    { title: 'Expenses',  url: '/expenses',  icon: Receipt },
  ],
};

const DEFAULT_TABS: TabDef[] = [
  { title: 'Home',     url: '/',         icon: LayoutDashboard },
  { title: 'Expenses', url: '/expenses', icon: Receipt },
];

export function MobileNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const approvalTotal = useApprovalStore((s) => s.counts.total);
  const profile = useAuthStore((s) => s.profile);
  const effectiveRole = useEffectiveRole();
  const [moreOpen, setMoreOpen] = useState(false);

  const role = effectiveRole as Role | undefined;
  const isViewAs = (profile?.role === 'super_admin') && (effectiveRole !== 'super_admin');
  const permissions = isViewAs
    ? null
    : ((profile as any)?.permissions as Record<string, boolean> | null | undefined);

  const tabs = useMemo(() => {
    return ROLE_TABS[role ?? ''] ?? DEFAULT_TABS;
  }, [role]);

  const crewOwner = useCrewOwner();
  const visibleItems = filterNavByRoleAndPermissions(ALL_NAV, role, permissions, crewOwner ? undefined : new Set(CREW_OWNER_ONLY_TITLES));

  const ungroupedItems = visibleItems.filter(
    (it) => !NAV_GROUPS.some((g) => (g.titles as readonly string[]).includes(it.title)),
  );

  const [expandedHub, setExpandedHub] = useState<string | null>(null);
  const [mobileSearch, setMobileSearch] = useState('');

  const mobileSearchResults = useMemo(() => {
    if (!mobileSearch.trim()) return null;
    const q = mobileSearch.toLowerCase();
    return visibleItems.filter((n) => n.title.toLowerCase().includes(q));
  }, [mobileSearch, visibleItems]);

  const visibleHubs = useMemo(() => {
    return SIDEBAR_HUBS.map((hub) => {
      const groupTitles = hub.groups.flatMap((gk) => {
        const g = NAV_GROUPS.find((ng) => ng.key === gk);
        return g ? [...g.titles] : [];
      });
      const items = visibleItems.filter((n) => groupTitles.includes(n.title));
      // Same sub-grouping the desktop sidebar shows as collapsible labeled
      // sections within a hub (e.g. Time Tracking's Track/Reports/Manage/…) —
      // only worth a label when a hub actually has more than one group;
      // a single-group hub still renders as one flat list.
      const subGroups = hub.groups
        .map((gk) => NAV_GROUPS.find((ng) => ng.key === gk))
        .filter((g): g is (typeof NAV_GROUPS)[number] => !!g)
        .map((g) => ({
          key: g.key,
          label: g.label,
          items: visibleItems.filter((n) => (g.titles as readonly string[]).includes(n.title)),
        }))
        .filter((g) => g.items.length > 0);
      return { ...hub, items, subGroups };
    }).filter((h) => h.items.length > 0);
  }, [visibleItems]);

  const openCommandPalette = () => {
    setMoreOpen(false);
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }),
    );
  };

  const handleSignOut = async () => {
    setMoreOpen(false);
    await supabase.auth.signOut({ scope: 'local' });
  };

  return (
    <>
      {/* ── Bottom tab bar ───────────────────────────────────────── */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-card/90 backdrop-blur-xl border-t border-border/40 safe-bottom dark:bg-card/70 dark:border-border/25"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="flex items-center justify-around h-14 px-1">
          {tabs.map((tab) => {
            const active =
              location.pathname === tab.url ||
              (tab.url !== '/' && location.pathname.startsWith(tab.url));
            return (
              <NavLink
                key={tab.title}
                to={tab.url}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 flex-1 py-1.5 rounded-xl kd-transition relative active:scale-95',
                  active ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                {active && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-5 rounded-full bg-primary" />
                )}
                <tab.icon className={cn('h-5 w-5 kd-transition', active && 'text-primary')} />
                <span className={cn('text-3xs font-medium leading-tight', active && 'text-primary font-semibold')}>{tab.title}</span>
                {tab.badge === 'approvals' && approvalTotal > 0 && (
                  <span className="absolute top-0 right-[calc(50%-14px)] h-4 min-w-4 px-0.5 rounded-full bg-warning text-3xs font-bold text-warning-foreground flex items-center justify-center">
                    {approvalTotal > 9 ? '9+' : approvalTotal}
                  </span>
                )}
              </NavLink>
            );
          })}

          <button
            onClick={() => setMoreOpen(true)}
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 flex-1 py-1.5 rounded-xl kd-transition active:scale-95',
              moreOpen ? 'text-primary' : 'text-muted-foreground',
            )}
          >
            <Menu className="h-5 w-5" />
            <span className="text-3xs font-medium leading-tight">More</span>
          </button>
        </div>
      </nav>

      {/* ── "More" bottom sheet ──────────────────────────────────── */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl px-4 pb-8">
          {/* Drag handle */}
          <div className="flex justify-center pt-2 pb-3">
            <span className="w-10 h-1 rounded-full bg-border/80" />
          </div>
          <SheetHeader className="flex flex-row items-center justify-between pb-1">
            <SheetTitle className="text-base font-semibold">Menu</SheetTitle>
            <button
              onClick={() => setMoreOpen(false)}
              className="text-muted-foreground hover:text-foreground kd-transition p-1 -mr-1"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </SheetHeader>

          {/* Search */}
          <div className="relative mb-3 mt-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={mobileSearch}
              onChange={(e) => setMobileSearch(e.target.value)}
              placeholder="Search modules…"
              aria-label="Search modules"
              className="w-full h-10 pl-9 pr-9 rounded-xl border border-border/60 bg-muted/40 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 kd-transition"
            />
            {mobileSearch ? (
              <button
                onClick={() => setMobileSearch('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground kd-transition"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <button
                onClick={openCommandPalette}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-3xs text-muted-foreground/50 font-medium hover:text-muted-foreground kd-transition"
                aria-label="Open command palette"
              >
                ⌘K
              </button>
            )}
          </div>

          {/* Search results */}
          {mobileSearchResults ? (
            <div className="space-y-0.5">
              {mobileSearchResults.length > 0 ? mobileSearchResults.map((item) => {
                const active = location.pathname === item.url || (item.url !== '/' && location.pathname.startsWith(item.url));
                return (
                  <a
                    key={item.title}
                    href={item.url}
                    onClick={(e) => { e.preventDefault(); setMoreOpen(false); setMobileSearch(''); navigate(item.url); }}
                    className={cn(
                      'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm kd-transition active:scale-[0.99] no-underline',
                      active ? 'bg-primary/10 text-primary font-medium' : 'text-foreground hover:bg-muted/60',
                    )}
                  >
                    <item.icon className={cn('h-5 w-5 shrink-0', active ? 'text-primary' : 'text-muted-foreground')} />
                    <span className="flex-1 text-left truncate">{item.label ?? item.title}</span>
                  </a>
                );
              }) : (
                <p className="px-3 py-4 text-sm text-muted-foreground text-center">No modules match "{mobileSearch}"</p>
              )}
            </div>
          ) : (
          <>
          {/* Ungrouped items (Dashboard, Approvals if visible) */}
          {ungroupedItems.length > 0 && (
            <div className="space-y-0.5 mb-3">
              {ungroupedItems.map((item) => {
                const active =
                  location.pathname === item.url ||
                  (item.url !== '/' && location.pathname.startsWith(item.url));
                return (
                  <a
                    key={item.title}
                    href={item.url}
                    onClick={(e) => { e.preventDefault(); setMoreOpen(false); navigate(item.url); }}
                    className={cn(
                      'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm kd-transition active:scale-[0.99] no-underline',
                      active
                        ? 'bg-primary/10 text-primary font-medium'
                        : 'text-foreground hover:bg-muted/60',
                    )}
                  >
                    <item.icon className={cn('h-5 w-5 shrink-0', active ? 'text-primary' : 'text-muted-foreground')} />
                    <span className="flex-1 text-left truncate">{item.label ?? item.title}</span>
                    {item.badge === 'approvals' && approvalTotal > 0 && (
                      <span className="h-5 min-w-5 px-1 rounded-full bg-warning text-3xs font-bold text-warning-foreground flex items-center justify-center">
                        {approvalTotal > 9 ? '9+' : approvalTotal}
                      </span>
                    )}
                    <ChevronRight className={cn('h-4 w-4 shrink-0', active ? 'text-primary/50' : 'text-muted-foreground/40')} />
                  </a>
                );
              })}
            </div>
          )}

          {/* Hub-grouped nav — collapsible accordion cards */}
          <div className="space-y-1.5">
            {visibleHubs.map((hub) => {
              const Icon = MOBILE_HUB_ICONS[hub.icon] ?? Layers;
              const isExpanded = expandedHub === hub.key;
              const hasActiveItem = hub.items.some(
                (n) => location.pathname === n.url || (n.url !== '/' && location.pathname.startsWith(n.url)),
              );

              return (
                <div key={hub.key} className={cn(
                  'rounded-xl border kd-transition overflow-hidden',
                  isExpanded ? 'border-border/60 bg-muted/30' : 'border-transparent',
                  hasActiveItem && !isExpanded ? 'bg-primary/5' : '',
                )}>
                  <button
                    onClick={() => setExpandedHub(isExpanded ? null : hub.key)}
                    className="w-full flex items-center gap-3 px-3 py-3 kd-transition active:scale-[0.99]"
                  >
                    <div className={cn('h-8 w-8 rounded-lg flex items-center justify-center shrink-0', hub.iconBg)}>
                      <Icon className={cn('h-4 w-4', hub.color)} />
                    </div>
                    <div className="min-w-0 flex-1 text-left">
                      <p className={cn('text-sm font-semibold leading-none', hasActiveItem ? 'text-primary' : 'text-foreground')}>
                        {hub.label}
                      </p>
                      <p className="text-2xs text-muted-foreground mt-0.5 leading-none truncate">
                        {hub.description}
                      </p>
                    </div>
                    <span className="text-2xs tabular-nums text-muted-foreground/50 font-medium mr-1">
                      {hub.items.length}
                    </span>
                    <ChevronDown className={cn(
                      'h-4 w-4 text-muted-foreground/40 transition-transform duration-200',
                      isExpanded ? 'rotate-180' : '',
                    )} />
                  </button>
                  {isExpanded && (
                    <div className="pb-1.5 px-1.5">
                      {hub.key === 'task' ? (
                        <TaskSidebarNav variant="mobile" onNavigate={() => { setMoreOpen(false); setExpandedHub(null); }} />
                      ) : hub.key === 'opsAgent' ? (
                        <OpsAgentSidebarNav variant="mobile" onNavigate={() => { setMoreOpen(false); setExpandedHub(null); }} />
                      ) : hub.subGroups.length > 1 ? (
                        hub.subGroups.map((group) => (
                          <div key={group.key} className="space-y-0.5 mt-1.5 first:mt-0">
                            <p className="px-3 pb-1 text-3xs font-bold uppercase tracking-[0.14em] text-muted-foreground/50">
                              {group.label}
                            </p>
                            {group.items.map((item) => {
                              const active = location.pathname === item.url || (item.url !== '/' && location.pathname.startsWith(item.url));
                              return (
                                <a
                                  key={item.title}
                                  href={item.url}
                                  onClick={(e) => { e.preventDefault(); setMoreOpen(false); setExpandedHub(null); navigate(item.url); }}
                                  className={cn(
                                    'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm kd-transition active:scale-[0.99] no-underline',
                                    active ? 'bg-primary/10 text-primary font-medium' : 'text-foreground hover:bg-muted/60',
                                  )}
                                >
                                  <item.icon className={cn('h-4 w-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground')} />
                                  <span className="flex-1 text-left truncate">{item.label ?? item.title}</span>
                                  {item.badge === 'approvals' && approvalTotal > 0 && (
                                    <span className="h-5 min-w-5 px-1 rounded-full bg-warning text-3xs font-bold text-warning-foreground flex items-center justify-center">
                                      {approvalTotal > 9 ? '9+' : approvalTotal}
                                    </span>
                                  )}
                                </a>
                              );
                            })}
                          </div>
                        ))
                      ) : (
                        <div className="space-y-0.5">
                          {hub.items.map((item) => {
                            const active = location.pathname === item.url || (item.url !== '/' && location.pathname.startsWith(item.url));
                            return (
                              <a
                                key={item.title}
                                href={item.url}
                                onClick={(e) => { e.preventDefault(); setMoreOpen(false); setExpandedHub(null); navigate(item.url); }}
                                className={cn(
                                  'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm kd-transition active:scale-[0.99] no-underline',
                                  active ? 'bg-primary/10 text-primary font-medium' : 'text-foreground hover:bg-muted/60',
                                )}
                              >
                                <item.icon className={cn('h-4 w-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground')} />
                                <span className="flex-1 text-left truncate">{item.label ?? item.title}</span>
                                {item.badge === 'approvals' && approvalTotal > 0 && (
                                  <span className="h-5 min-w-5 px-1 rounded-full bg-warning text-3xs font-bold text-warning-foreground flex items-center justify-center">
                                    {approvalTotal > 9 ? '9+' : approvalTotal}
                                  </span>
                                )}
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          </>
          )}

          {/* Profile + Sign out */}
          <div className="mt-6 pt-4 border-t border-border/50 flex items-center gap-3">
            <a
              href="/profile"
              onClick={(e) => { e.preventDefault(); setMoreOpen(false); navigate('/profile'); }}
              className="flex-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-muted/40 hover:bg-muted/70 text-sm kd-transition active:scale-[0.98] no-underline"
            >
              <User className="h-4 w-4 text-muted-foreground" />
              <span className="truncate">{(profile as any)?.full_name || 'Profile'}</span>
            </a>
            <button
              onClick={handleSignOut}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm text-destructive hover:bg-destructive/10 kd-transition active:scale-[0.98]"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
