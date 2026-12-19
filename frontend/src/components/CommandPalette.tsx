import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Command } from 'cmdk';
import { Dialog, Transition } from '@headlessui/react';
import { Fragment } from 'react';
import {
  Search,
  Home,
  Shield,
  Box,
  Folder,
  FileText,
  Server,
  Link as LinkIcon,
  TrendingUp,
  ListChecks,
  AlertTriangle,
  Zap,
  BarChart,
  Building2,
  FileCheck,
  Files,
  MessageSquare,
  BookOpen,
  Globe,
  ClipboardList,
  ScrollText,
  GraduationCap,
  SlidersHorizontal,
  Users,
  Key,
  Settings,
  ArrowRight,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useDebounce } from '@/hooks/useDebounce';
import api from '@/lib/api';

interface RouteItem {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
  keywords?: string[];
}

const ROUTES: RouteItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: Home, group: 'Navigate' },
  { label: 'Controls', path: '/controls', icon: Shield, group: 'Compliance' },
  { label: 'Frameworks', path: '/frameworks', icon: Box, group: 'Compliance' },
  { label: 'Evidence', path: '/evidence', icon: Folder, group: 'Data' },
  { label: 'Policies', path: '/policies', icon: FileText, group: 'Data' },
  { label: 'Assets', path: '/assets', icon: Server, group: 'Data' },
  { label: 'Integrations', path: '/integrations', icon: LinkIcon, group: 'Data' },
  { label: 'Risk Dashboard', path: '/risk-dashboard', icon: TrendingUp, group: 'Risk' },
  {
    label: 'Risk Register',
    path: '/risks',
    icon: AlertTriangle,
    group: 'Risk',
    keywords: ['risks'],
  },
  { label: 'My Queue', path: '/risk-queue', icon: ListChecks, group: 'Risk' },
  { label: 'Risk Heatmap', path: '/risk-heatmap', icon: BarChart, group: 'Risk' },
  { label: 'Scenarios', path: '/risk-scenarios', icon: Zap, group: 'Risk' },
  { label: 'Risk Reports', path: '/risk-reports', icon: BarChart, group: 'Risk' },
  { label: 'Vendors', path: '/vendors', icon: Building2, group: 'Third Party' },
  { label: 'Assessments', path: '/assessments', icon: FileCheck, group: 'Third Party' },
  { label: 'Contracts', path: '/contracts', icon: Files, group: 'Third Party' },
  { label: 'Questionnaires', path: '/questionnaires', icon: MessageSquare, group: 'Trust' },
  { label: 'Knowledge Base', path: '/knowledge-base', icon: BookOpen, group: 'Trust' },
  { label: 'Trust Center', path: '/trust-center', icon: Globe, group: 'Trust' },
  { label: 'Audits', path: '/audits', icon: ClipboardList, group: 'Audit' },
  { label: 'Audit Requests', path: '/audit-requests', icon: FileText, group: 'Audit' },
  { label: 'Findings', path: '/audit-findings', icon: AlertTriangle, group: 'Audit' },
  { label: 'Audit Log', path: '/audit', icon: ScrollText, group: 'Audit' },
  { label: 'Employees', path: '/people', icon: Users, group: 'People' },
  { label: 'My Training', path: '/people/training', icon: GraduationCap, group: 'People' },
  { label: 'Custom Dashboards', path: '/dashboards', icon: BarChart, group: 'Tools' },
  { label: 'Help Center', path: '/help', icon: BookOpen, group: 'Tools' },
  { label: 'Awareness & Training', path: '/tools/awareness', icon: GraduationCap, group: 'Tools' },
  { label: 'Training Admin', path: '/settings/training', icon: GraduationCap, group: 'Settings' },
  {
    label: 'Risk Configuration',
    path: '/settings/risk',
    icon: SlidersHorizontal,
    group: 'Settings',
  },
  { label: 'Users', path: '/users', icon: Users, group: 'Settings' },
  { label: 'Permissions', path: '/permissions', icon: Key, group: 'Settings' },
  {
    label: 'Notification Settings',
    path: '/settings/notifications',
    icon: Settings,
    group: 'Settings',
  },
  { label: 'Settings', path: '/settings', icon: Settings, group: 'Settings' },
  {
    label: 'Design System',
    path: '/design-system',
    icon: Box,
    group: 'Settings',
    keywords: ['ui', 'primitives'],
  },
];

interface SearchResult {
  type: string;
  id: string;
  title: string;
  subtitle?: string;
  path: string;
}

interface ApiSearchResult {
  id: string;
  entityType: string;
  title: string;
  description?: string;
  identifier?: string;
  url: string;
}

