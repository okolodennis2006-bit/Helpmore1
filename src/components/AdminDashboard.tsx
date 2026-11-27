import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  History,
  Loader2,
  Lock,
  LogOut,
  Search,
  Shuffle,
  Users,
  X,
} from 'lucide-react';
import { NIGERIAN_STATES, SUPPORT_CHOICES } from '../lib/nigerianData';
import { getSupabaseBrowserClient, isSupabaseClientConfigured } from '../lib/supabaseClient';
import type {
  ApplicantRecord,
  ApplicantStats,
  AppRoute,
  AuditLogEntry,
  SelectionBatch,
} from '../types/app';

interface AdminDashboardProps {
  onNavigate: (route: AppRoute) => void;
}

type AdminTab = 'applicants' | 'selection' | 'audit';

export function AdminDashboard({ onNavigate }: AdminDashboardProps) {
  const supabase = getSupabaseBrowserClient();
  const clientConfigured = isSupabaseClientConfigured();

  const [serverReady, setServerReady] = useState<boolean | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<{ id: string; email: string; role: string } | null>(
    null
  );
  const [authChecking, setAuthChecking] = useState(true);

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('applicants');
  const [stats, setStats] = useState<ApplicantStats | null>(null);
  const [batches, setBatches] = useState<SelectionBatch[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Table & filters state
  const [applicants, setApplicants] = useState<ApplicantRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'selected' | 'disqualified'>(
    'all'
  );
  const [choiceFilter, setChoiceFilter] = useState<string>('all');
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [tableLoading, setTableLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  // Applicant details modal
  const [selectedApplicant, setSelectedApplicant] = useState<ApplicantRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [disqualifyReason, setDisqualifyReason] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Random selection confirmation modal
  const [showSelectionModal, setShowSelectionModal] = useState(false);
  const [cycleCode, setCycleCode] = useState('CYCLE-2026-01');
  const [batchName, setBatchName] = useState('Primary Cohort Selection (1,000 Recipients)');
  const [selectionNotes, setSelectionNotes] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [runningSelection, setRunningSelection] = useState(false);
  const [selectionOutcome, setSelectionOutcome] = useState<{
    batch_id: string;
    cycle_code: string;
    eligible_pool_size: number;
    selected_count: number;
    laptop_selected: number;
    grant_selected: number;
  } | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const verifyServerAdmin = useCallback(async (accessToken: string) => {
    const res = await fetch('/api/admin/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || 'Admin verification failed.');
    }
    const data = (await res.json()) as {
      admin: { id: string; email: string; role: string };
    };
    setSessionToken(accessToken);
    setAdminUser(data.admin);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const healthRes = await fetch('/api/health');
        if (healthRes.ok && !cancelled) {
          const health = (await healthRes.json()) as { supabaseConfigured?: boolean };
          setServerReady(Boolean(health.supabaseConfigured));
        }
      } catch {
        // ignore
      }

      if (!supabase) {
        if (!cancelled) setAuthChecking(false);
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.access_token) {
        try {
          await verifyServerAdmin(session.access_token);
        } catch (err) {
          if (!cancelled) {
            setLoginError(err instanceof Error ? err.message : 'Unauthorized account.');
          }
          await supabase.auth.signOut();
        }
      }
      if (!cancelled) setAuthChecking(false);
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, [supabase, verifyServerAdmin]);

  const loadStats = useCallback(async () => {
    if (!sessionToken) return;
    const res = await fetch('/api/admin/stats', {
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    if (!res.ok) return;
    const data = (await res.json()) as {
      stats: ApplicantStats;
      batches: SelectionBatch[];
    };
    setStats(data.stats);
    setBatches(data.batches);
  }, [sessionToken]);

  const loadApplicants = useCallback(async () => {
    if (!sessionToken) return;
    setTableLoading(true);
    setDashboardError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        status: statusFilter,
        choice: choiceFilter,
        state: stateFilter,
        search: searchQuery,
      });
      const res = await fetch(`/api/admin/applicants?${params.toString()}`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const payload = (await res.json()) as {
        items?: ApplicantRecord[];
        totalCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setDashboardError(payload.error || 'Failed to load applicants.');
        return;
      }
      setApplicants(payload.items ?? []);
      setTotalCount(payload.totalCount ?? 0);
    } catch {
      setDashboardError('Network error while loading applicants.');
    } finally {
      setTableLoading(false);
    }
  }, [sessionToken, page, pageSize, statusFilter, choiceFilter, stateFilter, searchQuery]);

  const loadAuditHistory = useCallback(async () => {
    if (!sessionToken) return;
    const res = await fetch('/api/admin/audit-history', {
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    if (!res.ok) return;
    const payload = (await res.json()) as {
      batches: SelectionBatch[];
      logs: AuditLogEntry[];
    };
    setBatches(payload.batches ?? []);
    setAuditLogs(payload.logs ?? []);
  }, [sessionToken]);

  useEffect(() => {
    if (!sessionToken || !adminUser) return;
    void loadStats();
    void loadApplicants();
  }, [sessionToken, adminUser, loadStats, loadApplicants]);

  useEffect(() => {
    if (!sessionToken || !adminUser) return;
    if (activeTab === 'audit' || activeTab === 'selection') {
      void loadAuditHistory();
    }
  }, [activeTab, sessionToken, adminUser, loadAuditHistory]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || loggingIn) return;
    setLoggingIn(true);
    setLoginError(null);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data.session?.access_token) {
        setLoginError(error?.message || 'Invalid email or password.');
        return;
      }
      await verifyServerAdmin(data.session.access_token);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Admin authentication failed.');
      await supabase.auth.signOut();
    } finally {
      setLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSessionToken(null);
    setAdminUser(null);
    setStats(null);
    setApplicants([]);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput.trim());
  };

  const openApplicantDetails = async (id: string) => {
    if (!sessionToken) return;
    setDetailLoading(true);
    setDisqualifyReason('');
    try {
      const res = await fetch(`/api/admin/applicants/${id}`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { applicant: ApplicantRecord };
        setSelectedApplicant(data.applicant);
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const handleUpdateApplicantStatus = async (nextStatus: 'disqualified' | 'pending') => {
    if (!sessionToken || !selectedApplicant || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      const res = await fetch(`/api/admin/applicants/${selectedApplicant.id}/status`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status: nextStatus,
          reason: disqualifyReason.trim(),
        }),
      });
      const payload = (await res.json()) as { applicant?: ApplicantRecord; error?: string };
      if (!res.ok || !payload.applicant) {
        setDashboardError(payload.error || 'Could not update applicant status.');
        return;
      }
      setSelectedApplicant(payload.applicant);
      void loadApplicants();
      void loadStats();
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleRunSelection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || runningSelection) return;
    setRunningSelection(true);
    setSelectionError(null);
    setSelectionOutcome(null);

    try {
      const res = await fetch('/api/admin/run-selection', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          confirmPhrase: confirmPhrase.trim(),
          cycleCode: cycleCode.trim(),
          batchName: batchName.trim(),
          notes: selectionNotes.trim(),
        }),
      });

      const payload = (await res.json()) as {
        result?: {
          batch_id: string;
          cycle_code: string;
          eligible_pool_size: number;
          selected_count: number;
          laptop_selected: number;
          grant_selected: number;
        };
        error?: string;
      };

      if (!res.ok || !payload.result) {
        setSelectionError(payload.error || 'Selection execution failed.');
        return;
      }

      setSelectionOutcome(payload.result);
      setShowSelectionModal(false);
      setConfirmPhrase('');
      void loadStats();
      void loadApplicants();
      void loadAuditHistory();
    } catch {
      setSelectionError('Network error while executing selection transaction.');
    } finally {
      setRunningSelection(false);
    }
  };

  const handleExportCsv = async () => {
    if (!sessionToken || exportingCsv) return;
    setExportingCsv(true);
    try {
      const params = new URLSearchParams({
        status: statusFilter,
        choice: choiceFilter,
        state: stateFilter,
      });
      const res = await fetch(`/api/admin/export?${params.toString()}`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!res.ok) {
        setDashboardError('CSV export failed.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `helpmore-global-applicants-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportingCsv(false);
    }
  };

  // Loading state
  if (authChecking) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-[#4A5D52]">
          <Loader2 className="w-5 h-5 animate-spin text-[#0A6838]" />
          <span>Verifying admin session...</span>
        </div>
      </div>
    );
  }

  // Unconfigured credentials or unauthenticated login view
  if (!adminUser) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-6">
        <div className="p-6 sm:p-8 rounded-2xl border border-[#DDE7E1] bg-white space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A6838]">
              <Lock className="w-4 h-4" />
              <span>Authorized Admin Portal</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-[#0E1A14]">
              HELPMORE GLOBAL Admin Sign In
            </h1>
            <p className="text-sm text-[#4A5D52]">
              Sign in with your Supabase Auth administrator account. Access is verified against the{' '}
              <code className="font-mono text-xs">admin_users</code> table and Row Level Security.
            </p>
          </div>

          {(!clientConfigured || serverReady === false) && (
            <div className="p-4 rounded-xl border border-[#F59E0B]/40 bg-[#FEF3C7] text-[#92400E] text-xs sm:text-sm space-y-2">
              <p className="font-semibold">Supabase Configuration Required</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  Frontend: <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                  <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>
                </li>
                <li>
                  Server-only: <code className="font-mono">SUPABASE_URL</code> and{' '}
                  <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code>
                </li>
                <li>
                  Apply SQL migrations in <code className="font-mono">supabase/migrations/</code>{' '}
                  and add your Auth user UUID to <code className="font-mono">public.admin_users</code>.
                </li>
              </ul>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="adminEmail" className="block text-sm font-medium text-[#0E1A14] mb-1.5">
                Admin Email
              </label>
              <input
                id="adminEmail"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@helpmoreglobal.org"
                disabled={!clientConfigured}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DDE7E1] text-sm focus:outline-none focus:ring-2 focus:ring-[#0A6838]/25 focus:border-[#0A6838] disabled:bg-[#F8FAF9]"
              />
            </div>

            <div>
              <label
                htmlFor="adminPassword"
                className="block text-sm font-medium text-[#0E1A14] mb-1.5"
              >
                Password
              </label>
              <input
                id="adminPassword"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={!clientConfigured}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DDE7E1] text-sm focus:outline-none focus:ring-2 focus:ring-[#0A6838]/25 focus:border-[#0A6838] disabled:bg-[#F8FAF9]"
              />
            </div>

            {loginError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#FEE2E2] border border-[#B91C1C]/30 text-xs sm:text-sm text-[#991B1B]"
              >
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={!clientConfigured || loggingIn}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0A6838] hover:bg-[#07502B] disabled:opacity-50 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              {loggingIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign In to Admin Dashboard</span>
              )}
            </button>
          </form>
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-sm font-medium text-[#4A5D52] hover:text-[#0A6838]"
          >
            ← Back to Public Website
          </button>
        </div>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentCycleFinalized = batches.some((b) => b.cycle_code === cycleCode.trim());

  return (
    <div className="bg-[#F8FAF9] min-h-[calc(100vh-4rem)]">
      {/* Admin Sub-Header */}
      <div className="bg-white border-b border-[#DDE7E1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#4A5D52]">
              Admin Console · {adminUser.email} · {adminUser.role}
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0E1A14]">
              Applicant Operations & Selection Control
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              disabled={exportingCsv}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-[#DDE7E1] bg-white hover:bg-[#F2F7F4] text-xs sm:text-sm font-medium text-[#0E1A14] inline-flex items-center gap-2 whitespace-nowrap"
            >
              {exportingCsv ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4 text-[#0A6838]" />
              )}
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#DDE7E1] bg-white hover:bg-[#FEE2E2]/50 text-xs sm:text-sm font-medium text-[#2B3C33] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Statistics Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="p-4 rounded-xl border border-[#DDE7E1] bg-white">
            <p className="text-xs text-[#4A5D52]">Total Applicants</p>
            <p className="font-mono text-2xl font-medium text-[#0E1A14] tabular-nums mt-1">
              {(stats?.total ?? 0).toLocaleString()}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-[#DDE7E1] bg-white">
            <p className="text-xs text-[#4A5D52]">Pending Waitlist</p>
            <p className="font-mono text-2xl font-medium text-[#B45309] tabular-nums mt-1">
              {(stats?.pending ?? 0).toLocaleString()}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-[#DDE7E1] bg-white">
            <p className="text-xs text-[#4A5D52]">Selected Recipients</p>
            <p className="font-mono text-2xl font-medium text-[#0A6838] tabular-nums mt-1">
              {(stats?.selected ?? 0).toLocaleString()}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-[#DDE7E1] bg-white">
            <p className="text-xs text-[#4A5D52]">Laptop Track</p>
            <p className="font-mono text-2xl font-medium text-[#0E1A14] tabular-nums mt-1">
              {(stats?.laptop_total ?? 0).toLocaleString()}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-[#DDE7E1] bg-white col-span-2 md:col-span-1">
            <p className="text-xs text-[#4A5D52]">₦175,000 Grant Track</p>
            <p className="font-mono text-2xl font-medium text-[#0E1A14] tabular-nums mt-1">
              {(stats?.grant_total ?? 0).toLocaleString()}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 bg-[#EBF1ED] rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('applicants')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              activeTab === 'applicants'
                ? 'bg-white text-[#0E1A14] shadow-xs'
                : 'text-[#4A5D52] hover:text-[#0E1A14]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Applicants Directory</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('selection')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              activeTab === 'selection'
                ? 'bg-white text-[#0E1A14] shadow-xs'
                : 'text-[#4A5D52] hover:text-[#0E1A14]'
            }`}
          >
            <Shuffle className="w-4 h-4" />
            <span>Random Selection (1,000)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              activeTab === 'audit'
                ? 'bg-white text-[#0E1A14] shadow-xs'
                : 'text-[#4A5D52] hover:text-[#0E1A14]'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Audit History</span>
          </button>
        </div>

        {dashboardError && (
          <div className="p-4 rounded-xl border border-[#B91C1C]/30 bg-[#FEE2E2] text-sm text-[#991B1B] flex items-center justify-between gap-3">
            <span>{dashboardError}</span>
            <button type="button" onClick={() => setDashboardError(null)} aria-label="Dismiss error">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* TAB 1: Applicants Directory */}
        {activeTab === 'applicants' && (
          <div className="rounded-2xl border border-[#DDE7E1] bg-white overflow-hidden">
            {/* Filter & Search Toolbar */}
            <div className="p-4 border-b border-[#DDE7E1] flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 max-w-md">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#4A5D52] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search Ref, Full Name, or School..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-lg border border-[#DDE7E1] text-sm focus:outline-none focus:border-[#0A6838]"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#0A6838] text-white text-sm font-medium hover:bg-[#07502B]"
                >
                  Search
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setPage(1);
                    setStatusFilter(
                      e.target.value as 'all' | 'pending' | 'selected' | 'disqualified'
                    );
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DDE7E1] text-xs sm:text-sm bg-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="selected">Selected</option>
                  <option value="disqualified">Disqualified</option>
                </select>

                <select
                  aria-label="Filter by support choice"
                  value={choiceFilter}
                  onChange={(e) => {
                    setPage(1);
                    setChoiceFilter(e.target.value);
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DDE7E1] text-xs sm:text-sm bg-white"
                >
                  <option value="all">All Choices</option>
                  {SUPPORT_CHOICES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Nigerian state"
                  value={stateFilter}
                  onChange={(e) => {
                    setPage(1);
                    setStateFilter(e.target.value);
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DDE7E1] text-xs sm:text-sm bg-white"
                >
                  <option value="all">All States</option>
                  {NIGERIAN_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#DDE7E1] bg-[#F8FAF9] text-xs font-semibold text-[#4A5D52]">
                    <th className="py-3 px-4">Application Ref</th>
                    <th className="py-3 px-4">Full Name</th>
                    <th className="py-3 px-4">School & Level</th>
                    <th className="py-3 px-4">State</th>
                    <th className="py-3 px-4">Choice</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE7E1] text-sm">
                  {tableLoading ? (
                    Array.from({ length: 5 }).map((_, idx) => (
                      <tr key={idx}>
                        <td colSpan={7} className="py-4 px-4">
                          <div className="h-5 bg-[#F2F7F4] rounded animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : applicants.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 px-4 text-center text-sm text-[#4A5D52]">
                        No applicants match the selected filters yet.
                      </td>
                    </tr>
                  ) : (
                    applicants.map((row) => (
                      <tr key={row.id} className="hover:bg-[#F8FAF9] transition-colors">
                        <td className="py-3 px-4 font-mono text-xs text-[#0A6838] tabular-nums whitespace-nowrap">
                          {row.application_ref}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#0E1A14]">
                          <div>{row.full_name}</div>
                          <div className="font-mono text-xs text-[#4A5D52] tabular-nums">
                            {row.phone}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#2B3C33]">
                          <div className="line-clamp-1">{row.school}</div>
                          <div className="text-xs text-[#4A5D52]">
                            {row.course} · {row.level}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#2B3C33] whitespace-nowrap">{row.state}</td>
                        <td className="py-3 px-4 text-[#0E1A14] whitespace-nowrap">{row.choice}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`text-xs font-semibold ${
                              row.status === 'selected'
                                ? 'text-[#0A6838]'
                                : row.status === 'disqualified'
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#B45309]'
                            }`}
                          >
                            {row.status === 'selected'
                              ? 'Selected'
                              : row.status === 'disqualified'
                                ? 'Disqualified'
                                : 'Pending'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void openApplicantDetails(row.id)}
                            className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1 rounded-lg border border-[#DDE7E1] hover:bg-[#F2F7F4] text-xs font-medium text-[#0E1A14]"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="p-4 border-t border-[#DDE7E1] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-[#4A5D52]">
              <div className="flex items-center gap-3">
                <span className="tabular-nums">
                  Page {page} of {totalPages} · ~{totalCount.toLocaleString()} matching records
                </span>
                <select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={(e) => {
                    setPage(1);
                    setPageSize(Number(e.target.value));
                  }}
                  className="px-2 py-1 rounded border border-[#DDE7E1] bg-white text-xs"
                >
                  <option value={25}>25 / page</option>
                  <option value={50}>50 / page</option>
                  <option value={100}>100 / page</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#DDE7E1] bg-white disabled:opacity-40 inline-flex items-center gap-1 text-xs font-medium text-[#0E1A14]"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#DDE7E1] bg-white disabled:opacity-40 inline-flex items-center gap-1 text-xs font-medium text-[#0E1A14]"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Random Selection Control */}
        {activeTab === 'selection' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 p-6 rounded-2xl border border-[#DDE7E1] bg-white space-y-5">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#0A6838]">
                  PostgreSQL Transactional Draw
                </p>
                <h2 className="font-display text-xl font-bold text-[#0E1A14]">
                  Select Exactly 1,000 Eligible Pending Applicants
                </h2>
                <p className="text-sm text-[#4A5D52] leading-relaxed">
                  Executes <code className="font-mono text-xs">select_random_applicants()</code>{' '}
                  inside an advisory-locked database transaction. Every candidate is verified for
                  pending status, valid Nigerian phone/WhatsApp normalization, complete institution
                  and course fields, and a valid statement of need prior to uniform random sampling.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[#F8FAF9] border border-[#DDE7E1]">
                <div>
                  <p className="text-xs text-[#4A5D52]">Current Pending Pool</p>
                  <p className="font-mono text-xl font-medium text-[#0E1A14] tabular-nums mt-0.5">
                    {(stats?.pending ?? 0).toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#4A5D52]">Required Minimum for Draw</p>
                  <p className="font-mono text-xl font-medium text-[#0A6838] tabular-nums mt-0.5">
                    1,000
                  </p>
                </div>
              </div>

              {currentCycleFinalized && (
                <div className="p-4 rounded-xl border border-[#0A6838]/30 bg-[#E8F5EE] text-sm text-[#064425] flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <p>
                    Cycle <strong className="font-mono">{cycleCode}</strong> already has a
                    completed 1,000-recipient selection batch. Repeat selection for the same cycle
                    is permanently blocked by database constraints.
                  </p>
                </div>
              )}

              {selectionOutcome && (
                <div className="p-4 rounded-xl border border-[#0A6838]/30 bg-[#F2F7F4] space-y-2 text-sm">
                  <p className="font-semibold text-[#0A6838]">
                    Selection Batch Confirmed ({selectionOutcome.cycle_code})
                  </p>
                  <p className="text-[#0E1A14] tabular-nums">
                    Selected <strong>{selectionOutcome.selected_count.toLocaleString()}</strong>{' '}
                    recipients from an eligible pool of{' '}
                    <strong>{selectionOutcome.eligible_pool_size.toLocaleString()}</strong> (
                    {selectionOutcome.laptop_selected} Laptop · {selectionOutcome.grant_selected}{' '}
                    ₦175,000 Grant).
                  </p>
                  <p className="font-mono text-xs text-[#4A5D52]">
                    Batch ID: {selectionOutcome.batch_id}
                  </p>
                </div>
              )}

              {selectionError && (
                <div className="p-4 rounded-xl border border-[#B91C1C]/30 bg-[#FEE2E2] text-sm text-[#991B1B] flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <p>{selectionError}</p>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setSelectionError(null);
                  setShowSelectionModal(true);
                }}
                disabled={currentCycleFinalized}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#0A6838] hover:bg-[#07502B] disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors"
              >
                <Shuffle className="w-4 h-4" />
                <span>Run 1,000-Applicant Random Selection</span>
              </button>
            </div>

            <div className="lg:col-span-5 p-6 rounded-2xl border border-[#DDE7E1] bg-white space-y-4">
              <h3 className="font-display text-base font-bold text-[#0E1A14]">
                Safeguards Enforced on Server
              </h3>
              <ul className="space-y-3 text-sm text-[#4A5D52]">
                <li>1. Advisory transaction lock blocks simultaneous button clicks or API races.</li>
                <li>2. Unique cycle constraint prevents running a second draw on the same cohort.</li>
                <li>3. Aborts atomically if fewer than 1,000 eligible pending records exist.</li>
                <li>4. Excludes already selected or disqualified applicants automatically.</li>
                <li>5. Logs admin identity, eligible pool size, and timestamp in audit history.</li>
              </ul>
            </div>
          </div>
        )}

        {/* TAB 3: Audit History */}
        {activeTab === 'audit' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-[#DDE7E1] bg-white overflow-hidden">
              <div className="p-4 border-b border-[#DDE7E1]">
                <h2 className="font-display text-base font-bold text-[#0E1A14]">
                  Selection Batches
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#DDE7E1] bg-[#F8FAF9] text-xs font-semibold text-[#4A5D52]">
                      <th className="py-3 px-4">Cycle</th>
                      <th className="py-3 px-4">Batch Name</th>
                      <th className="py-3 px-4">Selected</th>
                      <th className="py-3 px-4">Executed By</th>
                      <th className="py-3 px-4">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DDE7E1]">
                    {batches.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 px-4 text-center text-[#4A5D52]">
                          No selection batches have been executed yet.
                        </td>
                      </tr>
                    ) : (
                      batches.map((b) => (
                        <tr key={b.id}>
                          <td className="py-3 px-4 font-mono text-xs text-[#0A6838]">
                            {b.cycle_code}
                          </td>
                          <td className="py-3 px-4 font-medium text-[#0E1A14]">{b.batch_name}</td>
                          <td className="py-3 px-4 font-mono tabular-nums">
                            {b.selected_count.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-[#2B3C33]">{b.executed_by_email}</td>
                          <td className="py-3 px-4 font-mono text-xs text-[#4A5D52] tabular-nums">
                            {new Date(b.created_at).toLocaleString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-[#DDE7E1] bg-white overflow-hidden">
              <div className="p-4 border-b border-[#DDE7E1]">
                <h2 className="font-display text-base font-bold text-[#0E1A14]">
                  Admin Audit Trail
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#DDE7E1] bg-[#F8FAF9] text-xs font-semibold text-[#4A5D52]">
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Admin</th>
                      <th className="py-3 px-4">Details</th>
                      <th className="py-3 px-4">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DDE7E1]">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 px-4 text-center text-[#4A5D52]">
                          No administrative audit events recorded yet.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-3 px-4 font-mono text-xs text-[#0E1A14]">
                            {log.action}
                          </td>
                          <td className="py-3 px-4 text-[#2B3C33]">{log.actor_email}</td>
                          <td className="py-3 px-4 font-mono text-xs text-[#4A5D52] max-w-md truncate">
                            {JSON.stringify(log.metadata)}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#4A5D52] tabular-nums">
                            {new Date(log.created_at).toLocaleString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Applicant Detail Drawer Modal */}
      {(selectedApplicant || detailLoading) && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#DDE7E1] max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-[#DDE7E1] pb-4">
              <div>
                <p className="font-mono text-xs text-[#0A6838]">
                  {selectedApplicant?.application_ref || 'Loading...'}
                </p>
                <h2 className="font-display text-lg font-bold text-[#0E1A14]">
                  {selectedApplicant?.full_name || 'Applicant Record'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApplicant(null)}
                aria-label="Close applicant details"
                className="min-h-[36px] min-w-[36px] rounded-lg border border-[#DDE7E1] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailLoading || !selectedApplicant ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#0A6838]" />
              </div>
            ) : (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-[#4A5D52]">School</p>
                    <p className="font-medium text-[#0E1A14]">{selectedApplicant.school}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#4A5D52]">Matric No</p>
                    <p className="font-mono text-[#0E1A14]">
                      {selectedApplicant.matric_no || 'Not provided'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#4A5D52]">Course & Level</p>
                    <p className="text-[#0E1A14]">
                      {selectedApplicant.course} · {selectedApplicant.level}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#4A5D52]">State</p>
                    <p className="text-[#0E1A14]">{selectedApplicant.state}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#4A5D52]">Phone</p>
                    <p className="font-mono tabular-nums text-[#0E1A14]">
                      {selectedApplicant.phone}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#4A5D52]">WhatsApp</p>
                    <p className="font-mono tabular-nums text-[#0E1A14]">
                      {selectedApplicant.whatsapp}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#4A5D52]">Support Choice</p>
                    <p className="font-semibold text-[#0A6838]">{selectedApplicant.choice}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#4A5D52]">Status</p>
                    <p className="font-semibold capitalize text-[#0E1A14]">
                      {selectedApplicant.status}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs text-[#4A5D52] mb-1">Reason for Applying</p>
                  <p className="p-3 rounded-xl bg-[#F8FAF9] border border-[#DDE7E1] text-[#2B3C33] leading-relaxed">
                    {selectedApplicant.reason}
                  </p>
                </div>

                {selectedApplicant.status !== 'selected' && (
                  <div className="pt-3 border-t border-[#DDE7E1] space-y-3">
                    {selectedApplicant.status === 'pending' ? (
                      <>
                        <label
                          htmlFor="disqualifyReason"
                          className="block text-xs font-medium text-[#0E1A14]"
                        >
                          Disqualification Reason (if ineligible)
                        </label>
                        <input
                          id="disqualifyReason"
                          type="text"
                          placeholder="e.g., Duplicate identity or invalid institution details"
                          value={disqualifyReason}
                          onChange={(e) => setDisqualifyReason(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#DDE7E1] text-sm"
                        />
                        <button
                          type="button"
                          disabled={updatingStatus || disqualifyReason.trim().length < 5}
                          onClick={() => void handleUpdateApplicantStatus('disqualified')}
                          className="min-h-[40px] px-4 py-2 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-45 text-white text-xs font-semibold"
                        >
                          {updatingStatus ? 'Updating...' : 'Mark as Disqualified'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => void handleUpdateApplicantStatus('pending')}
                        className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0A6838] hover:bg-[#07502B] text-white text-xs font-semibold"
                      >
                        {updatingStatus ? 'Updating...' : 'Restore to Pending Pool'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Random Selection Confirmation Modal */}
      {showSelectionModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleRunSelection}
            className="bg-white rounded-2xl border border-[#DDE7E1] max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#0A6838]">Irreversible Batch Action</p>
                <h2 className="font-display text-lg font-bold text-[#0E1A14]">
                  Confirm 1,000-Recipient Random Draw
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSelectionModal(false)}
                aria-label="Cancel selection"
                className="min-h-[36px] min-w-[36px] rounded-lg border border-[#DDE7E1] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label htmlFor="cycleCode" className="block text-xs font-medium text-[#0E1A14] mb-1">
                  Cycle Code
                </label>
                <input
                  id="cycleCode"
                  type="text"
                  required
                  value={cycleCode}
                  onChange={(e) => setCycleCode(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#DDE7E1] font-mono text-sm"
                />
              </div>

              <div>
                <label htmlFor="batchName" className="block text-xs font-medium text-[#0E1A14] mb-1">
                  Batch Label
                </label>
                <input
                  id="batchName"
                  type="text"
                  required
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#DDE7E1] text-sm"
                />
              </div>

              <div>
                <label htmlFor="selectionNotes" className="block text-xs font-medium text-[#0E1A14] mb-1">
                  Audit Notes (Optional)
                </label>
                <input
                  id="selectionNotes"
                  type="text"
                  placeholder="Witnessed by selection committee..."
                  value={selectionNotes}
                  onChange={(e) => setSelectionNotes(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#DDE7E1] text-sm"
                />
              </div>

              <div>
                <label htmlFor="confirmPhrase" className="block text-xs font-medium text-[#0E1A14] mb-1">
                  Type <code className="font-mono text-[#0A6838]">SELECT 1000 ELIGIBLE APPLICANTS</code> to confirm
                </label>
                <input
                  id="confirmPhrase"
                  type="text"
                  required
                  value={confirmPhrase}
                  onChange={(e) => setConfirmPhrase(e.target.value)}
                  placeholder="SELECT 1000 ELIGIBLE APPLICANTS"
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#DDE7E1] font-mono text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSelectionModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DDE7E1] text-sm font-medium text-[#0E1A14]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  runningSelection ||
                  confirmPhrase.trim() !== 'SELECT 1000 ELIGIBLE APPLICANTS'
                }
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0A6838] hover:bg-[#07502B] disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                {runningSelection ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Executing Draw...</span>
                  </>
                ) : (
                  <span>Execute Transactional Draw</span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
