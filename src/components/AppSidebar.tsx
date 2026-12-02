import { useEffect, useState, useCallback, useMemo } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronLeft,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  LogOut,
  Users,
  Settings,
  Landmark,
  Truck,
  Layers,
  Contact2,
  Globe,
  Building2,
  Search,
  X,
  Clock,
  CheckSquare,
  Bot,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { supabase } from '@/lib/supabase';
import { useAuthStore, useEffectiveRole } from '@/store/authStore';
import { useCrewOwner } from '@/features/crew/useCrewOwner';
import { useCrewAttention } from '@/features/crew/useCrew';
import { BrandLogo } from '@/components/BrandLogo';
import { TaskSidebarNav } from '@/components/TaskSidebarNav';
import { OpsAgentSidebarNav } from '@/components/OpsAgentSidebarNav';
import type { Role } from '@/lib/roles';
import { useApprovalStore } from '@/store/approvalStore';
import {
  ALL_NAV,
  CREW_OWNER_ONLY_TITLES,
  NAV_GROUPS,
  UNGROUPED_TITLES,
  SIDEBAR_HUBS,
  filterNavByRoleAndPermissions,
  type NavItem,
  type SidebarHub,
} from '@/lib/navConfig';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  SidebarRail,
  useSidebar,
  SIDEBAR_AUTO_ICON_WIDTH_PX,
} from '@/components/ui/sidebar';

const HUB_ICONS: Record<string, typeof Users> = {
  Users,
  Settings,
  Landmark,
  Truck,
  Layers,
  Contact2,
  Globe,
  Clock,
  Building2,
  CheckSquare,
  Bot,
};

const UNGROUPED_SET = new Set(['Dashboard', 'Approvals', 'My Portal', 'Finance']);