const RECENT_KEY = 'gc-cmdk-recent';
const MAX_RECENT = 6;

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function pushRecent(path: string) {
  try {
    const current = loadRecent().filter((p) => p !== path);
    current.unshift(path);
    localStorage.setItem(RECENT_KEY, JSON.stringify(current.slice(0, MAX_RECENT)));
  } catch {
    // ignore
  }
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const recentPaths = loadRecent();

  // Keep local navigation instant; never offer stale records for the previous query.
  const term = query.trim();
  const debounced = useDebounce(term, 250);
  const ready = open && term.length >= 2 && term === debounced;
  const records = useQuery<SearchResult[]>({
    queryKey: ['cmdk-search', debounced],
    queryFn: async ({ signal }) => {
      const res = await api.get('/api/search', { params: { query: debounced }, signal });
      return (res.data?.results ?? []).map((result: ApiSearchResult) => ({
        type: result.entityType,
        id: result.id,
        title: result.title,
        subtitle: result.identifier || result.description,
        path: result.url,
      }));
    },
    enabled: ready,
    staleTime: 30_000,
  });
  const searchResults = ready ? (records.data ?? []) : [];

  useEffect(() => {
    // A quick reopen must not cancel clearing the previous command.
    if (!open) setQuery('');
  }, [open]);

  const go = (path: string) => {
    pushRecent(path);
    onOpenChange(false);
    navigate(path);
  };

  const recentItems = recentPaths
    .map((p) => ROUTES.find((r) => r.path === p))
    .filter((r): r is RouteItem => Boolean(r));

  const grouped = ROUTES.reduce<Record<string, RouteItem[]>>((acc, r) => {
    if (!acc[r.group]) acc[r.group] = [];
    acc[r.group].push(r);
    return acc;
  }, {});

  return (
    <Transition appear show={open} as={Fragment}>
      <Dialog
        as="div"
        aria-label="Command palette"
        className="relative z-[200]"
        onClose={() => onOpenChange(false)}
      >
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-150"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-100"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-white/40 backdrop-blur-sm" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-start justify-center p-4 pt-[12vh]">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-150"
              enterFrom="opacity-0 scale-98 translate-y-2"
              enterTo="opacity-100 scale-100 translate-y-0"
              leave="ease-in duration-100"
              leaveFrom="opacity-100 scale-100 translate-y-0"
              leaveTo="opacity-0 scale-98 translate-y-2"
            >
              <Dialog.Panel className="w-full max-w-2xl overflow-hidden rounded-lg bg-white border border-surface-300 shadow-2xl">
                <Command label="Command palette" loop>
                  <div className="flex items-center gap-3 border-b border-surface-200 px-4">
                    <Search className="h-4 w-4 text-surface-500" />
                    <Command.Input
                      value={query}
                      onValueChange={setQuery}
                      placeholder="Type a command, search, or jump to…"
                      className="min-w-0 flex-1 h-12 bg-transparent text-body text-surface-900 placeholder:text-surface-600 outline-none"
                      autoFocus
                    />
                    <kbd className="text-xs text-surface-500 font-mono">ESC</kbd>
                  </div>

                  <Command.List className="max-h-[60vh] overflow-y-auto px-2 py-2">
                    {ready && records.isError ? (
                      <p role="status" className="p-2 text-small text-surface-700">
                        Record search unavailable. You can still search for pages.
                      </p>
                    ) : (
                      <Command.Empty>
                        {term.length >= 2 && (!ready || records.isLoading)
                          ? 'Searching…'
                          : 'No results.'}
                      </Command.Empty>
                    )}

                    {!query && recentItems.length > 0 && (
                      <Command.Group heading="Recent">
                        {recentItems.map((item) => (
                          <Command.Item
                            key={`recent-${item.path}`}
                            value={`recent ${item.label}`}
                            onSelect={() => go(item.path)}
                          >
                            <item.icon className="h-4 w-4 text-surface-500" />
                            <span className="flex-1">{item.label}</span>
                            <ArrowRight className="h-3.5 w-3.5 text-surface-500" />
                          </Command.Item>
                        ))}
                      </Command.Group>
                    )}

                    {searchResults.length > 0 && (
                      <Command.Group heading="Search results">
                        {searchResults.map((r) => (
                          <Command.Item
                            key={`r-${r.type}-${r.id}`}
                            value={`${r.title} ${r.subtitle || ''} ${r.type}`}
                            onSelect={() => go(r.path)}
                          >
                            <div className="flex h-5 w-5 items-center justify-center rounded bg-surface-100 text-[10px] uppercase text-surface-500">
                              {r.type.slice(0, 2)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="truncate">{r.title}</div>
                              {r.subtitle && (
                                <div className="text-xs text-surface-500 truncate">
                                  {r.subtitle}
                                </div>
                              )}
                            </div>
                          </Command.Item>
                        ))}
                      </Command.Group>
                    )}

                    {Object.entries(grouped).map(([group, items]) => (
                      <Command.Group key={group} heading={`Go to · ${group}`}>
                        {items.map((item) => (
                          <Command.Item
                            key={item.path}
                            value={`${item.label} ${item.keywords?.join(' ') || ''} ${group}`}
                            onSelect={() => go(item.path)}
                          >
                            <item.icon className="h-4 w-4 text-surface-500" />
                            <span className="flex-1">{item.label}</span>
                            <span className="hidden sm:inline text-xs text-surface-500">
                              {item.path}
                            </span>
                          </Command.Item>
                        ))}
                      </Command.Group>
                    ))}
                  </Command.List>

                  <div className="flex items-center justify-between border-t border-surface-200 px-4 py-2 text-xs text-surface-500">
                    <div className="flex items-center gap-3">
                      <span>
                        <kbd className="font-mono">↑↓</kbd> Navigate
                      </span>
                      <span>
                        <kbd className="font-mono">↵</kbd> Open
                      </span>
                    </div>
                    <span>
                      <kbd className="font-mono">⌘K</kbd> to toggle
                    </span>
                  </div>
                </Command>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
}

/** Hook to wire global Cmd+K / Ctrl+K shortcut. */
export function useCommandPalette() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!e.defaultPrevented && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        // A sibling dialog owns the focus trap and Escape until it closes.
        if (e.repeat || (!open && document.querySelector('[aria-modal="true"], dialog[open]')))
          return;
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open]);

  return { open, setOpen };
}
