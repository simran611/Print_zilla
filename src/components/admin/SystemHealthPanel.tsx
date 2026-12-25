import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Cpu,
  Database,
  GitBranch,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  adminService,
  type AdminQuotaHealthStatus,
  type AdminSystemHealth,
} from '../../services/adminService';

interface Props {
  onToast: (t: { title: string; description?: string; variant?: 'default' | 'gold' | 'error' }) => void;
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${seconds % 60}s`;
}

function formatMbOrGb(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

function statusPillClasses(status: AdminQuotaHealthStatus): string {
  if (status === 'critical') return 'bg-red-50 text-red-700 border-red-200';
  if (status === 'warning') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-emerald-50 text-emerald-700 border-emerald-200';
}

function barColorClasses(status: AdminQuotaHealthStatus): string {
  if (status === 'critical') return 'bg-red-500';
  if (status === 'warning') return 'bg-amber-500';
  return 'bg-emerald-500';
}

function statusLabel(status: AdminQuotaHealthStatus): string {
  if (status === 'critical') return 'Critical';
  if (status === 'warning') return 'Warning';
  return 'Healthy';
}

export const SystemHealthPanel: React.FC<Props> = ({ onToast }) => {
  const [health, setHealth] = useState<AdminSystemHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clearingCache, setClearingCache] = useState(false);
  const [repairingImages, setRepairingImages] = useState(false);
  const [offloading, setOffloading] = useState(false);

  const loadHealth = useCallback(async (signal?: AbortSignal, refresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.getSystemHealth(signal, refresh);
      setHealth(data);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Unable to fetch system health.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadHealth(controller.signal, false);
    return () => controller.abort();
  }, [loadHealth]);

  const handleClearCache = async () => {
    setClearingCache(true);
    try {
      const res = await adminService.clearSystemCache();
      onToast({
        title: 'API & Media Caches Cleared',
        description: `Refreshed catalog & image caches at ${new Date(res.clearedAt).toLocaleTimeString('en-IN')}.`,
        variant: 'gold',
      });
      await loadHealth(undefined, true);
    } catch (err) {
      onToast({
        title: 'Cache clear failed',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setClearingCache(false);
    }
  };

  const handleRepairImages = async () => {
    setRepairingImages(true);
    try {
      const res = await adminService.repairFailedImages(40);
      onToast({
        title: 'Failed Images Repaired',
        description: `Recovered ${res.repaired}, retired ${res.archivedDead} broken slots, ${res.remainingFailed} remaining.`,
        variant: 'gold',
      });
      await loadHealth(undefined, true);
    } catch (err) {
      onToast({
        title: 'Image repair failed',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setRepairingImages(false);
    }
  };

  const handleOffloadToFirestore = async () => {
    setOffloading(true);
    try {
      const res = await adminService.offloadToFirestore();
      const s = res.summary;
      onToast({
        title: res.ok
          ? 'Zero-Loss Offload to Firestore Complete'
          : 'Offload Skipped',
        description: s.skippedReason
          ? s.skippedReason
          : `Offloaded ${s.payloadsOffloaded} payloads, ${s.logsArchived} logs, ${s.analyticsArchived} events & ${s.notificationsArchived} notifications (Neon: ${s.neonBeforeMb} -> ${s.neonAfterMb} MB).`,
        variant: res.ok ? 'gold' : 'error',
      });
      await loadHealth(undefined, true);
    } catch (err) {
      onToast({
        title: 'Firestore offload failed',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setOffloading(false);
    }
  };

  const warnings = health?.warnings ?? [];
  const platforms = health?.platforms;
  const failover = health?.failover;

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#111111] flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#9E7722]" />
            System Health &amp; Infrastructure Quotas
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Live capacity monitoring &amp; pre-breakage alerts for Neon Postgres, Vercel, GitHub, media storage &amp; sync.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {health && health.catalog.images.failed > 0 && (
            <button
              type="button"
              disabled={repairingImages}
              onClick={() => void handleRepairImages()}
              className="px-3.5 h-9 rounded-lg gold-shimmer-btn text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${repairingImages ? 'animate-spin' : ''}`} />
              {repairingImages ? 'Repairing Images...' : `Repair Images (${health.catalog.images.failed})`}
            </button>
          )}
          <button
            type="button"
            disabled={clearingCache}
            onClick={() => void handleClearCache()}
            className="px-3.5 h-9 rounded-lg bg-white border border-[#E6E2D8] text-xs font-bold text-zinc-700 hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#9E7722]" />
            {clearingCache ? 'Clearing...' : 'Clear Catalog Cache'}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadHealth(undefined, true)}
            className="px-3.5 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Run Probe
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-700 font-medium">
          {error}
        </div>
      )}

      {loading && !health ? (
        <div className="bg-white rounded-xl border border-[#E6E2D8] p-8 text-center text-xs text-zinc-500">
          Probing Neon Postgres, Vercel, GitHub, Redis &amp; storage quotas...
        </div>
      ) : health ? (
        <>
          {/* Overall Status Banner */}
          <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
            <div className="flex items-center gap-3">
              {health.status === 'healthy' ? (
                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              ) : health.status === 'critical' ? (
                <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-700">
                  <XCircle className="w-5 h-5" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
                  <ShieldAlert className="w-5 h-5" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-extrabold text-[#111111] uppercase tracking-wide">
                    Platform Status: {health.status}
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      health.status === 'healthy'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : health.status === 'critical'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {health.runtime.environment}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Last checked {new Date(health.timestamp).toLocaleTimeString('en-IN')} • Uptime{' '}
                  {formatUptime(health.runtime.uptimeSeconds)} • Node {health.runtime.nodeVersion}
                </p>
              </div>
            </div>
            <div className="text-right text-xs">
              <p className="font-bold text-[#111111]">
                Heap {health.runtime.heapUsedMb} / {health.runtime.heapTotalMb} MB
              </p>
              <p className="text-zinc-500">RSS {health.runtime.memoryRssMb} MB</p>
            </div>
          </div>

          {/* Pre-Breakage Warnings Banner */}
          {warnings.length > 0 ? (
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#111111] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Pre-Breakage Alerts ({warnings.length})
                </h3>
                <span className="text-[11px] font-semibold text-zinc-500">
                  Warn at ≥70% • Critical at ≥85%
                </span>
              </div>
              <div className="space-y-2.5">
                {warnings.map((w) => (
                  <div
                    key={w.id}
                    className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      w.severity === 'critical'
                        ? 'bg-red-50/70 border-red-200 text-red-900'
                        : w.severity === 'warning'
                          ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                          : 'bg-[#FAF9F6] border-[#E6E2D8] text-zinc-800'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                            w.severity === 'critical'
                              ? 'bg-red-600 text-white'
                              : w.severity === 'warning'
                                ? 'bg-amber-500 text-white'
                                : 'bg-zinc-700 text-white'
                          }`}
                        >
                          {w.platform}
                        </span>
                        <p className="text-xs font-extrabold">{w.title}</p>
                      </div>
                      <p className="text-[11px] opacity-90">{w.detail}</p>
                    </div>
                    <p className="text-[11px] font-semibold shrink-0 sm:text-right max-w-xs">
                      Action: {w.actionHint}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                All Neon, Vercel, GitHub &amp; storage quotas are well below warning thresholds (&lt;70% used).
              </div>
              <span className="text-[11px] text-emerald-700 font-semibold hidden sm:inline">
                Zero pre-breakage risks
              </span>
            </div>
          )}

          {/* Platform Storage & Quota Cards */}
          {platforms && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Neon Postgres Card */}
              <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#111111] flex items-center gap-2">
                    <Database className="w-4 h-4 text-[#9E7722]" />
                    Neon PostgreSQL Storage
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusPillClasses(
                      platforms.neon.status
                    )}`}
                  >
                    {statusLabel(platforms.neon.status)} • {platforms.neon.usedPercent}%
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <p className="text-2xl font-extrabold text-[#111111]">
                    {formatMbOrGb(platforms.neon.usedMb)}{' '}
                    <span className="text-xs font-semibold text-zinc-500">
                      used of {formatMbOrGb(platforms.neon.limitMb)}
                    </span>
                  </p>
                  <span className="text-xs font-bold text-emerald-700">
                    {formatMbOrGb(platforms.neon.remainingMb)} left
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#EFECE4] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColorClasses(
                      platforms.neon.status
                    )}`}
                    style={{ width: `${Math.max(2, Math.min(100, platforms.neon.usedPercent))}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                  <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                    <p className="text-zinc-500">Plan</p>
                    <p className="font-bold text-[#111111] truncate">{platforms.neon.planLabel}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                    <p className="text-zinc-500">Dead Tuples</p>
                    <p className="font-bold text-[#111111]">
                      {platforms.neon.totalDeadTuples.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                    <p className="text-zinc-500">
                      {platforms.neon.computeHoursUsed !== null ? 'Compute' : 'Archived'}
                    </p>
                    <p className="font-bold text-[#111111]">
                      {platforms.neon.computeHoursUsed !== null
                        ? `${platforms.neon.computeHoursUsed} CU-h`
                        : `${health.catalog.archivedProducts} rows`}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-zinc-500">{platforms.neon.note}</p>
              </div>

              {/* Cloud Firestore Storage Card */}
              {platforms.firestore && (
                <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[#111111] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#9E7722]" />
                      Cloud Firestore Storage
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusPillClasses(
                        platforms.firestore.status
                      )}`}
                    >
                      {platforms.firestore.reachable
                        ? `${statusLabel(platforms.firestore.status)} • ${platforms.firestore.usedPercent}%`
                        : platforms.firestore.configured
                          ? 'Degraded'
                          : 'Fallback'}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <p className="text-2xl font-extrabold text-[#111111]">
                      {platforms.firestore.usedMb < 1
                        ? `${platforms.firestore.usedKb} KB`
                        : formatMbOrGb(platforms.firestore.usedMb)}{' '}
                      <span className="text-xs font-semibold text-zinc-500">
                        used of {formatMbOrGb(platforms.firestore.limitMb)}
                      </span>
                    </p>
                    <span className="text-xs font-bold text-emerald-700">
                      {formatMbOrGb(platforms.firestore.remainingMb)} left
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#EFECE4] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColorClasses(
                        platforms.firestore.status
                      )}`}
                      style={{
                        width: `${Math.max(2, Math.min(100, platforms.firestore.usedPercent))}%`,
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                    <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                      <p className="text-zinc-500">Support Chats</p>
                      <p className="font-bold text-[#111111]">
                        {platforms.firestore.chatThreadsCount} ({platforms.firestore.chatMessagesCount} msgs)
                      </p>
                    </div>
                    <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                      <p className="text-zinc-500">Product Reviews</p>
                      <p className="font-bold text-[#111111]">
                        {platforms.firestore.reviewsCount} docs
                      </p>
                    </div>
                    <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                      <p className="text-zinc-500">Spark Daily Cap</p>
                      <p className="font-bold text-[#111111]">
                        {(platforms.firestore.dailyFreeReads / 1000).toFixed(0)}k R / {(platforms.firestore.dailyFreeWrites / 1000).toFixed(0)}k W
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    {platforms.firestore.projectId ? `Project ${platforms.firestore.projectId} • ` : ''}
                    {platforms.firestore.note}
                  </p>
                </div>
              )}

              {/* Vercel Serverless Card */}
              <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#111111] flex items-center gap-2">
                    <Cloud className="w-4 h-4 text-[#9E7722]" />
                    Vercel Hosting &amp; Runtime
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusPillClasses(
                      platforms.vercel.status
                    )}`}
                  >
                    {platforms.vercel.runningOnVercel ? 'Serverless Live' : 'Local Runtime'} •{' '}
                    {platforms.vercel.region}
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <p className="text-2xl font-extrabold text-[#111111]">
                    {formatMbOrGb(platforms.vercel.tmpUsedMb)}{' '}
                    <span className="text-xs font-semibold text-zinc-500">
                      /tmp used of {formatMbOrGb(platforms.vercel.tmpLimitMb)}
                    </span>
                  </p>
                  <span className="text-xs font-bold text-emerald-700">
                    {formatMbOrGb(platforms.vercel.tmpRemainingMb)} left
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#EFECE4] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColorClasses(
                      platforms.vercel.status
                    )}`}
                    style={{
                      width: `${Math.max(2, Math.min(100, platforms.vercel.tmpUsedPercent))}%`,
                    }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                  <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                    <p className="text-zinc-500">API Timeout</p>
                    <p className="font-bold text-[#111111]">
                      {platforms.vercel.maxDurationSeconds}s max
                    </p>
                  </div>
                  <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                    <p className="text-zinc-500">Payload Cap</p>
                    <p className="font-bold text-[#111111]">
                      {platforms.vercel.payloadLimitMb} MB
                    </p>
                  </div>
                  <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                    <p className="text-zinc-500">Hobby Transfer</p>
                    <p className="font-bold text-[#111111]">
                      {platforms.vercel.monthlyTransferLimitGb} GB/mo
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-zinc-500">
                  {platforms.vercel.commitSha ? `Commit ${platforms.vercel.commitSha} • ` : ''}
                  {platforms.vercel.note}
                </p>
              </div>

              {/* GitHub Repository Card */}
              <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#111111] flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-[#9E7722]" />
                    GitHub Repository ({platforms.github.repo})
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusPillClasses(
                      platforms.github.status
                    )}`}
                  >
                    {platforms.github.reachable
                      ? `${statusLabel(platforms.github.status)} • ${platforms.github.usedPercent}%`
                      : 'Offline/Cached'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <p className="text-2xl font-extrabold text-[#111111]">
                    {platforms.github.reachable ? formatMbOrGb(platforms.github.usedMb) : '—'}{' '}
                    <span className="text-xs font-semibold text-zinc-500">
                      used of {formatMbOrGb(platforms.github.limitMb)} soft cap
                    </span>
                  </p>
                  <span className="text-xs font-bold text-emerald-700">
                    {platforms.github.reachable
                      ? `${formatMbOrGb(platforms.github.remainingMb)} left`
                      : 'Unavailable'}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#EFECE4] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColorClasses(
                      platforms.github.status
                    )}`}
                    style={{
                      width: `${Math.max(2, Math.min(100, platforms.github.usedPercent))}%`,
                    }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                  <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                    <p className="text-zinc-500">Branch</p>
                    <p className="font-bold text-[#111111]">{platforms.github.defaultBranch}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                    <p className="text-zinc-500">Visibility</p>
                    <p className="font-bold text-[#111111] capitalize">
                      {platforms.github.visibility}
                    </p>
                  </div>
                  <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                    <p className="text-zinc-500">Last Push</p>
                    <p className="font-bold text-[#111111]">
                      {platforms.github.lastPushedAt
                        ? new Date(platforms.github.lastPushedAt).toLocaleDateString('en-IN')
                        : '—'}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-zinc-500">{platforms.github.note}</p>
              </div>

              {/* File & Image Cache Storage Card */}
              <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#111111] flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-[#9E7722]" />
                    Image Cache &amp; Disk Capacity
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusPillClasses(
                      platforms.fileStorage.status
                    )}`}
                  >
                    {platforms.fileStorage.mode === 'vercel-ephemeral-tmp'
                      ? 'Ephemeral /tmp'
                      : 'Host Drive'}{' '}
                    • {platforms.fileStorage.usedPercent}%
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <p className="text-2xl font-extrabold text-[#111111]">
                    {formatMbOrGb(platforms.fileStorage.imageCacheMb)}{' '}
                    <span className="text-xs font-semibold text-zinc-500">
                      ({platforms.fileStorage.cachedFileCount.toLocaleString('en-IN')} files)
                    </span>
                  </p>
                  <span className="text-xs font-bold text-emerald-700">
                    {platforms.fileStorage.hostDiskFreeGb !== null
                      ? `${platforms.fileStorage.hostDiskFreeGb} GB free`
                      : `${formatMbOrGb(platforms.fileStorage.remainingMb)} left`}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#EFECE4] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColorClasses(
                      platforms.fileStorage.status
                    )}`}
                    style={{
                      width: `${Math.max(2, Math.min(100, platforms.fileStorage.usedPercent))}%`,
                    }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                  <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                    <p className="text-zinc-500">Drive Free</p>
                    <p className="font-bold text-[#111111]">
                      {platforms.fileStorage.hostDiskFreeGb !== null
                        ? `${platforms.fileStorage.hostDiskFreeGb} GB`
                        : 'Ephemeral'}
                    </p>
                  </div>
                  <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                    <p className="text-zinc-500">Drive Total</p>
                    <p className="font-bold text-[#111111]">
                      {platforms.fileStorage.hostDiskTotalGb !== null
                        ? `${platforms.fileStorage.hostDiskTotalGb} GB`
                        : `${platforms.fileStorage.limitMb} MB`}
                    </p>
                  </div>
                  <div className="p-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                    <p className="text-zinc-500">Failed Media</p>
                    <p
                      className={`font-bold ${
                        health.catalog.images.failed > 50 ? 'text-amber-700' : 'text-[#111111]'
                      }`}
                    >
                      {health.catalog.images.failed}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-zinc-500 truncate" title={platforms.fileStorage.directory}>
                  Storage path: <code className="bg-zinc-100 px-1 rounded">{platforms.fileStorage.directory}</code>
                </p>
              </div>
            </div>
          )}

          {/* Emergency Neon -> Firestore Storage Failover */}
          {failover && (
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-[#111111]">
                      Neon → Cloud Firestore Emergency Failover
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        !failover.configured
                          ? 'bg-zinc-100 text-zinc-600 border-zinc-200'
                          : failover.active
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {!failover.configured
                        ? 'Disabled (No Firebase)'
                        : failover.active
                          ? `ACTIVE (Neon ≥${failover.thresholdPct}%)`
                          : `Standby (Triggers at ${failover.thresholdPct}%)`}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500">
                    Automatically shifts heavy MakerWorld JSON payloads, cold sync logs, analytics events &amp; leads into Cloud Firestore when Neon hits {failover.thresholdPct}% (stops at {failover.firestoreCeilingPct}% Firestore) — deterministic IDs + verify-before-trim ensure zero data loss &amp; zero duplication.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={offloading || !failover.configured}
                  onClick={() => void handleOffloadToFirestore()}
                  className="px-3.5 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Database className="w-3.5 h-3.5" />
                  {offloading ? 'Offloading...' : 'Safe Offload to Firestore'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-[11px]">
                <div className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                  <p className="text-zinc-500">Model Payloads</p>
                  <p className="text-sm font-extrabold text-[#111111]">
                    {failover.offloadedPayloadsCount.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                  <p className="text-zinc-500">Sync Logs Archived</p>
                  <p className="text-sm font-extrabold text-[#111111]">
                    {failover.archivedLogsCount.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                  <p className="text-zinc-500">Analytics Spilled</p>
                  <p className="text-sm font-extrabold text-[#111111]">
                    {failover.spilledAnalyticsCount.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                  <p className="text-zinc-500">Leads Spilled</p>
                  <p className="text-sm font-extrabold text-[#111111]">
                    {failover.spilledLeadsCount.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                  <p className="text-zinc-500">Notifs Archived</p>
                  <p className="text-sm font-extrabold text-[#111111]">
                    {failover.archivedNotificationsCount.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Core Services Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-800 flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#9E7722]" />
                  PostgreSQL Latency
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${
                    health.services.postgres.ok
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-red-50 text-red-700 border-red-200'
                  }`}
                >
                  {health.services.postgres.ok ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <XCircle className="w-3 h-3" />
                  )}
                  {health.services.postgres.ok ? 'Connected' : 'Down'}
                </span>
              </div>
              <p className="text-2xl font-extrabold text-[#111111]">
                {health.services.postgres.latencyMs} ms
              </p>
              <p className="text-[11px] text-zinc-500">
                {health.services.postgres.error ?? 'Primary Neon transactional store responding normally.'}
              </p>
            </div>

            <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-800 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#9E7722]" />
                  Redis Cache &amp; Queue
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${
                    health.services.redis.configured === false
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : health.services.redis.ok
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {health.services.redis.configured === false
                    ? 'In-Memory Mode'
                    : health.services.redis.ok
                      ? 'Connected'
                      : 'Degraded'}
                </span>
              </div>
              <p className="text-2xl font-extrabold text-[#111111]">
                {health.services.redis.configured === false
                  ? 'Optional'
                  : `${health.services.redis.latencyMs} ms`}
              </p>
              <p className="text-[11px] text-zinc-500">
                {health.services.redis.configured === false
                  ? 'Redis not configured; in-memory response caching active.'
                  : health.services.redis.error ?? 'In-memory BullMQ & cache ping healthy.'}
              </p>
            </div>

            <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-800 flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-[#9E7722]" />
                  Live Storefront Catalog
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 text-zinc-700">
                  {health.catalog.publishedProducts} Live
                </span>
              </div>
              <p className="text-2xl font-extrabold text-[#111111]">
                {health.catalog.images.cached} images
              </p>
              <p className="text-[11px] text-zinc-500">
                {health.catalog.images.pending} pending • {health.catalog.images.failed} failed •{' '}
                {health.catalog.unavailableProducts} out of stock
              </p>
            </div>

            <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-800 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#9E7722]" />
                  Firestore (Chats &amp; Reviews)
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${
                    !health.services.firestore?.configured
                      ? 'bg-zinc-100 text-zinc-600 border-zinc-200'
                      : health.services.firestore.ok
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {!health.services.firestore?.configured
                    ? 'Postgres Mode'
                    : health.services.firestore.ok
                      ? 'Connected'
                      : 'Degraded'}
                </span>
              </div>
              <p className="text-2xl font-extrabold text-[#111111]">
                {health.services.firestore?.configured
                  ? `${health.services.firestore.latencyMs} ms`
                  : 'Off'}
              </p>
              <p className="text-[11px] text-zinc-500">
                {health.services.firestore?.configured
                  ? health.services.firestore.ok
                    ? 'Live support_chats & product_reviews active (1 GiB Spark free tier).'
                    : health.services.firestore.error ?? 'Firestore unreachable.'
                  : 'Set FIREBASE_* env vars to store chats & reviews in Cloud Firestore.'}
              </p>
            </div>
          </div>

          {/* Neon Top Tables Breakdown */}
          {platforms && platforms.neon.topTables.length > 0 && (
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#111111]">
                  Neon Database Table Storage Breakdown
                </h3>
                <span className="text-[11px] text-zinc-500 font-semibold">
                  Top {platforms.neon.topTables.length} tables by size
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#EFECE4] text-[11px] text-zinc-500">
                      <th className="py-2 pr-3 font-bold">Table</th>
                      <th className="py-2 px-3 font-bold text-right">Live Rows</th>
                      <th className="py-2 px-3 font-bold text-right">Dead Rows</th>
                      <th className="py-2 pl-3 font-bold text-right">Size</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5F2EA]">
                    {platforms.neon.topTables.map((t) => (
                      <tr key={t.tableName}>
                        <td className="py-2 pr-3 font-mono text-[11px] font-semibold text-[#111111]">
                          {t.tableName}
                        </td>
                        <td className="py-2 px-3 text-right text-zinc-700">
                          {t.liveRows.toLocaleString('en-IN')}
                        </td>
                        <td
                          className={`py-2 px-3 text-right ${
                            t.deadRows > 1000 ? 'text-amber-700 font-bold' : 'text-zinc-500'
                          }`}
                        >
                          {t.deadRows.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2 pl-3 text-right font-bold text-[#111111]">
                          {formatMbOrGb(t.totalMb)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Sync & Security Panels */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
              <h3 className="text-sm font-bold text-[#111111]">MakerWorld &amp; Catalog Sync Pipeline</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                  <p className="text-zinc-500">Runs (Last 24h)</p>
                  <p className="text-lg font-extrabold text-[#111111]">{health.sync.runs24h}</p>
                </div>
                <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                  <p className="text-zinc-500">Failed (Last 24h)</p>
                  <p
                    className={`text-lg font-extrabold ${
                      health.sync.failedRuns24h > 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {health.sync.failedRuns24h}
                  </p>
                </div>
              </div>
              <div className="text-xs space-y-1.5 text-zinc-600 pt-1">
                <p>
                  <strong className="text-[#111111]">FetchLayer Key:</strong>{' '}
                  {health.sync.providers.fetchlayerConfigured ? 'Configured' : 'Missing'} •{' '}
                  <strong className="text-[#111111]">Sketchfab:</strong>{' '}
                  {health.sync.providers.sketchfabConfigured ? 'Configured' : 'Optional/Off'}
                </p>
                <p>
                  <strong className="text-[#111111]">Embedded Worker:</strong>{' '}
                  {health.sync.embeddedWorkerEnabled ? 'Active' : 'Manual/External'} • Cron{' '}
                  <code className="bg-zinc-100 px-1.5 py-0.5 rounded">{health.sync.cronExpression}</code>
                </p>
                {health.sync.lastSucceededAt && (
                  <p>
                    <strong className="text-[#111111]">Last Good Sync:</strong>{' '}
                    {new Date(health.sync.lastSucceededAt).toLocaleString('en-IN')}
                  </p>
                )}
                {health.sync.lastErrorMessage && (
                  <p className="text-red-700 bg-red-50 border border-red-200 rounded-lg p-2 text-[11px]">
                    Latest Sync Error: {health.sync.lastErrorMessage}
                  </p>
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
              <h3 className="text-sm font-bold text-[#111111]">Security, Sessions &amp; Guardrails</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                  <p className="text-zinc-500">Active Sessions</p>
                  <p className="text-lg font-extrabold text-[#111111]">
                    {health.security.activeSessions}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#EFECE4]">
                  <p className="text-zinc-500">Tamper Blocks (24h)</p>
                  <p
                    className={`text-lg font-extrabold ${
                      health.security.violations24h > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {health.security.violations24h}
                  </p>
                </div>
              </div>
              <div className="text-xs space-y-1.5 text-zinc-600 pt-1">
                <p>
                  <strong className="text-[#111111]">Admin RBAC Enforcement:</strong>{' '}
                  {health.security.requireAdminAuth ? 'Strict JWT Admin Required' : 'Studio Open Mode'}
                </p>
                <p>
                  <strong className="text-[#111111]">Banned Accounts:</strong>{' '}
                  {health.security.bannedUsers} •{' '}
                  <strong className="text-[#111111]">Open Support Chats:</strong>{' '}
                  {health.security.openSupportChats}
                </p>
                <p>
                  <strong className="text-[#111111]">Customer Reviews:</strong>{' '}
                  {health.catalog.reviewsCount} • <strong className="text-[#111111]">Quotes:</strong>{' '}
                  {health.catalog.customQuotes}
                </p>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