export function AppSidebar() {
  const { state, setOpenMobile, setOpen, isMobile, width } = useSidebar();
  const sidebarCollapsed = state === 'collapsed' || (!isMobile && width < SIDEBAR_AUTO_ICON_WIDTH_PX);
  const profile = useAuthStore((s) => s.profile);
  const signOut = useAuthStore((s) => s.signOut);
  const effectiveRole = useEffectiveRole();
  const location = useLocation();
  const navigate = useNavigate();
  const approvalTotal = useApprovalStore((s) => s.counts.total);
  const crewOwner = useCrewOwner();
  const crewWaiting = useCrewAttention(crewOwner).total;
  const refreshApprovals = useApprovalStore((s) => s.refresh);

  useEffect(() => {
    if (isMobile) setOpenMobile(false);
  }, [location.pathname, isMobile, setOpenMobile]);

  const [anomalyOpenCount, setAnomalyOpenCount] = useState<number>(0);

  useEffect(() => {
    refreshApprovals();
    const id = setInterval(refreshApprovals, 90_000);
    return () => clearInterval(id);
  }, [refreshApprovals]);

  useEffect(() => {
    const fetchCount = () => {
      supabase
        .from('payment_anomalies')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'open')
        .in('severity', ['critical', 'high'])
        .then(({ count }) => setAnomalyOpenCount(count ?? 0));
    };
    fetchCount();
    const id = setInterval(fetchCount, 120_000);
    return () => clearInterval(id);
  }, []);

  // ─── Role + permission filtering ──────────────────────────────────────────
  const role = effectiveRole as Role | undefined;
  const isViewAs = (profile?.role === 'super_admin') && (effectiveRole !== 'super_admin');
  const permissions = isViewAs
    ? null
    : ((profile as any)?.permissions as Record<string, boolean> | null | undefined);
  const navItems = filterNavByRoleAndPermissions(ALL_NAV, role, permissions, crewOwner ? undefined : new Set(CREW_OWNER_ONLY_TITLES));

  // ─── Sidebar search ────────────────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return null;
    const q = searchQuery.toLowerCase();
    return navItems.filter((n) => n.title.toLowerCase().includes(q));
  }, [searchQuery, navItems]);

  // ─── Hub badge aggregation ────────────────────────────────────────────────
  const hubBadgeCounts = useMemo(() => {
    const counts: Record<string, { total: number; hasAnomaly: boolean }> = {};
    for (const hub of SIDEBAR_HUBS) {
      const items = hub.groups.flatMap((gk) => {
        const g = NAV_GROUPS.find((ng) => ng.key === gk);
        return g ? [...g.titles] : [];
      });
      const hubNavItems = navItems.filter((n) => items.includes(n.title));
      let total = 0;
      let hasAnomaly = false;
      for (const item of hubNavItems) {
        if (item.badge === 'approvals' && approvalTotal > 0) total += approvalTotal;
        if (item.badge === 'anomalies' && anomalyOpenCount > 0) { total += anomalyOpenCount; hasAnomaly = true; }
        if (item.badge === 'crew' && crewWaiting > 0) total += crewWaiting;
      }
      counts[hub.key] = { total, hasAnomaly };
    }
    return counts;
  }, [navItems, approvalTotal, anomalyOpenCount, crewWaiting]);

  // ─── Active hub ────────────────────────────────────────────────────────────
  const [activeHub, setActiveHub] = useState<string | null>(null);

  // Sub-group collapse state within hub view
  const [hubGroupCollapsed, setHubGroupCollapsed] = useState<Record<string, boolean>>({});
  const toggleHubGroup = (key: string) => {
    setHubGroupCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Auto-enter hub when route matches a hub item
  useEffect(() => {
    for (const hub of SIDEBAR_HUBS) {
      const groupTitles = hub.groups.flatMap((gk) => {
        const g = NAV_GROUPS.find((ng) => ng.key === gk);
        return g ? [...g.titles] : [];
      });
      const hubUrls = ALL_NAV
        .filter((n) => groupTitles.includes(n.title))
        .map((n) => n.url);
      const isInHub = hubUrls.some(
        (url) => location.pathname === url || (url !== '/' && location.pathname.startsWith(url)),
      );
      if (isInHub) {
        setActiveHub(hub.key);
        return;
      }
    }
    // Check if on an ungrouped page
    const ungroupedUrls = ALL_NAV
      .filter((n) => UNGROUPED_TITLES.includes(n.title))
      .map((n) => n.url);
    const isUngrouped = ungroupedUrls.some(
      (url) => location.pathname === url || (url !== '/' && location.pathname.startsWith(url)),
    );
    if (isUngrouped) {
      setActiveHub(null);
    }
  }, [location.pathname]);

  // ─── Render a single nav item ─────────────────────────────────────────────
  const renderNavItem = useCallback((item: NavItem) => {
    const hasExactMatch = navItems.some((n) => n.url === location.pathname);
    const active = hasExactMatch
      ? location.pathname === item.url
      : location.pathname === item.url ||
        (item.url !== '/' && location.pathname.startsWith(item.url));
    const badgeCount =
      item.badge === 'approvals' ? approvalTotal :
      item.badge === 'anomalies' ? anomalyOpenCount :
      item.badge === 'crew' ? crewWaiting : 0;
    const showBadge = badgeCount > 0;
    const badgeTone = item.badge === 'anomalies'
      ? 'bg-destructive/90 text-white'
      : 'bg-warning/90 text-warning-foreground';
    const isQuickLink = UNGROUPED_SET.has(item.title);

    return (
      <SidebarMenuItem key={item.title} className="list-none">
        <SidebarMenuButton
          asChild
          isActive={active}
          tooltip={sidebarCollapsed ? (item.label ?? item.title) : undefined}
          className="relative"
        >
          <NavLink
            to={item.url}
            className={cn(
              'flex items-center gap-2.5 rounded-lg px-2 py-[7px] text-xs-plus font-medium',
              'transition-all duration-200 ease-out group/nav relative',
              active
                ? 'bg-white/[0.11] text-white shadow-[inset_0_1px_0_hsl(0_0%_100%/0.07)]'
                : 'text-sidebar-foreground/65 hover:bg-white/[0.06] hover:text-sidebar-foreground',
            )}
          >
            {active && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-[hsl(var(--sidebar-ring))] shadow-[0_0_6px_hsl(var(--sidebar-ring)/0.8)]" />
            )}
            <item.icon
              className={cn(
                'h-[15px] w-[15px] shrink-0 transition-all duration-200 ease-out',
                active
                  ? 'text-[hsl(var(--sidebar-ring))] scale-110'
                  : 'text-sidebar-foreground/40 group-hover/nav:text-sidebar-foreground/90 group-hover/nav:animate-[kd-icon-jiggle_400ms_ease-out_both]',
              )}
            />
            {!sidebarCollapsed && (
              <>
                <span className="flex-1 truncate">{item.label ?? item.title}</span>
                {showBadge && (
                  <span className={cn(
                    'relative ml-auto flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1',
                    'text-3xs font-bold tabular-nums kd-status-live-warning',
                    badgeTone,
                  )}>
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
                {isQuickLink && !showBadge && (
                  <ChevronRight className={cn(
                    'h-3 w-3 ml-auto shrink-0 transition-all duration-200 ease-out',
                    active
                      ? 'text-sidebar-foreground/30 opacity-100 translate-x-0'
                      : 'text-sidebar-foreground/0 opacity-0 -translate-x-1 group-hover/nav:text-sidebar-foreground/30 group-hover/nav:opacity-100 group-hover/nav:translate-x-0',
                  )} />
                )}
              </>
            )}
            {sidebarCollapsed && showBadge && (
              <span className={cn(
                'absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full kd-status-live-warning',
                item.badge === 'anomalies' ? 'bg-destructive' : 'bg-warning',
              )} />
            )}
          </NavLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }, [navItems, location.pathname, approvalTotal, anomalyOpenCount, crewWaiting, sidebarCollapsed]);

  const ungroupedItems = navItems.filter((n) => UNGROUPED_TITLES.includes(n.title));

  // ─── Helpers ───────────────────────────────────────────────────────────────

  function getHubItems(hub: SidebarHub) {
    const groupTitles = hub.groups.flatMap((gk) => {
      const g = NAV_GROUPS.find((ng) => ng.key === gk);
      return g ? [...g.titles] : [];
    });
    return navItems.filter((n) => groupTitles.includes(n.title));
  }

  function enterHub(hub: SidebarHub) {
    setActiveHub(hub.key);
    const items = getHubItems(hub);
    const alreadyInHub = items.some(
      (n) => location.pathname === n.url || (n.url !== '/' && location.pathname.startsWith(n.url)),
    );
    if (!alreadyInHub && items.length > 0) {
      navigate(items[0].url);
    }
  }

  function isHubActive(hub: SidebarHub) {
    const items = getHubItems(hub);
    return items.some(
      (n) => location.pathname === n.url || (n.url !== '/' && location.pathname.startsWith(n.url)),
    );
  }

  // ─── Hub sub-view ──────────────────────────────────────────────────────────

  const activeHubConfig = activeHub ? SIDEBAR_HUBS.find((h) => h.key === activeHub) : null;

  if (activeHubConfig && !sidebarCollapsed) {
    const HubIcon = HUB_ICONS[activeHubConfig.icon] ?? Layers;
    const hubNavGroups = activeHubConfig.groups
      .map((gk) => NAV_GROUPS.find((ng) => ng.key === gk))
      .filter(Boolean) as (typeof NAV_GROUPS)[number][];

    return (
      <Sidebar collapsible="icon">
        {/* Hub header */}
        <div className="px-3 pt-3.5 pb-2 border-b border-sidebar-border/40">
          <button
            onClick={() => setActiveHub(null)}
            className="flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg w-full text-left kd-transition hover:bg-white/[0.06] group/back"
          >
            <ChevronLeft className="h-3.5 w-3.5 text-sidebar-foreground/40 group-hover/back:text-sidebar-foreground/70 kd-transition shrink-0" />
            <div className="h-7 w-7 flex items-center justify-center shrink-0">
              <HubIcon className={cn('h-4 w-4', activeHubConfig.color)} />
            </div>
            <div className="min-w-0">
              <p className="text-xs-plus font-semibold text-sidebar-primary leading-none tracking-tight">
                {activeHubConfig.label}
              </p>
              <p className="text-3xs text-sidebar-foreground/40 mt-0.5 leading-none truncate">
                {activeHubConfig.description}
              </p>
            </div>
          </button>
          {!isMobile ? <button type="button" onClick={() => setOpen(false)} aria-label="Collapse the sidebar" title="Collapse the sidebar (Ctrl+B)" className="mt-1.5 flex w-full items-center gap-2 rounded-lg px-2.5 py-1 text-3xs font-semibold text-sidebar-foreground/50 kd-transition hover:bg-white/[0.06] hover:text-sidebar-foreground"><PanelLeftClose className="h-3.5 w-3.5" />Collapse</button> : null}
        </div>

        <SidebarContent className="pt-1 pb-2">
          {activeHubConfig.key === 'office' && <div id="office-sidebar-slot" className="min-h-0 flex-1" />}
          {activeHubConfig.key === 'task' && <div className="pt-2"><TaskSidebarNav /></div>}
          {activeHubConfig.key === 'opsAgent' && <div className="pt-2"><OpsAgentSidebarNav /></div>}
          {activeHubConfig.key !== 'office' && activeHubConfig.key !== 'task' && activeHubConfig.key !== 'opsAgent' && hubNavGroups.map((group) => {
            const groupItems = navItems.filter((n) =>
              (group.titles as readonly string[]).includes(n.title),
            );
            if (groupItems.length === 0) return null;

            const hasManyGroups = hubNavGroups.length > 1;
            const isCollapsed = hubGroupCollapsed[group.key] ?? false;

            return (
              <SidebarGroup key={group.key} className="p-0">
                <SidebarGroupContent>
                  {hasManyGroups && (
                    <button
                      onClick={() => toggleHubGroup(group.key)}
                      className="flex w-full items-center gap-1.5 px-3 pt-3 pb-1 kd-transition hover:opacity-90 focus-visible:outline-none group/sub"
                      aria-expanded={!isCollapsed}
                    >
                      <span className="text-3xs font-bold uppercase tracking-[0.14em] text-sidebar-foreground/35 flex-1 text-left group-hover/sub:text-sidebar-foreground/55 kd-transition">
                        {group.label}
                      </span>
                      <ChevronDown
                        className={cn(
                          'h-3 w-3 text-sidebar-foreground/25 transition-transform duration-200',
                          'group-hover/sub:text-sidebar-foreground/45',
                          isCollapsed ? '-rotate-90' : '',
                        )}
                      />
                    </button>
                  )}
                  {(!isCollapsed || !hasManyGroups) && (
                    <SidebarMenu className="gap-0.5 px-2 mt-0.5">
                      {groupItems.map(renderNavItem)}
                    </SidebarMenu>
                  )}
                </SidebarGroupContent>
              </SidebarGroup>
            );
          })}
        </SidebarContent>

        {/* Footer */}
        <SidebarFooter className="border-t border-sidebar-border/40 pt-1.5 pb-2.5 px-2">
          <SidebarMenu>
            <SidebarMenuItem className="list-none">
              <SidebarMenuButton
                onClick={signOut}
                className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-xs-plus font-medium text-sidebar-foreground/55 hover:bg-destructive/10 hover:text-destructive kd-transition w-full"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span>Sign Out</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>

        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
    );
  }

  // ─── Main sidebar view ─────────────────────────────────────────────────────

  return (
    <Sidebar collapsible="icon">
      {/* Logo area */}
      <div className="px-3 pt-3.5 pb-3 border-b border-sidebar-border/40">
        {!sidebarCollapsed ? (
          <div className="flex items-center gap-2.5 px-0.5">
            <div className="relative shrink-0">
              <BrandLogo size={32} className="h-8 w-8 rounded-lg ring-1 ring-sidebar-border/40 bg-white/5" />
              <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-success ring-2 ring-sidebar-background" />
            </div>
            <div className="min-w-0">
              <p className="text-xs-plus font-semibold text-sidebar-primary leading-none tracking-tight">KDOps</p>
              <p className="text-2xs text-sidebar-foreground/45 mt-0.5 tracking-tight">Operations</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <BrandLogo size={28} className="h-7 w-7 rounded-lg bg-white/5" />
            {!isMobile ? <button type="button" onClick={() => setOpen(true)} aria-label="Expand the sidebar" title="Expand the sidebar (Ctrl+B)" className="rounded-md p-1 text-sidebar-foreground/60 kd-transition hover:bg-white/[0.08] hover:text-sidebar-foreground"><PanelLeftOpen className="h-4 w-4" /></button> : null}
          </div>
        )}
      </div>

      <SidebarContent className="pt-2 pb-2">
        <SidebarGroup className="p-0">
          <SidebarGroupContent>
            {/* Quick links: Dashboard, My Portal, Approvals, Finance */}
            <SidebarMenu className="gap-0.5 px-2 mb-2">
              {ungroupedItems.map(renderNavItem)}
            </SidebarMenu>

            {/* Search */}
            {!sidebarCollapsed && (
              <div className="px-2 mb-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-sidebar-foreground/30 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search modules…"
                    aria-label="Search modules"
                    className="w-full h-8 pl-8 pr-7 rounded-lg bg-white/[0.06] border border-white/[0.06] text-xs text-sidebar-foreground placeholder:text-sidebar-foreground/30 focus:outline-none focus:ring-1 focus:ring-[hsl(var(--sidebar-ring)/0.5)] focus:bg-white/[0.08] kd-transition"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-sidebar-foreground/30 hover:text-sidebar-foreground/60 kd-transition"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Search results */}
            {searchResults ? (
              <SidebarMenu className="gap-0.5 px-2">
                {searchResults.length > 0 ? (
                  searchResults.map(renderNavItem)
                ) : (
                  <p className="px-2 py-3 text-xs text-sidebar-foreground/40 text-center">
                    No modules match "{searchQuery}"
                  </p>
                )}
              </SidebarMenu>
            ) : (
            <>
            {/* Separator */}
            {!sidebarCollapsed && (
              <div className="mx-3 mb-2">
                <div className="h-px bg-sidebar-border/25" />
                <p className="text-3xs font-bold uppercase tracking-[0.14em] text-sidebar-foreground/30 mt-2.5 mb-1 px-0.5">
                  Modules
                </p>
              </div>
            )}
            {sidebarCollapsed && <div className="mx-3 my-2 h-px bg-sidebar-border/20" />}

            {/* Hub cards */}
            {!sidebarCollapsed ? (
              <div className="px-2 space-y-1">
                {SIDEBAR_HUBS.map((hub) => {
                  const items = getHubItems(hub);
                  if (items.length === 0) return null;
                  const active = isHubActive(hub);
                  const Icon = HUB_ICONS[hub.icon] ?? Layers;
                  const badge = hubBadgeCounts[hub.key];

                  return (
                    <button
                      key={hub.key}
                      onClick={() => enterHub(hub)}
                      className={cn(
                        'w-full flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-left kd-transition group/hub',
                        'border border-transparent',
                        active
                          ? 'bg-white/[0.09] border-white/[0.08] shadow-[inset_0_1px_0_hsl(0_0%_100%/0.06),_0_1px_3px_hsl(0_0%_0%/0.15)]'
                          : 'hover:bg-white/[0.05] hover:border-white/[0.04]',
                      )}
                    >
                      <div className="h-9 w-9 flex items-center justify-center shrink-0">
                        <Icon className={cn('h-5 w-5 kd-transition group-hover/hub:animate-[kd-icon-jiggle_400ms_ease-out_both]', hub.color)} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className={cn(
                            'text-xs-plus font-semibold leading-none kd-transition truncate',
                            active ? 'text-sidebar-primary' : 'text-sidebar-foreground/75 group-hover/hub:text-sidebar-foreground/90',
                          )}>
                            {hub.label}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {badge && badge.total > 0 && (
                              <span className={cn(
                                'flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1',
                                'text-3xs font-bold tabular-nums kd-status-live-warning',
                                badge.hasAnomaly ? 'bg-destructive/90 text-white' : 'bg-warning/90 text-warning-foreground',
                              )}>
                                {badge.total > 99 ? '99+' : badge.total}
                              </span>
                            )}
                            {!(badge && badge.total > 0) && (
                              <span className="text-3xs tabular-nums text-sidebar-foreground/25 font-medium">
                                {items.length}
                              </span>
                            )}
                            <ChevronRight className="h-3 w-3 text-sidebar-foreground/20 group-hover/hub:text-sidebar-foreground/40 transition-all duration-200 ease-out group-hover/hub:translate-x-0.5" />
                          </div>
                        </div>
                        <p className="text-2xs text-sidebar-foreground/35 mt-0.5 leading-none truncate group-hover/hub:text-sidebar-foreground/45 kd-transition">
                          {hub.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              /* Collapsed mode: show hub icons as tooltip buttons */
              <SidebarMenu className="gap-0.5 px-2">
                {SIDEBAR_HUBS.map((hub) => {
                  const items = getHubItems(hub);
                  if (items.length === 0) return null;
                  const active = isHubActive(hub);
                  const Icon = HUB_ICONS[hub.icon] ?? Layers;
                  const badge = hubBadgeCounts[hub.key];

                  return (
                    <SidebarMenuItem key={hub.key} className="list-none">
                      <SidebarMenuButton
                        tooltip={hub.label}
                        isActive={active}
                        className="relative"
                        onClick={() => { enterHub(hub); setOpen(true); }}
                      >
                        <div className="flex items-center justify-center w-full py-0.5 group/icon">
                          <Icon className={cn(
                            'h-[15px] w-[15px] kd-transition group-hover/icon:animate-[kd-icon-jiggle_400ms_ease-out_both]',
                            active ? hub.color : 'text-sidebar-foreground/40',
                          )} />
                        </div>
                        {badge && badge.total > 0 && (
                          <span className={cn(
                            'absolute top-0 right-0 h-2 w-2 rounded-full kd-status-live-warning',
                            badge.hasAnomaly ? 'bg-destructive' : 'bg-warning',
                          )} />
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            )}
            </>
            )}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* Footer */}
      <SidebarFooter className="border-t border-sidebar-border/40 pt-1.5 pb-2.5 px-2">
        <SidebarMenu>
          <SidebarMenuItem className="list-none">
            <SidebarMenuButton
              onClick={signOut}
              tooltip={sidebarCollapsed ? 'Sign Out' : undefined}
              className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-xs-plus font-medium text-sidebar-foreground/55 hover:bg-destructive/10 hover:text-destructive kd-transition w-full"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              {!sidebarCollapsed && <span>Sign Out</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>

      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
