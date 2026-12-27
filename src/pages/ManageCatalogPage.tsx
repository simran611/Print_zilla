import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RotateCcw, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AdminAuthGate } from '../components/admin/AdminAuthGate';
import { EmptyState, ErrorState } from '../components/common/EmptyState';
import { adminService, type AdminAuthSession } from '../services/adminService';
import {
  ownerCatalogService,
  type OwnerCatalogItem,
} from '../services/ownerCatalogService';
import { formatINR } from '../utils/format';

export const ManageCatalogPage: React.FC = () => {
  const [adminSession, setAdminSession] = useState<AdminAuthSession | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [items, setItems] = useState<OwnerCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tab, setTab] = useState<'active' | 'removed'>('active');

  useEffect(() => {
    const controller = new AbortController();
    adminService
      .checkSession(controller.signal)
      .then((session) => {
        if (!controller.signal.aborted) {
          setAdminSession(session);
          setCheckingAuth(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAdminSession(null);
          setCheckingAuth(false);
        }
      });
    return () => controller.abort();
  }, []);

  const loadItems = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const list = await ownerCatalogService.listProducts(signal);
      if (!signal?.aborted) {
        setItems(list);
        setLoading(false);
      }
    } catch (err) {
      if (!signal?.aborted) {
        setError(err instanceof Error ? err.message : 'Unable to load catalog items.');
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!adminSession?.authenticated) return;
    const controller = new AbortController();
    void loadItems(controller.signal);
    return () => controller.abort();
  }, [adminSession, loadItems]);

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] text-xs font-bold text-zinc-500">
        Verifying administrator session...
      </div>
    );
  }

  if (!adminSession?.authenticated) {
    return <AdminAuthGate onAuthenticated={(session) => setAdminSession(session)} />;
  }

  const handleRemove = async (id: string) => {
    setBusyId(id);
    try {
      await ownerCatalogService.removeProduct(id);
      setItems((prev) =>
        prev.map((p) => (p.id === id ? { ...p, publishStatus: 'ARCHIVED' } : p))
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (id: string) => {
    setBusyId(id);
    try {
      await ownerCatalogService.restoreProduct(id);
      await loadItems();
    } finally {
      setBusyId(null);
    }
  };

  const activeItems = items.filter((p) => p.publishStatus !== 'ARCHIVED');
  const removedItems = items.filter((p) => p.publishStatus === 'ARCHIVED');
  const visible = tab === 'active' ? activeItems : removedItems;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E6E2D8] pb-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#9E7722]">
            Owner Storefront Control
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111111] mt-1">
            MakerWorld Auto-Synced Catalogue
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            All imported MakerWorld designs publish automatically without manual review. Remove any
            item below to hide it from customers permanently across future syncs.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void adminService.logout().then(() => setAdminSession(null))}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-[#FAF9F6] text-zinc-700 border border-[#E6E2D8] hover:border-[#C69A3B] transition cursor-pointer"
          >
            Sign Out
          </button>
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
              tab === 'active'
                ? 'bg-[#111111] text-[#EAD28B]'
                : 'bg-[#FAF9F6] text-zinc-600 border border-[#E6E2D8]'
            }`}
          >
            Live ({activeItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('removed')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
              tab === 'removed'
                ? 'bg-[#111111] text-[#EAD28B]'
                : 'bg-[#FAF9F6] text-zinc-600 border border-[#E6E2D8]'
            }`}
          >
            Removed ({removedItems.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-20 rounded-xl bg-zinc-100 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <ErrorState title="Catalog Manager Error" message={error} onRetry={() => void loadItems()} />
      ) : visible.length === 0 ? (
        <EmptyState
          title={tab === 'active' ? 'No active synced products' : 'No removed products'}
          description={
            tab === 'active'
              ? 'Run MakerWorld sync to populate live products automatically.'
              : 'Products you remove from the storefront appear here.'
          }
          actionLabel="VIEW SHOP"
          actionTo="/shop"
        />
      ) : (
        <div className="divide-y divide-[#E6E2D8] rounded-2xl border border-[#E6E2D8] bg-white overflow-hidden">
          {visible.map((item) => (
            <div
              key={item.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4 min-w-0">
                <img
                  src={item.thumbnailUrl ?? '/images/hero-showcase.jpg'}
                  alt={item.name}
                  className="w-16 h-16 rounded-xl object-cover border border-[#E6E2D8] shrink-0 bg-[#FAF9F6]"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/product/${item.slug}`}
                      className="text-sm sm:text-base font-bold text-[#111111] hover:text-[#9E7722] truncate"
                    >
                      {item.name}
                    </Link>
                    {item.licenseType && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF9F6] border border-[#E6E2D8] text-zinc-700">
                        {item.licenseType}
                      </span>
                    )}
                    {item.needsSpecReview && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
                        Fallback/Low Filament Spec
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500">
                    {item.categoryName} • {formatINR(item.priceInr)} • {item.variantsCount} variants
                    {item.creatorName ? ` • by ${item.creatorName}` : ''}
                  </p>
                  {item.makerworldUrl && (
                    <a
                      href={item.makerworldUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9E7722] hover:underline"
                    >
                      {item.makerworldModelId?.startsWith('sf-')
                        ? `Sketchfab #${item.makerworldModelId.replace(/^sf-/, '').slice(0, 8)}`
                        : `MakerWorld #${item.makerworldModelId}`}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.publishStatus !== 'ARCHIVED' ? (
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleRemove(item.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 disabled:opacity-50 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {busyId === item.id ? 'Removing...' : 'Remove'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleRestore(item.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-[#FAF9F6] text-[#111111] border border-[#E6E2D8] hover:border-[#C69A3B] disabled:opacity-50 transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {busyId === item.id ? 'Restoring...' : 'Restore'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
