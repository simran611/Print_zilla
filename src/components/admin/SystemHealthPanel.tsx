import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { adminService, type AdminSystemHealth } from '../../services/adminService';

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

export const SystemHealthPanel: React.FC<Props> = ({ onToast }) => {
  const [health, setHealth] = useState<AdminSystemHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  const loadHealth = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.getSystemHealth(signal);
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
    void loadHealth(controller.signal);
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
      await loadHealth();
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

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#111111] flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#9E7722]" />
            System Health &amp; Infrastructure
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Live telemetry for PostgreSQL, Redis, Node runtime, MakerWorld sync pipeline &amp; security.
          </p>
        </div>
        <div className="flex items-center gap-2">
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
            onClick={() => void loadHealth()}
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
          Probing database, Redis &amp; runtime telemetry...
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

          {/* Core Services Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-800 flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#9E7722]" />
                  PostgreSQL Database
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
                {health.services.postgres.error ?? 'Primary transactional store responding normally.'}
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
                  Catalog &amp; Media Storage
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 text-zinc-700">
                  {health.catalog.publishedProducts} Live
                </span>
              </div>
              <p className="text-2xl font-extrabold text-[#111111]">
                {health.catalog.images.cached} cached
              </p>
              <p className="text-[11px] text-zinc-500">
                {health.catalog.images.pending} pending • {health.catalog.images.failed} failed •{' '}
                {health.catalog.unavailableProducts} out of stock
              </p>
            </div>
          </div>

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
