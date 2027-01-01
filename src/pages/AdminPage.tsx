import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  Box,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCode2,
  Globe,
  Home,
  Inbox,
  Layers,
  Link2,
  Package,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShoppingBag,
  Star,
  Trash2,
  Tag,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AdminAuthGate } from '../components/admin/AdminAuthGate';
import { ChatsAnalyticsPanel } from '../components/admin/ChatsAnalyticsPanel';
import { FeedbackLeadsPanel } from '../components/admin/FeedbackLeadsPanel';
import { MarketplaceOpsPanel } from '../components/admin/MarketplaceOpsPanel';
import { PartnersPanel } from '../components/admin/PartnersPanel';
import { SettingsPanel } from '../components/admin/SettingsPanel';
import { SystemHealthPanel } from '../components/admin/SystemHealthPanel';
import { BrandLogo } from '../components/common/BrandLogo';
import { useStore } from '../context/StoreContext';
import {
  adminService,
  downloadAdminFile,
  type AdminAuthSession,
  type AdminCustomQuote,
  type AdminCustomer,
  type AdminInfrastructureWarning,
  type AdminNotificationItem,
  type AdminOrder,
  type AdminOrderItem,
  type AdminOverviewResponse,
  type AdminProductDetail,
  type AdminProductVariantTier,
  type AdminSyncLog,
  type AdminSyncSource,
} from '../services/adminService';
import { ownerCatalogService, type OwnerCatalogItem } from '../services/ownerCatalogService';
import { formatINR } from '../utils/format';

type AdminTab =
  | 'home'
  | 'orders'
  | 'quotes'
  | 'products'
  | 'customers'
  | 'sync'
  | 'discounts'
  | 'ops'
  | 'analytics'
  | 'feedback'
  | 'partners'
  | 'health'
  | 'settings';
type OrderFilterTab = 'ALL' | 'UNFULFILLED' | 'PAID' | 'PENDING_PAYMENT' | 'CANCELLED';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusPillClass(status: string): string {
  switch (status) {
    case 'DELIVERED':
    case 'PAID':
    case 'COMPLETED':
    case 'SUCCEEDED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'PRINTING':
    case 'QUALITY_INSPECTION':
    case 'SHIPPED':
    case 'IN_PRODUCTION':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'CANCELLED':
    case 'FAILED':
      return 'bg-red-50 text-red-700 border-red-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}

export const AdminPage: React.FC<{ initialTab?: AdminTab }> = ({ initialTab = 'home' }) => {
  const { pushToast } = useStore();
  const [adminSession, setAdminSession] = useState<AdminAuthSession | null>(null);
  const [checkingAdminSession, setCheckingAdminSession] = useState(true);

  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [globalSearch, setGlobalSearch] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [healthWarnings, setHealthWarnings] = useState<AdminInfrastructureWarning[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [orderFilter, setOrderFilter] = useState<OrderFilterTab>('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);

  const [quotes, setQuotes] = useState<AdminCustomQuote[]>([]);
  const [products, setProducts] = useState<OwnerCatalogItem[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [productTab, setProductTab] = useState<'active' | 'review' | 'removed'>('active');
  const [productSearch, setProductSearch] = useState('');
  const [editingProduct, setEditingProduct] = useState<AdminProductDetail | null>(null);
  const [editProductName, setEditProductName] = useState('');
  const [editProductPrice, setEditProductPrice] = useState('');
  const [editProductDiscount, setEditProductDiscount] = useState('0');
  const [editProductMrp, setEditProductMrp] = useState('');
  const [editProductWeight, setEditProductWeight] = useState('');
  const [editProductAvailable, setEditProductAvailable] = useState(true);
  const [editProductVariants, setEditProductVariants] = useState<AdminProductVariantTier[]>([]);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [syncSources, setSyncSources] = useState<AdminSyncSource[]>([]);
  const [syncLogs, setSyncLogs] = useState<AdminSyncLog[]>([]);
  const [adminAlerts, setAdminAlerts] = useState<AdminNotificationItem[]>([]);
  const [adminAlertsUnread, setAdminAlertsUnread] = useState(0);
  const [adminAlertsOpen, setAdminAlertsOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Order fulfillment + pricing editor state
  const [nextStatus, setNextStatus] = useState('PRINTING');
  const [nextPaymentStatus, setNextPaymentStatus] = useState<'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED'>('PENDING');
  const [editOrderDiscount, setEditOrderDiscount] = useState('0');
  const [editOrderDeliveryFee, setEditOrderDeliveryFee] = useState('0');
  const [editOrderItemPrices, setEditOrderItemPrices] = useState<Record<string, string>>({});
  const [editOrderItemNotes, setEditOrderItemNotes] = useState<Record<string, string>>({});
  const [courierName, setCourierName] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [statusNote, setStatusNote] = useState('');

  // Sync trigger & add-website state
  const [syncQueryBySource, setSyncQueryBySource] = useState<Record<string, string>>({});
  const [syncLimit, setSyncLimit] = useState<number>(20);
  const [collectionUrl, setCollectionUrl] = useState('');
  const [collectionStopWhenKnown, setCollectionStopWhenKnown] = useState(true);
  const [collectionFetchDetails, setCollectionFetchDetails] = useState(false);
  const [galleryEnrichStatus, setGalleryEnrichStatus] = useState<{
    mode: 'free_cache' | 'fetchlayer';
    processed: number;
    enrichedProducts: number;
    addedImages: number;
    creditsUsed: number;
    remainingSingleImageCount: number;
  } | null>(null);
  const [collectionSyncResult, setCollectionSyncResult] = useState<{
    collectionTitle?: string;
    modelsFetched: number;
    modelsCreated: number;
    modelsUpdated: number;
    modelsPublished: number;
    modelsSkippedExisting?: number;
    creditsOrRequestsUsed: number;
    nextCursor?: string;
    providerNotes?: string[];
    stoppedEarly?: boolean;
  } | null>(null);
  const [actionFigureSyncStatus, setActionFigureSyncStatus] = useState<{
    fetched: number;
    created: number;
    updated: number;
    published: number;
    credits: number;
    pages: number;
    hasMore: boolean;
  } | null>(null);
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteUrl, setNewSiteUrl] = useState('');
  const [newSiteQuery, setNewSiteQuery] = useState('3d print');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const withColdWakeRetry = async <T,>(fn: () => Promise<T>): Promise<T> => {
      try {
        return await fn();
      } catch {
        await new Promise((r) => setTimeout(r, 450));
        return fn();
      }
    };

    try {
      const [ovRes, ordRes, quoteRes, custRes, syncRes] = await Promise.allSettled([
        withColdWakeRetry(() => adminService.getOverview()),
        withColdWakeRetry(() => adminService.listOrders()),
        withColdWakeRetry(() => adminService.listCustomQuotes()),
        withColdWakeRetry(() => adminService.listCustomers()),
        withColdWakeRetry(() => adminService.getSyncSources()),
      ]);

      const failures: string[] = [];
      if (ovRes.status === 'fulfilled') {
        setOverview(ovRes.value);
      } else {
        failures.push(ovRes.reason instanceof Error ? ovRes.reason.message : 'Overview failed');
      }

      if (ordRes.status === 'fulfilled') {
        const ordList = ordRes.value;
        setOrders(ordList);
        setSelectedOrder((prev) =>
          prev ? ordList.find((o) => o.id === prev.id) ?? null : null
        );
      } else {
        failures.push(ordRes.reason instanceof Error ? ordRes.reason.message : 'Orders failed');
      }

      if (quoteRes.status === 'fulfilled') {
        setQuotes(quoteRes.value);
      } else {
        failures.push(quoteRes.reason instanceof Error ? quoteRes.reason.message : 'Quotes failed');
      }

      if (custRes.status === 'fulfilled') {
        setCustomers(custRes.value);
      } else {
        failures.push(custRes.reason instanceof Error ? custRes.reason.message : 'Customers failed');
      }

      if (syncRes.status === 'fulfilled') {
        setSyncSources(syncRes.value.sources);
        setSyncLogs(syncRes.value.logs);
      } else {
        failures.push(syncRes.reason instanceof Error ? syncRes.reason.message : 'Sync sources failed');
      }

      if (failures.length > 0) {
        setErrorMsg(failures[0]);
      }
      setLoading(false);

      void adminService
        .getAdminNotifications()
        .then((notifRes) => {
          setAdminAlerts(notifRes.items);
          setAdminAlertsUnread(notifRes.unreadCount);
        })
        .catch(() => {});

      void adminService
        .getSystemHealth()
        .then((h) => {
          setHealthWarnings(h.warnings ?? []);
        })
        .catch(() => {});

      // Load synced catalog without blocking Orders & Overview, while surfacing loading/retry properly
      setProductsLoading(true);
      setProductsError(null);
      void withColdWakeRetry(() => ownerCatalogService.listProducts())
        .then((list) => {
          setProducts(list);
          setProductsLoading(false);
        })
        .catch((err) => {
          setProductsError(
            err instanceof Error ? err.message : 'Unable to load synced products.'
          );
          setProductsLoading(false);
        });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load admin data.');
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    adminService
      .checkSession(controller.signal)
      .then((session) => {
        if (!controller.signal.aborted) {
          setAdminSession(session);
          setCheckingAdminSession(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAdminSession(null);
          setCheckingAdminSession(false);
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!adminSession?.authenticated) return;
    void loadAll();
  }, [adminSession, loadAll]);

  // Live auto-refresh sync sources & logs while viewing Sync Sources tab or during active sync
  useEffect(() => {
    const syncRunning = Boolean(busyKey?.startsWith('sync-'));
    if (tab !== 'sync' && !syncRunning) return;

    const refreshSyncFeed = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void adminService
        .getSyncSources()
        .then((res) => {
          setSyncSources(res.sources);
          setSyncLogs(res.logs);
        })
        .catch(() => {});
    };

    const interval = window.setInterval(refreshSyncFeed, syncRunning ? 3000 : 8000);
    document.addEventListener('visibilitychange', refreshSyncFeed);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshSyncFeed);
    };
  }, [tab, busyKey]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openOrderDetail = (order: AdminOrder) => {
    setSelectedOrder(order);
    setNextStatus(order.status === 'ORDER_PLACED' ? 'PRINTING' : order.status);
    setNextPaymentStatus(
      (order.paymentStatus as 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED') || 'PENDING'
    );
    setEditOrderDiscount(String(order.discountInr ?? 0));
    setEditOrderDeliveryFee(String(order.deliveryFeeInr ?? 0));
    setEditOrderItemPrices(
      Object.fromEntries(order.items.map((item) => [item.id, String(item.unitPriceInr)]))
    );
    setEditOrderItemNotes(
      Object.fromEntries(order.items.map((item) => [item.id, item.customNote ?? '']))
    );
    setCourierName(order.courierName ?? '');
    setTrackingNumber(order.trackingNumber ?? '');
    setStatusNote('');
    setTab('orders');
  };

  const handleUpdateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setBusyKey(`order-${selectedOrder.id}`);
    try {
      const parsedDiscount = Math.max(0, Number.parseInt(editOrderDiscount, 10) || 0);
      const parsedDelivery = Math.max(0, Number.parseInt(editOrderDeliveryFee, 10) || 0);
      const itemUpdates = selectedOrder.items.map((item) => ({
        id: item.id,
        unitPriceInr: Math.max(1, Number.parseInt(editOrderItemPrices[item.id] ?? '', 10) || item.unitPriceInr),
        customNote: editOrderItemNotes[item.id] ?? '',
      }));

      await adminService.updateOrder(selectedOrder.id, {
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
        discountInr: parsedDiscount,
        deliveryFeeInr: parsedDelivery,
        courierName: courierName.trim() || undefined,
        trackingNumber: trackingNumber.trim() || undefined,
        note: statusNote.trim() || undefined,
        itemUpdates,
      });
      pushToast({
        title: `Order ${selectedOrder.orderNumber} updated`,
        description: `Status, pricing & details saved cleanly.`,
        variant: 'gold',
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unable to update order',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const openProductEditor = async (item: OwnerCatalogItem) => {
    setBusyKey(`edit-open-${item.id}`);
    try {
      const detail = await adminService.getProductDetail(item.id);
      setEditingProduct(detail);
      setEditProductName(detail.name);
      setEditProductPrice(String(detail.priceInr));
      setEditProductDiscount(String(detail.discountPercent));
      setEditProductMrp(String(detail.mrpInr));
      setEditProductWeight(String(detail.weightGrams));
      setEditProductAvailable(detail.isAvailable);
      setEditProductVariants(detail.variants);
    } catch (err) {
      pushToast({
        title: 'Could not load product',
        description: err instanceof Error ? err.message : 'Failed to fetch product details',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleProductAvailability = async (item: OwnerCatalogItem) => {
    const nextAvailable = !(item.isAvailable ?? item.inStock ?? true);
    setBusyKey(`avail-${item.id}`);
    try {
      await adminService.updateProduct(item.id, { isAvailable: nextAvailable });
      pushToast({
        title: nextAvailable ? 'Marked Available' : 'Marked Not Available',
        description: `${item.name} is now ${nextAvailable ? 'in stock' : 'out of stock'}.`,
        variant: 'gold',
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Failed to update availability',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveProductEdit = async (e: React.FormEvent, resetToAutoPrice = false) => {
    e.preventDefault();
    if (!editingProduct) return;
    setBusyKey(`save-prod-${editingProduct.id}`);
    try {
      const parsedPrice = Math.max(1, Number.parseInt(editProductPrice, 10) || editingProduct.priceInr);
      const parsedDiscount = Math.min(90, Math.max(0, Number.parseInt(editProductDiscount, 10) || 0));
      const parsedMrp = Math.max(parsedPrice, Number.parseInt(editProductMrp, 10) || parsedPrice);
      const parsedWeight = Math.max(5, Math.min(5000, Number.parseInt(editProductWeight, 10) || editingProduct.weightGrams));

      await adminService.updateProduct(editingProduct.id, {
        name: editProductName.trim() || undefined,
        ...(resetToAutoPrice
          ? { resetToAutoPrice: true, weightGrams: parsedWeight, isAvailable: editProductAvailable }
          : {
              priceInr: parsedPrice,
              discountPercent: parsedDiscount,
              mrpInr: parsedMrp,
              weightGrams: parsedWeight,
              isAvailable: editProductAvailable,
              variantUpdates: editProductVariants.map((v) => ({
                sizeLabel: v.sizeLabel,
                priceInr: Math.max(1, v.priceInr),
                inStock: v.inStock,
              })),
            }),
      });
      pushToast({
        title: 'Product updated',
        description: resetToAutoPrice
          ? `${editProductName} reset to ₹5/gm studio pricing.`
          : `${editProductName} pricing & availability saved.`,
        variant: 'gold',
      });
      setEditingProduct(null);
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save product',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteCustomerReview = async (productId: string, reviewId: string) => {
    setBusyKey(`del-rev-${reviewId}`);
    try {
      await adminService.deleteProductReview(productId, reviewId);
      const refreshed = await adminService.getProductDetail(productId);
      setEditingProduct(refreshed);
      await loadAll();
      pushToast({ title: 'Review removed', variant: 'default' });
    } catch (err) {
      pushToast({
        title: 'Could not remove review',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDownloadOrderStl = async (item: AdminOrderItem) => {
    if (!item.printFileDownloadPath) {
      if (item.makerworldUrl) {
        window.open(item.makerworldUrl, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    setBusyKey(`dl-${item.id}`);
    try {
      await downloadAdminFile(
        item.printFileDownloadPath,
        item.printFileName ?? `${item.name.replace(/\s+/g, '-').toLowerCase()}.stl`
      );
      pushToast({ title: 'Print file downloaded', description: item.printFileName ?? item.name, variant: 'gold' });
    } catch (err) {
      pushToast({
        title: 'Download failed',
        description: err instanceof Error ? err.message : 'Could not download file',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAttachProductPrintFile = async (productId: string, file: File) => {
    setBusyKey(`upload-${productId}`);
    try {
      const dataBase64 = await fileToBase64(file);
      await adminService.attachProductPrintFile(productId, {
        fileName: file.name,
        dataBase64,
      });
      pushToast({
        title: '3D Print File Attached',
        description: `${file.name} is now ready to download for all orders of this product.`,
        variant: 'gold',
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Failed to attach STL/3MF file',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const clearStorefrontSwrCache = () => {
    if (typeof window === 'undefined') return;
    for (const storage of [window.localStorage, window.sessionStorage]) {
      for (let i = storage.length - 1; i >= 0; i -= 1) {
        const k = storage.key(i);
        if (
          k &&
          (k.startsWith('printora_swr_') ||
            k.startsWith('printora_nav_') ||
            k.startsWith('print_zilla_swr_') ||
            k.startsWith('print_zilla_nav_'))
        ) {
          storage.removeItem(k);
        }
      }
    }
  };

  const handleImportCollection = async (
    startCursor?: string,
    importAllPages = true,
    onlyNew = false
  ) => {
    const trimmed = collectionUrl.trim();
    if (!trimmed) return;
    setBusyKey(onlyNew ? 'sync-collection-new' : 'sync-collection');
    try {
      let cursor = startCursor;
      let page = 0;
      const maxPages = importAllPages ? 50 : 1;
      const seenCursors = new Set<string>();
      if (cursor) seenCursors.add(cursor);
      let aggTitle: string | undefined;
      let aggFetched = 0;
      let aggCreated = 0;
      let aggUpdated = 0;
      let aggPublished = 0;
      let aggSkippedExisting = 0;
      let aggCredits = 0;
      let stoppedEarly = false;
      const aggNotes: string[] = [];

      while (page < maxPages) {
        page += 1;
        const res = await adminService.syncCollection({
          collection: trimmed,
          limit: 30,
          cursor,
          fetchDetails: collectionFetchDetails,
          onlyNew,
        });
        const s = res.summary;
        if (!aggTitle && s.collectionTitle) aggTitle = s.collectionTitle;
        aggFetched += s.modelsFetched;
        aggCreated += s.modelsCreated;
        aggUpdated += s.modelsUpdated;
        aggPublished += s.modelsPublished;
        aggSkippedExisting += s.modelsSkippedExisting ?? 0;
        aggCredits += s.creditsOrRequestsUsed ?? 1;
        if (s.providerNotes?.length) aggNotes.push(...s.providerNotes);

        cursor = s.nextCursor;
        const pageAllExisting =
          onlyNew &&
          collectionStopWhenKnown &&
          s.modelsFetched > 0 &&
          (s.modelsSkippedExisting ?? 0) >= s.modelsFetched &&
          s.modelsCreated === 0;
        if (pageAllExisting) {
          stoppedEarly = true;
        }

        setCollectionSyncResult({
          collectionTitle: aggTitle,
          modelsFetched: aggFetched,
          modelsCreated: aggCreated,
          modelsUpdated: aggUpdated,
          modelsPublished: aggPublished,
          modelsSkippedExisting: aggSkippedExisting,
          creditsOrRequestsUsed: aggCredits,
          nextCursor: cursor,
          stoppedEarly,
          providerNotes: [...new Set(aggNotes)].slice(0, 4),
        });

        if (
          pageAllExisting ||
          !cursor ||
          !importAllPages ||
          seenCursors.has(cursor) ||
          s.modelsFetched === 0
        ) {
          break;
        }
        seenCursors.add(cursor);
      }

      clearStorefrontSwrCache();

      pushToast({
        title: aggTitle
          ? onlyNew
            ? `Synced New Models from "${aggTitle}"`
            : `Imported "${aggTitle}"`
          : onlyNew
          ? 'New Collection Models Synced'
          : 'MakerWorld Collection Imported',
        description: onlyNew
          ? `New Created ${aggCreated} • Skipped Already-Synced ${aggSkippedExisting} • Credits ${aggCredits}`
          : `Fetched ${aggFetched} • Created ${aggCreated} • Updated ${aggUpdated} • Published ${aggPublished}`,
        variant: aggCreated + aggUpdated > 0 ? 'gold' : 'default',
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Collection Import Failed',
        description: err instanceof Error ? err.message : 'Check that the MakerWorld collection is Public.',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleEnrichProductGalleries = async (
    mode: 'free_cache' | 'fetchlayer',
    batchLimit: number
  ) => {
    setBusyKey(`enrich-${mode}`);
    try {
      const res = await adminService.enrichProductGalleries({ mode, batchLimit });
      setGalleryEnrichStatus(res);
      clearStorefrontSwrCache();
      pushToast({
        title:
          mode === 'free_cache'
            ? 'Free Gallery Scan Complete'
            : 'Multi-Image Gallery Batch Complete',
        description: `Checked ${res.processed} • Updated ${res.enrichedProducts} models (+${res.addedImages} images) • Credits ${res.creditsUsed}`,
        variant: res.enrichedProducts > 0 ? 'gold' : 'default',
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Gallery Enrich Failed',
        description: err instanceof Error ? err.message : 'Unable to enrich product galleries.',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSyncActionFiguresList = async () => {
    setBusyKey('sync-action-figures-list');
    try {
      await adminService.syncActionFiguresBatch({ queries: [] }).catch(() => null);
      let cursor: string | undefined;
      let page = 0;
      const maxPages = 7;
      const seenCursors = new Set<string>();
      let aggFetched = 0;
      let aggCreated = 0;
      let aggUpdated = 0;
      let aggPublished = 0;
      let aggCredits = 0;

      while (page < maxPages) {
        page += 1;
        const res = await adminService.runSync({
          providerType: 'fetchlayer',
          query: 'action figure',
          sortBy: 'relevance',
          limit: 30,
          pages: 1,
          cursor,
          forceCategorySlug: 'anime-figures',
          markActionFigureFeatured: true,
        });
        const s = res.summary;
        aggFetched += s.modelsFetched;
        aggCreated += s.modelsCreated;
        aggUpdated += s.modelsUpdated;
        aggPublished += s.modelsPublished;
        aggCredits += s.creditsOrRequestsUsed ?? 1;
        cursor = s.nextCursor;

        setActionFigureSyncStatus({
          fetched: aggFetched,
          created: aggCreated,
          updated: aggUpdated,
          published: aggPublished,
          credits: aggCredits,
          pages: page,
          hasMore: Boolean(cursor),
        });

        if (!cursor || seenCursors.has(cursor) || s.modelsFetched === 0) break;
        seenCursors.add(cursor);
      }

      clearStorefrontSwrCache();
      pushToast({
        title: 'Action Figures Pinned & Synced',
        description: `Fetched ${aggFetched} • Created ${aggCreated} • Updated ${aggUpdated} • Credits ${aggCredits}`,
        variant: aggCreated + aggUpdated > 0 ? 'gold' : 'error',
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Action Figures Sync Error',
        description: err instanceof Error ? err.message : 'Sync failed',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunSync = async (source: AdminSyncSource) => {
    const query = (syncQueryBySource[source.id] ?? source.defaultQuery ?? 'figurine').trim();
    setBusyKey(`sync-${source.id}`);
    try {
      const res = await adminService.runSync({
        providerType: source.providerType,
        query,
        limit: Math.min(50, Math.max(1, syncLimit)),
        pages: 1,
        sortBy: 'relevance',
        fetchDetails: false,
        sourceId: source.builtIn ? undefined : source.id,
        feedUrl: !source.builtIn ? source.baseUrl ?? undefined : undefined,
        siteName: !source.builtIn ? source.name : undefined,
      });
      pushToast({
        title: `${source.name} Synced`,
        description: `Fetched ${res.summary.modelsFetched} • Created ${res.summary.modelsCreated} • Published ${res.summary.modelsPublished}`,
        variant: 'gold',
      });
      await loadAll();
    } catch (err) {
      pushToast({
        title: `${source.name} Sync Error`,
        description: err instanceof Error ? err.message : 'Sync failed',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddWebsiteSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSiteName.trim() || !newSiteUrl.trim()) return;
    setBusyKey('add-source');
    try {
      await adminService.addSyncSource({
        name: newSiteName.trim(),
        providerType: 'custom_site',
        baseUrl: newSiteUrl.trim(),
        defaultQuery: newSiteQuery.trim() || '3d print',
      });
      setNewSiteName('');
      setNewSiteUrl('');
      setNewSiteQuery('3d print');
      pushToast({ title: 'Website sync source added', variant: 'gold' });
      await loadAll();
    } catch (err) {
      pushToast({
        title: 'Could not add website',
        description: err instanceof Error ? err.message : 'Check URL format',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const exportOrdersCsv = () => {
    const headers = [
      'OrderNumber',
      'Date',
      'Customer',
      'Phone',
      'TotalINR',
      'PaymentMethod',
      'PaymentStatus',
      'FulfillmentStatus',
      'ItemsCount',
    ];
    const rows = orders.map((o) => [
      o.orderNumber,
      o.createdAt,
      o.customer.name,
      o.customer.phone ?? '',
      String(o.totalAmountInr),
      o.paymentMethod,
      o.paymentStatus,
      o.status,
      String(o.itemsCount),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `printora-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredOrders = useMemo(() => {
    const searchQ = (orderSearch || globalSearch).trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter === 'UNFULFILLED') {
        if (o.status === 'SHIPPED' || o.status === 'DELIVERED' || o.status === 'CANCELLED') {
          return false;
        }
      } else if (orderFilter === 'PAID' && o.paymentStatus !== 'PAID') {
        return false;
      } else if (orderFilter === 'PENDING_PAYMENT' && o.paymentStatus !== 'PENDING') {
        return false;
      } else if (orderFilter === 'CANCELLED' && o.status !== 'CANCELLED') {
        return false;
      }

      if (searchQ) {
        const hay = `${o.orderNumber} ${o.customer.name} ${o.customer.phone ?? ''} ${o.items.map((i) => i.name).join(' ')}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });
  }, [orders, orderFilter, orderSearch, globalSearch]);

  const activeProducts = products.filter((p) => p.publishStatus === 'PUBLISHED');
  const reviewProducts = products.filter(
    (p) => p.publishStatus !== 'PUBLISHED' && p.publishStatus !== 'ARCHIVED'
  );
  const removedProducts = products.filter((p) => p.publishStatus === 'ARCHIVED');
  const visibleProducts = useMemo(() => {
    const list =
      productTab === 'active'
        ? activeProducts
        : productTab === 'review'
          ? reviewProducts
          : removedProducts;
    const q = (productSearch || globalSearch).trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) =>
      `${p.name} ${p.categoryName} ${p.creatorName ?? ''} ${p.providerSource ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [activeProducts, reviewProducts, removedProducts, productTab, productSearch, globalSearch]);

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    {
      id: 'orders',
      label: 'Orders',
      icon: <ShoppingBag className="w-4 h-4" />,
      badge: overview?.metrics.unfulfilledOrdersCount ?? 0,
    },
    {
      id: 'quotes',
      label: 'Custom STL Quotes',
      icon: <FileCode2 className="w-4 h-4" />,
      badge: quotes.length,
    },
    { id: 'products', label: 'Products', icon: <Package className="w-4 h-4" /> },
    { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" /> },
    { id: 'sync', label: 'Sync Sources', icon: <Globe className="w-4 h-4" /> },
    { id: 'discounts', label: 'Discount Codes', icon: <Tag className="w-4 h-4" /> },
    { id: 'ops', label: 'Q&A & Returns', icon: <RotateCcw className="w-4 h-4" /> },
    { id: 'analytics', label: 'Chats & Analytics', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'feedback', label: 'Feedback & Leads', icon: <Inbox className="w-4 h-4" /> },
    { id: 'partners', label: 'Partner Links & Earnings', icon: <Link2 className="w-4 h-4" /> },
    {
      id: 'health',
      label: 'System Health',
      icon: <Activity className="w-4 h-4" />,
      badge: healthWarnings.length > 0 ? healthWarnings.length : undefined,
    },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  if (checkingAdminSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] text-xs font-bold text-zinc-500">
        Verifying administrator session...
      </div>
    );
  }

  if (!adminSession?.authenticated) {
    return <AdminAuthGate onAuthenticated={(session) => setAdminSession(session)} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#111111]">
      {/* Top Luxury Obsidian Utility Strip matching Storefront Navbar */}
      <div className="bg-[#111111] text-white text-[11px] py-1.5 px-4">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-4">
          <p className="truncate">
            Printora <span className="text-[#EAD28B] font-semibold">Atelier Operations Console</span> • Bambu Lab MakerWorld Catalog &amp; Studio Fulfillment
          </p>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-emerald-300 font-semibold shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Cloud Sync Live
          </span>
        </div>
      </div>

      {/* Main Sticky Storefront-Matched Admin Header */}
      <header className="h-16 bg-white/95 backdrop-blur-md border-b border-[#E6E2D8] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo size="sm" />
          <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FAF6EB] border border-[#DFC067] text-[10px] font-bold uppercase tracking-[0.16em] text-[#8E6919]">
            Admin Studio
          </span>
        </div>

        <div className="flex-1 max-w-md hidden md:block">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#9E7722] absolute left-3.5 top-2.5" />
            <input
              ref={searchInputRef}
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search orders, STL files, products..."
              className="w-full h-9 pl-9 pr-16 rounded-full bg-[#FAF9F6] border border-[#E6E2D8] text-xs text-[#111111] placeholder:text-zinc-400 focus:outline-none focus:border-[#C69A3B]"
            />
            <span className="absolute right-2.5 top-1.5 text-[10px] font-semibold text-zinc-500 bg-white px-1.5 py-0.5 rounded border border-[#E6E2D8]">
              Ctrl K
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => setAdminAlertsOpen((prev) => !prev)}
              aria-label="Studio notifications"
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#E6E2D8] bg-[#FAF9F6] hover:border-[#C69A3B] text-[#111111] cursor-pointer"
            >
              <Bell className="w-4 h-4 text-[#9E7722]" />
              {adminAlertsUnread > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C69A3B] text-[#111111] text-[10px] font-extrabold flex items-center justify-center">
                  {adminAlertsUnread}
                </span>
              )}
            </button>

            {adminAlertsOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E6E2D8] rounded-xl shadow-xl z-50 overflow-hidden">
                <div className="px-4 py-2.5 bg-[#FAF9F6] border-b border-[#E6E2D8] flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#111111]">
                    Studio Alerts ({adminAlertsUnread} active)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void adminService
                        .getAdminNotifications()
                        .then((r) => {
                          setAdminAlerts(r.items);
                          setAdminAlertsUnread(r.unreadCount);
                        })
                        .catch(() => {});
                    }}
                    className="text-[11px] font-bold text-[#9E7722] hover:underline cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-zinc-100">
                  {adminAlerts.length === 0 ? (
                    <p className="px-4 py-6 text-xs text-center text-zinc-500">
                      All clear — no pending studio alerts.
                    </p>
                  ) : (
                    adminAlerts.map((alert) => (
                      <button
                        key={alert.id}
                        type="button"
                        onClick={() => {
                          setTab(alert.tab);
                          setAdminAlertsOpen(false);
                        }}
                        className={`w-full text-left px-4 py-2.5 hover:bg-[#FAF9F6] transition cursor-pointer ${
                          alert.unread ? 'bg-[#FAF3DE]/30' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#9E7722]">
                            {alert.kind}
                          </span>
                          <span className="text-[10px] text-zinc-400">
                            {formatDateTime(alert.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[#111111] mt-0.5">{alert.title}</p>
                        <p className="text-[11px] text-zinc-600 truncate">{alert.body}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <Link
            to="/shop"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl gold-outline-btn text-xs font-bold"
          >
            View Store
            <ArrowUpRight className="w-3.5 h-3.5 text-[#9E7722]" />
          </Link>
          <button
            type="button"
            onClick={() => void adminService.logout().then(() => setAdminSession(null))}
            className="px-3.5 py-1.5 rounded-xl bg-[#111111] text-[#EAD28B] hover:bg-zinc-900 text-xs font-bold cursor-pointer transition"
          >
            Sign out ({adminSession.admin.email.split('@')[0]})
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Warm Ivory & Gold Storefront Sidebar Navigation */}
        <aside className="lg:w-64 bg-white text-[#111111] border-b lg:border-b-0 lg:border-r border-[#E6E2D8] p-3.5 flex lg:flex-col justify-between gap-3 overflow-x-auto">
          <div className="space-y-2 min-w-max lg:min-w-0">
            <p className="hidden lg:block px-3 pt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#9E7722]">
              Atelier Navigation
            </p>
            <nav className="flex lg:flex-col gap-1 min-w-max lg:min-w-0">
              {navItems.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      if (item.id !== 'orders') setSelectedOrder(null);
                    }}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#111111] text-[#EAD28B] shadow-sm border border-[#C69A3B]/40'
                        : 'text-zinc-600 hover:bg-[#FAF9F6] hover:text-[#111111] border border-transparent hover:border-[#E6E2D8]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className={active ? 'text-[#EAD28B]' : 'text-[#9E7722]'}>
                        {item.icon}
                      </span>
                      {item.label}
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          active
                            ? 'bg-[#C69A3B] text-[#111111]'
                            : 'bg-[#FAF6EB] text-[#8E6919] border border-[#E6E2D8]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="hidden lg:block rounded-xl bg-[#FAF9F6] border border-[#E6E2D8] p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#111111]">
              <span>Printora Atelier</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            </div>
            <p className="text-[10px] text-zinc-500 mt-1 leading-relaxed">
              50-Micron Fabrication • Bambu Lab MakerWorld Sync
            </p>
          </div>
        </aside>

        {/* Main Luxury Ivory Workspace */}
        <main className="flex-1 bg-gradient-to-b from-[#FAF9F6] via-white to-[#FAF9F6] p-4 sm:p-6 lg:p-8 overflow-y-auto space-y-6">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center justify-between gap-4">
              <p className="text-xs text-red-700 font-medium">{errorMsg}</p>
              <button
                type="button"
                onClick={() => void loadAll()}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {tab !== 'health' &&
            healthWarnings.some((w) => w.severity === 'critical' || w.severity === 'warning') && (
              <div
                className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                  healthWarnings.some((w) => w.severity === 'critical')
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                  <p className="text-xs font-bold truncate">
                    {healthWarnings[0].title}
                    {healthWarnings.length > 1
                      ? ` (+${healthWarnings.length - 1} more infrastructure alert${healthWarnings.length > 2 ? 's' : ''})`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('health')}
                  className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#EAD28B] text-[11px] font-bold hover:bg-zinc-800 cursor-pointer shrink-0"
                >
                  Inspect Quotas
                </button>
              </div>
            )}

          {/* HOME TAB */}
          {tab === 'home' && (
            <div className="max-w-5xl mx-auto space-y-6">
              <div className="text-center space-y-2 py-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#DFC067] shadow-2xs">
                  <span className="w-2 h-2 rounded-full gold-metallic-bg" />
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8E6919]">
                    Atelier Command Center
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111111]">
                  Welcome to Printora Studio
                </h1>
                <p className="text-xs sm:text-sm text-zinc-600 max-w-2xl mx-auto">
                  Manage live 3D print orders, download STL/3MF files, track partner earnings, and sync Bambu Lab MakerWorld designs.
                </p>
              </div>

              {/* Quick Action Pills */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setOrderFilter('UNFULFILLED');
                    setTab('orders');
                  }}
                  className="px-4 py-2 rounded-full bg-white border border-[#E6E2D8] hover:border-[#C69A3B] shadow-2xs text-xs font-bold text-[#111111] inline-flex items-center gap-2 cursor-pointer transition"
                >
                  Fulfill orders
                  <span className="px-2 py-0.5 rounded-full bg-[#FAF6EB] border border-[#E6E2D8] text-[#8E6919] text-[10px] font-extrabold">
                    {overview?.metrics.unfulfilledOrdersCount ?? 0}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('quotes')}
                  className="px-4 py-2 rounded-full bg-white border border-[#E6E2D8] hover:border-[#C69A3B] shadow-2xs text-xs font-bold text-[#111111] inline-flex items-center gap-2 cursor-pointer transition"
                >
                  Custom STL Quotes
                  <span className="px-2 py-0.5 rounded-full bg-[#FAF6EB] border border-[#E6E2D8] text-[#8E6919] text-[10px] font-extrabold">
                    {quotes.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('sync')}
                  className="px-4 py-2 rounded-full gold-shimmer-btn shadow-2xs text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sync Bambu Lab &amp; Sites
                </button>
                <button
                  type="button"
                  onClick={exportOrdersCsv}
                  className="px-4 py-2 rounded-full gold-outline-btn shadow-2xs text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#9E7722]" />
                  Export Orders CSV
                </button>
              </div>

              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-[#E6E2D8] p-4 shadow-2xs">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#9E7722]">Total Revenue</p>
                  <p className="text-2xl font-extrabold text-[#111111] mt-1">
                    {formatINR(overview?.metrics.totalRevenueInr ?? 0)}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-1">All non-cancelled orders</p>
                </div>
                <div className="bg-white rounded-2xl border border-[#E6E2D8] p-4 shadow-2xs">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#9E7722]">Total Orders</p>
                  <p className="text-2xl font-extrabold text-[#111111] mt-1">
                    {overview?.metrics.totalOrders ?? 0}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    {overview?.metrics.unfulfilledOrdersCount ?? 0} waiting to print/ship
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-[#E6E2D8] p-4 shadow-2xs">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#9E7722]">Average Order Value</p>
                  <p className="text-2xl font-extrabold text-[#111111] mt-1">
                    {formatINR(overview?.metrics.averageOrderValueInr ?? 0)}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-1">Average checkout value</p>
                </div>
                <div className="bg-white rounded-2xl border border-[#E6E2D8] p-4 shadow-2xs">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#9E7722]">Synced Store Products</p>
                  <p className="text-2xl font-extrabold text-[#111111] mt-1">
                    {overview?.metrics.activeProductsCount ?? activeProducts.length}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    {overview?.metrics.syncSourcesCount ?? syncSources.length} connected sources
                  </p>
                </div>
              </div>

              {/* Recent Orders Stream */}
              <div className="bg-white rounded-2xl border border-[#E6E2D8] shadow-2xs overflow-hidden">
                <div className="px-5 py-4 border-b border-[#EFECE4] bg-[#FAF9F6]/70 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#111111]">Recent Orders</h2>
                    <p className="text-xs text-zinc-500">
                      Click any order to inspect items and download STL / 3MF print files
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('orders')}
                    className="text-xs font-bold text-[#9E7722] hover:underline cursor-pointer"
                  >
                    View all orders →
                  </button>
                </div>

                {loading ? (
                  <div className="p-6 text-xs text-zinc-400">Loading recent orders...</div>
                ) : orders.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-500">
                    No customer orders placed yet. Once a customer places an order, it appears here immediately.
                  </div>
                ) : (
                  <div className="divide-y divide-[#EFECE4]">
                    {orders.slice(0, 6).map((ord) => (
                      <button
                        key={ord.id}
                        type="button"
                        onClick={() => openOrderDetail(ord)}
                        className="w-full px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAF9F6] text-left transition cursor-pointer"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <span className="text-xs font-bold text-[#111111] shrink-0">
                            {ord.orderNumber}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#111111] truncate">
                              {ord.customer.name}
                            </p>
                            <p className="text-[11px] text-zinc-500 truncate">
                              {ord.shippingAddress.city ?? 'India'} • {ord.itemsCount}{' '}
                              {ord.itemsCount === 1 ? 'item' : 'items'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusPillClass(
                              ord.paymentStatus
                            )}`}
                          >
                            {ord.paymentStatus}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusPillClass(
                              ord.status
                            )}`}
                          >
                            {ord.status.replace(/_/g, ' ')}
                          </span>
                          <span className="text-xs font-bold text-[#111111] ml-2">
                            {formatINR(ord.totalAmountInr)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ORDERS LIST OR ORDER DETAIL */}
          {tab === 'orders' && !selectedOrder && (
            <div className="max-w-6xl mx-auto space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h1 className="text-xl font-extrabold text-[#111111] flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5" />
                  Orders
                </h1>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={exportOrdersCsv}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#E6E2D8] text-xs font-semibold text-zinc-700 hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    Export
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadAll()}
                    className="px-3 py-1.5 rounded-lg bg-[#111111] text-white text-xs font-semibold hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Refresh
                  </button>
                </div>
              </div>

              {/* 5-card Order Summary Strip matching Image 2 */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-white rounded-xl border border-[#E6E2D8] p-4">
                <div>
                  <p className="text-[11px] text-zinc-500">Orders</p>
                  <p className="text-lg font-extrabold text-[#111111]">{orders.length}</p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500">Items ordered</p>
                  <p className="text-lg font-extrabold text-[#111111]">
                    {orders.reduce((s, o) => s + o.itemsCount, 0)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500">To Print / Fulfill</p>
                  <p className="text-lg font-extrabold text-amber-700">
                    {overview?.metrics.unfulfilledOrdersCount ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500">Paid orders</p>
                  <p className="text-lg font-extrabold text-emerald-700">
                    {overview?.metrics.paidOrdersCount ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500">Orders delivered</p>
                  <p className="text-lg font-extrabold text-[#111111]">
                    {overview?.metrics.deliveredOrdersCount ?? 0}
                  </p>
                </div>
              </div>

              {/* Filter Tabs & Search + Table */}
              <div className="bg-white rounded-xl border border-[#E6E2D8] overflow-hidden shadow-2xs">
                <div className="px-4 py-3 border-b border-[#EFECE4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['ALL', 'All'],
                        ['UNFULFILLED', 'Unfulfilled'],
                        ['PAID', 'Paid'],
                        ['PENDING_PAYMENT', 'Payment pending'],
                        ['CANCELLED', 'Cancelled'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setOrderFilter(key)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          orderFilter === key
                            ? 'bg-[#111111] text-[#EAD28B]'
                            : 'text-zinc-600 hover:bg-[#FAF6EB]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search order #, customer, item..."
                      className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#E6E2D8] text-xs focus:outline-none focus:border-zinc-400"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#FAF9F6] border-b border-[#E6E2D8] text-[11px] font-semibold text-zinc-500">
                        <th className="py-2.5 px-4">Order</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">Total</th>
                        <th className="py-2.5 px-3">Payment status</th>
                        <th className="py-2.5 px-3">Fulfillment status</th>
                        <th className="py-2.5 px-3">Items</th>
                        <th className="py-2.5 px-3">Print File (.STL)</th>
                        <th className="py-2.5 px-4">Delivery</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4] text-xs">
                      {loading && orders.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-zinc-500">
                            Loading orders...
                          </td>
                        </tr>
                      ) : filteredOrders.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-zinc-500">
                            No orders match this filter.
                          </td>
                        </tr>
                      ) : (
                        filteredOrders.map((o) => {
                          const downloadableCount = o.items.filter(
                            (i) => i.hasDownloadablePrintFile
                          ).length;
                          return (
                            <tr
                              key={o.id}
                              onClick={() => openOrderDetail(o)}
                              className="hover:bg-[#FAF9F6] cursor-pointer transition"
                            >
                              <td className="py-3 px-4 font-bold text-[#111111]">
                                {o.orderNumber}
                              </td>
                              <td className="py-3 px-3 text-zinc-500 whitespace-nowrap">
                                {formatDateTime(o.createdAt)}
                              </td>
                              <td className="py-3 px-3 font-medium text-zinc-800">
                                {o.customer.name}
                              </td>
                              <td className="py-3 px-3 font-bold text-[#111111]">
                                {formatINR(o.totalAmountInr)}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusPillClass(
                                    o.paymentStatus
                                  )}`}
                                >
                                  {o.paymentStatus === 'PENDING' ? 'Payment pending' : o.paymentStatus}
                                </span>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusPillClass(
                                    o.status
                                  )}`}
                                >
                                  {o.status.replace(/_/g, ' ')}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-zinc-600 whitespace-nowrap">
                                {o.itemsCount} {o.itemsCount === 1 ? 'item' : 'items'}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                {downloadableCount > 0 ? (
                                  <span className="inline-flex whitespace-nowrap items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                    <Download className="w-3 h-3" />
                                    Ready ({downloadableCount}/{o.items.length})
                                  </span>
                                ) : (
                                  <span className="inline-flex whitespace-nowrap items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                                    Open Source / Attach STL
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-zinc-500">
                                {o.trackingNumber ? `Tracking: ${o.trackingNumber}` : 'Standard'}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SINGLE ORDER DETAIL VIEW (Click order -> view items + download STL/3MF for printing) */}
          {tab === 'orders' && selectedOrder && (
            <div className="max-w-5xl mx-auto space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                    className="p-2 rounded-lg bg-white border border-[#E6E2D8] hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-xl font-extrabold text-[#111111]">
                        {selectedOrder.orderNumber}
                      </h1>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusPillClass(
                          selectedOrder.paymentStatus
                        )}`}
                      >
                        {selectedOrder.paymentStatus}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusPillClass(
                          selectedOrder.status
                        )}`}
                      >
                        {selectedOrder.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Placed {formatDateTime(selectedOrder.createdAt)} • {selectedOrder.paymentMethod}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Ordered Items & Printable STL/3MF Files */}
                <div className="lg:col-span-8 space-y-4">
                  <div className="bg-white rounded-xl border border-[#E6E2D8] overflow-hidden shadow-2xs">
                    <div className="px-5 py-3.5 border-b border-[#EFECE4] flex items-center justify-between">
                      <h2 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                        <Printer className="w-4 h-4 text-[#9E7722]" />
                        Ordered 3D Prints &amp; Printable Files ({selectedOrder.items.length})
                      </h2>
                    </div>

                    <div className="divide-y divide-[#EFECE4]">
                      {selectedOrder.items.map((item) => (
                        <div key={item.id} className="p-5 space-y-3">
                          <div className="flex items-start gap-4">
                            <img
                              src={item.imageUrl ?? '/images/hero-showcase.jpg'}
                              alt={item.name}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                if (e.currentTarget.dataset.fallbackApplied) return;
                                e.currentTarget.dataset.fallbackApplied = '1';
                                e.currentTarget.src = '/images/hero-showcase.jpg';
                              }}
                              className="w-16 h-16 rounded-lg object-cover border border-[#E6E2D8] bg-[#FAF9F6] shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <h3 className="text-sm font-bold text-[#111111]">{item.name}</h3>
                                  <p className="text-xs text-zinc-500 mt-0.5">
                                    Size: <strong>{item.size}</strong> • Color:{' '}
                                    <strong>{item.color}</strong> • Material:{' '}
                                    <strong>{item.material}</strong>
                                  </p>
                                  {item.customNote && (
                                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1 mt-1.5">
                                      Customer Note: {item.customNote}
                                    </p>
                                  )}
                                </div>
                                <div className="text-right shrink-0 space-y-1.5">
                                  <p className="text-xs font-bold text-[#111111]">
                                    {formatINR(item.unitPriceInr)} × {item.quantity}
                                  </p>
                                  <p className="text-xs font-extrabold text-[#111111] mt-0.5">
                                    {formatINR(item.unitPriceInr * item.quantity)}
                                  </p>
                                  <div className="flex items-center justify-end gap-1">
                                    <span className="text-[10px] text-zinc-500">Edit ₹</span>
                                    <input
                                      type="number"
                                      min={1}
                                      value={editOrderItemPrices[item.id] ?? String(item.unitPriceInr)}
                                      onChange={(e) =>
                                        setEditOrderItemPrices((prev) => ({
                                          ...prev,
                                          [item.id]: e.target.value,
                                        }))
                                      }
                                      aria-label={`Unit price for ${item.name}`}
                                      className="w-20 h-7 px-2 rounded border border-[#E6E2D8] text-xs text-right font-semibold"
                                    />
                                  </div>
                                </div>
                              </div>

                              <div className="mt-2">
                                <input
                                  type="text"
                                  value={editOrderItemNotes[item.id] ?? item.customNote ?? ''}
                                  onChange={(e) =>
                                    setEditOrderItemNotes((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Edit item note / custom print instructions..."
                                  className="w-full h-8 px-2.5 rounded border border-[#E6E2D8] text-xs text-zinc-700"
                                />
                              </div>

                              {/* Print Specs from Bambu Lab MakerWorld / Source */}
                              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-600">
                                <span className="px-2 py-0.5 rounded bg-zinc-100 font-semibold">
                                  Source: {item.providerSource === 'fetchlayer' ? 'Bambu Lab MakerWorld' : item.providerSource}
                                </span>
                                {item.makerworldProfileId && (
                                  <span className="px-2 py-0.5 rounded bg-zinc-100">
                                    Profile: {item.makerworldProfileId}
                                  </span>
                                )}
                                {item.estimatedFilamentG && (
                                  <span className="px-2 py-0.5 rounded bg-zinc-100">
                                    Filament: {Math.round(item.estimatedFilamentG)} g
                                  </span>
                                )}
                                {item.estimatedPrintTimeMin && (
                                  <span className="px-2 py-0.5 rounded bg-zinc-100">
                                    Est. Time: {Math.round((item.estimatedPrintTimeMin / 60) * 10) / 10} hrs
                                  </span>
                                )}
                              </div>

                              {/* Download STL / 3MF & Source Actions */}
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                {item.hasDownloadablePrintFile ? (
                                  <button
                                    type="button"
                                    disabled={busyKey === `dl-${item.id}`}
                                    onClick={() => void handleDownloadOrderStl(item)}
                                    className="px-3.5 py-2 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    {busyKey === `dl-${item.id}`
                                      ? 'DOWNLOADING...'
                                      : `Download ${item.printFileName ?? 'Model (.STL/.3MF)'}`}
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-amber-800 font-medium">
                                    No local .STL/.3MF attached yet:
                                  </span>
                                )}

                                {item.makerworldUrl && (
                                  <a
                                    href={item.makerworldUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold hover:bg-emerald-100 inline-flex items-center gap-1.5"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    Open on Bambu Lab / Source
                                  </a>
                                )}

                                {item.productId && (
                                  <label className="px-3 py-2 rounded-lg bg-white border border-[#E6E2D8] text-xs font-semibold text-zinc-700 hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 cursor-pointer">
                                    <Upload className="w-3.5 h-3.5" />
                                    {busyKey === `upload-${item.productId}`
                                      ? 'Uploading...'
                                      : item.hasDownloadablePrintFile
                                      ? 'Replace .STL/.3MF'
                                      : 'Attach .STL/.3MF to Product'}
                                    <input
                                      type="file"
                                      accept=".stl,.3mf,.obj"
                                      className="hidden"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f && item.productId) {
                                          void handleAttachProductPrintFile(item.productId, f);
                                        }
                                      }}
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Fulfillment, Pricing & Printer Queue Status Update */}
                  <form
                    onSubmit={handleUpdateOrder}
                    className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-4 shadow-2xs"
                  >
                    <h2 className="text-sm font-bold text-[#111111]">
                      Edit &amp; Update Order, Pricing &amp; Shipping Status
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Order Stage
                        </label>
                        <select
                          value={nextStatus}
                          onChange={(e) => setNextStatus(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-[#E6E2D8] text-xs bg-white"
                        >
                          <option value="ORDER_PLACED">Order Placed</option>
                          <option value="PRINTING">3D Printing in Progress</option>
                          <option value="QUALITY_INSPECTION">Quality Inspection</option>
                          <option value="SHIPPED">Shipped</option>
                          <option value="DELIVERED">Delivered</option>
                          <option value="CANCELLED">Cancelled</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Payment Status
                        </label>
                        <select
                          value={nextPaymentStatus}
                          onChange={(e) =>
                            setNextPaymentStatus(
                              e.target.value as 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED'
                            )
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-[#E6E2D8] text-xs bg-white"
                        >
                          <option value="PENDING">Pending</option>
                          <option value="PAID">Paid</option>
                          <option value="FAILED">Failed</option>
                          <option value="REFUNDED">Refunded</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Order Discount (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={editOrderDiscount}
                          onChange={(e) => setEditOrderDiscount(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Delivery Fee (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={editOrderDeliveryFee}
                          onChange={(e) => setEditOrderDeliveryFee(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Courier Name
                        </label>
                        <input
                          type="text"
                          value={courierName}
                          onChange={(e) => setCourierName(e.target.value)}
                          placeholder="Delhivery / BlueDart"
                          className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Tracking Number
                        </label>
                        <input
                          type="text"
                          value={trackingNumber}
                          onChange={(e) => setTrackingNumber(e.target.value)}
                          placeholder="AWB / Tracking ID"
                          className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                        Customer Update Note (optional)
                      </label>
                      <input
                        type="text"
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        placeholder="Sent STL to Bambu Lab P1S printer..."
                        className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busyKey === `order-${selectedOrder.id}`}
                      className="px-4 py-2 rounded-lg bg-[#111111] text-white text-xs font-bold hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      Save Order Updates &amp; Notify Customer
                    </button>
                  </form>
                </div>

                {/* Customer & Shipping Sidebar */}
                <div className="lg:col-span-4 space-y-4">
                  <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-2 shadow-2xs">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Customer
                    </h3>
                    <p className="text-sm font-bold text-[#111111]">
                      {selectedOrder.customer.name}
                    </p>
                    {selectedOrder.customer.phone && (
                      <p className="text-xs text-zinc-600">{selectedOrder.customer.phone}</p>
                    )}
                    {selectedOrder.customer.email && (
                      <p className="text-xs text-zinc-600">{selectedOrder.customer.email}</p>
                    )}
                  </div>

                  <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-1.5 shadow-2xs text-xs text-zinc-600">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">
                      Shipping Address
                    </h3>
                    <p className="font-semibold text-[#111111]">
                      {selectedOrder.shippingAddress.fullName}
                    </p>
                    <p>{selectedOrder.shippingAddress.street}</p>
                    {selectedOrder.shippingAddress.landmark && (
                      <p>{selectedOrder.shippingAddress.landmark}</p>
                    )}
                    <p>
                      {selectedOrder.shippingAddress.city}, {selectedOrder.shippingAddress.state}{' '}
                      {selectedOrder.shippingAddress.pinCode}
                    </p>
                    <p className="pt-1 font-medium text-zinc-800">
                      Phone: {selectedOrder.shippingAddress.phone}
                    </p>
                  </div>

                  <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-2 shadow-2xs text-xs">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Payment Summary
                    </h3>
                    <div className="flex justify-between text-zinc-600">
                      <span>Subtotal</span>
                      <span>{formatINR(selectedOrder.subtotalMrpInr)}</span>
                    </div>
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span>-{formatINR(selectedOrder.discountInr)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-600">
                      <span>Delivery</span>
                      <span>
                        {selectedOrder.deliveryFeeInr === 0
                          ? 'Free'
                          : formatINR(selectedOrder.deliveryFeeInr)}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-[#EFECE4] flex justify-between font-extrabold text-[#111111] text-sm">
                      <span>Total</span>
                      <span>{formatINR(selectedOrder.totalAmountInr)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* CUSTOM STL QUOTES TAB */}
          {tab === 'quotes' && (
            <div className="max-w-6xl mx-auto space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-extrabold text-[#111111]">
                    Custom STL / 3MF Print Orders
                  </h1>
                  <p className="text-xs text-zinc-500">
                    Customer-uploaded 3D files ready to download and slice for printing
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-[#E6E2D8] overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF9F6] border-b border-[#E6E2D8] text-[11px] text-zinc-500">
                        <th className="py-2.5 px-4">Quote #</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">3D File</th>
                        <th className="py-2.5 px-3">Specs</th>
                        <th className="py-2.5 px-3">Estimate</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-4">Download</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4]">
                      {quotes.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-zinc-500">
                            No custom STL quote submissions yet.
                          </td>
                        </tr>
                      ) : (
                        quotes.map((q) => (
                          <tr key={q.id} className="hover:bg-[#FAF9F6]">
                            <td className="py-3 px-4 font-bold text-[#111111]">{q.quoteNumber}</td>
                            <td className="py-3 px-3">
                              <p className="font-semibold">{q.customerName}</p>
                              <p className="text-[11px] text-zinc-500">{q.customerPhone ?? ''}</p>
                            </td>
                            <td className="py-3 px-3 font-mono text-zinc-800">{q.fileName}</td>
                            <td className="py-3 px-3 text-zinc-600">
                              {q.material} • {q.colorName} • Qty {q.quantity}
                            </td>
                            <td className="py-3 px-3 font-bold">
                              {formatINR(q.estimatedTotalInr)}
                            </td>
                            <td className="py-3 px-3">
                              <select
                                value={q.status}
                                onChange={(e) => {
                                  void adminService
                                    .updateCustomQuoteStatus(q.id, e.target.value)
                                    .then(() => {
                                      pushToast({ title: `Quote ${q.quoteNumber} updated`, variant: 'gold' });
                                      void loadAll();
                                    });
                                }}
                                className="h-8 px-2 rounded border border-[#E6E2D8] bg-white text-xs"
                              >
                                <option value="SUBMITTED">SUBMITTED</option>
                                <option value="QUOTED">QUOTED</option>
                                <option value="APPROVED">APPROVED</option>
                                <option value="IN_PRODUCTION">IN_PRODUCTION</option>
                                <option value="COMPLETED">COMPLETED</option>
                              </select>
                            </td>
                            <td className="py-3 px-4">
                              {q.hasFile && q.downloadPath ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void downloadAdminFile(q.downloadPath!, q.fileName)
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#EAD28B] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Download STL
                                </button>
                              ) : (
                                <span className="text-zinc-400">Metadata only</span>
                              )}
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

          {/* PRODUCTS TAB */}
          {tab === 'products' && (
            <div className="max-w-6xl mx-auto space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-extrabold text-[#111111]">
                    Synced Products &amp; STL Files
                  </h1>
                  <p className="text-xs text-zinc-500">
                    Manage pricing, discounts, availability, weight options &amp; .STL/.3MF print files
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Filter synced products..."
                      className="h-8.5 pl-8 pr-3 rounded-lg bg-white border border-[#E6E2D8] text-xs w-52 sm:w-64"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setProductTab('active')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      productTab === 'active'
                        ? 'bg-[#111111] text-[#EAD28B]'
                        : 'bg-white border border-[#E6E2D8] text-zinc-600'
                    }`}
                  >
                    Live ({activeProducts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductTab('review')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      productTab === 'review'
                        ? 'bg-[#111111] text-[#EAD28B]'
                        : 'bg-white border border-[#E6E2D8] text-zinc-600'
                    }`}
                  >
                    In Review ({reviewProducts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductTab('removed')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      productTab === 'removed'
                        ? 'bg-[#111111] text-[#EAD28B]'
                        : 'bg-white border border-[#E6E2D8] text-zinc-600'
                    }`}
                  >
                    Archived ({removedProducts.length})
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-[#E6E2D8] divide-y divide-[#EFECE4] shadow-2xs overflow-hidden">
                {productsLoading && products.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-500 flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#9E7722]" />
                    Loading synced catalog products...
                  </div>
                ) : productsError && products.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <p className="text-xs font-semibold text-red-700">{productsError}</p>
                    <button
                      type="button"
                      onClick={() => void loadAll()}
                      className="px-4 py-1.5 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold cursor-pointer"
                    >
                      Retry Loading Products
                    </button>
                  </div>
                ) : visibleProducts.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-500">
                    No products found. Run a sync from Sync Sources to import Bambu Lab MakerWorld designs.
                  </div>
                ) : (
                  visibleProducts.slice(0, 100).map((item) => {
                    const available = item.isAvailable ?? item.inStock ?? true;
                    return (
                    <div
                      key={item.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={item.thumbnailUrl ?? item.fallbackThumbnailUrl ?? '/images/hero-showcase.jpg'}
                          alt={item.name}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const imgEl = e.currentTarget;
                            const step = imgEl.dataset.fallbackStep ?? '0';
                            if (step === '0' && item.fallbackThumbnailUrl && imgEl.src !== item.fallbackThumbnailUrl) {
                              imgEl.dataset.fallbackStep = '1';
                              imgEl.src = item.fallbackThumbnailUrl;
                              return;
                            }
                            if (step !== '2') {
                              imgEl.dataset.fallbackStep = '2';
                              imgEl.src = '/images/hero-showcase.jpg';
                            }
                          }}
                          className="w-14 h-14 rounded-lg object-cover border border-[#E6E2D8] bg-[#FAF9F6] shrink-0"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {item.publishStatus === 'PUBLISHED' ? (
                              <Link
                                to={`/product/${item.slug}`}
                                className="text-sm font-bold text-[#111111] hover:text-[#9E7722] truncate"
                              >
                                {item.name}
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void openProductEditor(item)}
                                className="text-sm font-bold text-[#111111] hover:text-[#9E7722] truncate text-left cursor-pointer"
                                title="Not published to storefront yet — click to edit"
                              >
                                {item.name}
                              </button>
                            )}
                            {item.publishStatus !== 'PUBLISHED' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                {item.publishStatus === 'ARCHIVED' ? 'Archived' : 'In Review (Not Live)'}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 text-zinc-700">
                              {item.providerSource === 'fetchlayer'
                                ? 'Bambu Lab MakerWorld'
                                : item.providerSource ?? 'Studio'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                available
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-red-50 text-red-700 border-red-200'
                              }`}
                            >
                              {available ? 'Available' : 'Not Available'}
                            </span>
                            {item.isAutoPriced === false && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF3DE] text-[#8E6919] border border-[#DFC067]">
                                Custom Price
                              </span>
                            )}
                            {item.hasLocalPrintFile || item.printFileUrl ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                {item.printFileName ?? 'STL/3MF Ready'}
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-zinc-500">
                            {item.categoryName} •{' '}
                            <span className="font-bold text-zinc-800">{formatINR(item.priceInr)}</span>
                            {(item.discountPercent ?? 0) > 0 && (
                              <>
                                {' '}
                                <span className="line-through text-zinc-400">
                                  {formatINR(item.mrpInr)}
                                </span>{' '}
                                <span className="text-emerald-700 font-semibold">
                                  ({item.discountPercent}% OFF)
                                </span>
                              </>
                            )}
                            {' • '}
                            {item.weightGrams ?? 90}g • {item.variantsCount} variants • ★{' '}
                            {(item.ratingAvg ?? 0).toFixed(1)} ({item.reviewCount ?? 0})
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyKey === `edit-open-${item.id}`}
                          onClick={() => void openProductEditor(item)}
                          className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit Price / Stock
                        </button>

                        <button
                          type="button"
                          disabled={busyKey === `avail-${item.id}`}
                          onClick={() => void handleToggleProductAvailability(item)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                            available
                              ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          {available ? 'Mark Unavailable' : 'Mark Available'}
                        </button>

                        <label className="px-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] text-xs font-semibold text-zinc-700 hover:bg-[#FAF6EB] inline-flex items-center gap-1.5 cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          {busyKey === `upload-${item.id}`
                            ? 'Uploading...'
                            : item.hasLocalPrintFile
                            ? 'Update .STL'
                            : 'Attach .STL/.3MF'}
                          <input
                            type="file"
                            accept=".stl,.3mf,.obj"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleAttachProductPrintFile(item.id, f);
                            }}
                          />
                        </label>

                        {item.makerworldUrl && (
                          <a
                            href={item.makerworldUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg border border-[#E6E2D8] text-xs font-semibold text-zinc-700 hover:bg-[#FAF9F6] inline-flex items-center gap-1"
                          >
                            Source
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}

                        {productTab === 'active' ? (
                          <button
                            type="button"
                            onClick={() =>
                              void ownerCatalogService.removeProduct(item.id).then(loadAll)
                            }
                            className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-xs font-bold text-red-700 hover:bg-red-100 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              void ownerCatalogService.restoreProduct(item.id).then(loadAll)
                            }
                            className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700 hover:bg-emerald-100 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Restore
                          </button>
                        )}
                      </div>
                    </div>
                  );
                  })
                )}
              </div>

              {visibleProducts.length > 100 && (
                <p className="text-center text-xs text-zinc-500">
                  Showing first 100 of {visibleProducts.length} matching products. Use the filter box above to search all designs.
                </p>
              )}

              {/* Product Edit Modal */}
              {editingProduct && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
                  <div className="bg-white rounded-2xl border border-[#E6E2D8] w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
                    <div className="px-6 py-4 border-b border-[#EFECE4] flex items-center justify-between sticky top-0 bg-white z-10">
                      <div>
                        <h2 className="text-base font-extrabold text-[#111111]">
                          Edit Product Pricing, Discount &amp; Availability
                        </h2>
                        <p className="text-xs text-zinc-500">{editingProduct.categoryName}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingProduct(null)}
                        aria-label="Close modal"
                        className="p-1.5 rounded-lg hover:bg-[#FAF6EB] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <form onSubmit={(e) => void handleSaveProductEdit(e, false)} className="p-6 space-y-5">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 mb-1">
                          Product Title
                        </label>
                        <input
                          type="text"
                          value={editProductName}
                          onChange={(e) => setEditProductName(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-sm"
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                            Selling Price (₹)
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={editProductPrice}
                            onChange={(e) => {
                              const nextP = e.target.value;
                              setEditProductPrice(nextP);
                              const pNum = Number.parseInt(nextP, 10);
                              const dNum = Number.parseInt(editProductDiscount, 10) || 0;
                              if (Number.isFinite(pNum) && pNum > 0) {
                                setEditProductMrp(
                                  dNum > 0 && dNum < 90
                                    ? String(Math.round(pNum / (1 - dNum / 100)))
                                    : String(pNum)
                                );
                              }
                            }}
                            className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-sm font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                            Discount (%)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={90}
                            value={editProductDiscount}
                            onChange={(e) => {
                              const nextD = e.target.value;
                              setEditProductDiscount(nextD);
                              const pNum = Number.parseInt(editProductPrice, 10);
                              const dNum = Math.min(90, Math.max(0, Number.parseInt(nextD, 10) || 0));
                              if (Number.isFinite(pNum) && pNum > 0) {
                                setEditProductMrp(
                                  dNum > 0
                                    ? String(Math.round(pNum / (1 - dNum / 100)))
                                    : String(pNum)
                                );
                              }
                            }}
                            className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                            MRP (₹)
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={editProductMrp}
                            onChange={(e) => {
                              const nextM = e.target.value;
                              setEditProductMrp(nextM);
                              const mNum = Number.parseInt(nextM, 10);
                              const pNum = Number.parseInt(editProductPrice, 10);
                              if (Number.isFinite(mNum) && Number.isFinite(pNum) && mNum >= pNum && mNum > 0) {
                                setEditProductDiscount(String(Math.round(((mNum - pNum) / mNum) * 100)));
                              }
                            }}
                            className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                            Base Weight (g)
                          </label>
                          <input
                            type="number"
                            min={5}
                            max={5000}
                            value={editProductWeight}
                            onChange={(e) => setEditProductWeight(e.target.value)}
                            className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-sm"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF9F6] border border-[#E6E2D8] rounded-xl p-3.5">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-zinc-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editProductAvailable}
                            onChange={(e) => setEditProductAvailable(e.target.checked)}
                            className="w-4 h-4 accent-[#111111]"
                          />
                          Product Available for Purchase (In Stock)
                        </label>
                        <button
                          type="button"
                          disabled={busyKey === `save-prod-${editingProduct.id}`}
                          onClick={(e) => void handleSaveProductEdit(e, true)}
                          className="px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-700 hover:bg-[#FAF6EB] cursor-pointer"
                        >
                          Reset to Auto ₹5/gm
                        </button>
                      </div>

                      {editProductVariants.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-bold text-zinc-800">
                            Weight / 3D Size Variant Prices &amp; Availability
                          </p>
                          <div className="border border-[#E6E2D8] rounded-xl divide-y divide-[#EFECE4]">
                            {editProductVariants.map((variant, idx) => (
                              <div
                                key={variant.sizeLabel}
                                className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                              >
                                <span className="font-bold text-[#111111] min-w-[70px]">
                                  {variant.sizeLabel}
                                </span>
                                <div className="flex items-center gap-3">
                                  <div className="flex items-center gap-1">
                                    <span className="text-zinc-500">₹</span>
                                    <input
                                      type="number"
                                      min={1}
                                      value={variant.priceInr}
                                      onChange={(e) => {
                                        const val = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
                                        setEditProductVariants((prev) =>
                                          prev.map((row, i) =>
                                            i === idx ? { ...row, priceInr: val } : row
                                          )
                                        );
                                      }}
                                      className="w-24 h-8 px-2 rounded border border-[#E6E2D8] font-semibold"
                                    />
                                  </div>
                                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={variant.inStock}
                                      onChange={(e) => {
                                        const checked = e.target.checked;
                                        setEditProductVariants((prev) =>
                                          prev.map((row, i) =>
                                            i === idx ? { ...row, inStock: checked } : row
                                          )
                                        );
                                      }}
                                      className="w-3.5 h-3.5 accent-[#111111]"
                                    />
                                    <span className={variant.inStock ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                                      {variant.inStock ? 'Available' : 'Out'}
                                    </span>
                                  </label>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="border border-[#E6E2D8] rounded-xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5">
                            <Star className="w-3.5 h-3.5 fill-[#C69A3B] text-[#C69A3B]" />
                            Customer Rating: {editingProduct.ratingAvg.toFixed(1)}★ ({editingProduct.reviewCount} reviews)
                          </span>
                          <span className="text-[11px] text-zinc-500">
                            Auto-calculated from customer reviews
                          </span>
                        </div>
                        {editingProduct.reviews.length > 0 && (
                          <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1">
                            {editingProduct.reviews.map((rev) => (
                              <div
                                key={rev.id}
                                className="flex items-start justify-between gap-2 text-[11px] bg-[#FAF9F6] rounded-lg p-2"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-zinc-800">
                                    {rev.userName} • {rev.rating}★ — {rev.title}
                                  </p>
                                  <p className="text-zinc-600 line-clamp-2">{rev.comment}</p>
                                </div>
                                <button
                                  type="button"
                                  disabled={busyKey === `del-rev-${rev.id}`}
                                  onClick={() => void handleDeleteCustomerReview(editingProduct.id, rev.id)}
                                  className="text-red-600 hover:underline shrink-0 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFECE4]">
                        <button
                          type="button"
                          onClick={() => setEditingProduct(null)}
                          className="px-4 py-2 rounded-lg border border-[#E6E2D8] text-xs font-bold text-zinc-700 hover:bg-[#FAF9F6] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={busyKey === `save-prod-${editingProduct.id}`}
                          className="px-5 py-2 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                        >
                          Save Product Changes
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CUSTOMERS TAB */}
          {tab === 'customers' && (
            <div className="max-w-6xl mx-auto space-y-4">
              <h1 className="text-xl font-extrabold text-[#111111]">Customers ({customers.length})</h1>
              <div className="bg-white rounded-xl border border-[#E6E2D8] overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF9F6] border-b border-[#E6E2D8] text-[11px] text-zinc-500">
                        <th className="py-2.5 px-4">Customer</th>
                        <th className="py-2.5 px-3">Phone</th>
                        <th className="py-2.5 px-3">Email</th>
                        <th className="py-2.5 px-3">Tier</th>
                        <th className="py-2.5 px-3">Orders</th>
                        <th className="py-2.5 px-4">Amount Spent</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4]">
                      {customers.map((c) => (
                        <tr key={c.id} className="hover:bg-[#FAF9F6]">
                          <td className="py-3 px-4 font-bold text-[#111111]">{c.fullName}</td>
                          <td className="py-3 px-3 text-zinc-600">{c.phone ?? '—'}</td>
                          <td className="py-3 px-3 text-zinc-600">{c.email ?? '—'}</td>
                          <td className="py-3 px-3">{c.tier}</td>
                          <td className="py-3 px-3 font-semibold">{c.ordersCount}</td>
                          <td className="py-3 px-4 font-bold">{formatINR(c.totalSpentInr)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SYNC SOURCES TAB (Bambu Lab MakerWorld + Custom Websites) */}
          {tab === 'sync' && (
            <div className="max-w-6xl mx-auto space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-extrabold text-[#111111] flex items-center gap-2">
                    Bambu Lab MakerWorld Store Sync
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      {busyKey?.startsWith('sync-') ? 'Syncing Live (3s)' : 'Live Feed'}
                    </span>
                  </h1>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Sync 3D printable products directly from Bambu Lab MakerWorld or custom catalog feeds.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 bg-white border border-[#E6E2D8] rounded-lg px-2.5 h-9">
                    <span>Models / request:</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={syncLimit}
                      onChange={(e) =>
                        setSyncLimit(Math.min(50, Math.max(1, Number.parseInt(e.target.value, 10) || 20)))
                      }
                      className="w-16 text-xs font-bold text-[#111111] focus:outline-none text-right"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busyKey === 'sync-action-figures-list'}
                    onClick={() => void handleSyncActionFiguresList()}
                    className="px-3.5 h-9 rounded-lg bg-[#9E7722] text-white text-xs font-extrabold hover:bg-[#8A661B] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        busyKey === 'sync-action-figures-list' ? 'animate-spin' : ''
                      }`}
                    />
                    {busyKey === 'sync-action-figures-list'
                      ? `Syncing Page ${actionFigureSyncStatus?.pages ?? 1}/7...`
                      : 'Sync Action Figures List (7 credits)'}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === 'sync-marvel-realistic'}
                    onClick={() => {
                      setBusyKey('sync-marvel-realistic');
                      void adminService
                        .syncActionFiguresBatch({
                          pack: 'marvel_realistic',
                          limitPerQuery: Math.min(30, Math.max(1, syncLimit)),
                        })
                        .then((res) => {
                          pushToast({
                            title: 'Realistic Marvel Statues Synced',
                            description: `Fetched ${res.totals.fetched} • Created ${res.totals.created} • Published ${res.totals.published}`,
                            variant: 'gold',
                          });
                          return loadAll();
                        })
                        .catch((err) => {
                          pushToast({
                            title: 'Marvel Sync Error',
                            description: err instanceof Error ? err.message : 'Sync failed',
                            variant: 'error',
                          });
                        })
                        .finally(() => setBusyKey(null));
                    }}
                    className="px-3.5 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-extrabold hover:bg-zinc-900 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        busyKey === 'sync-marvel-realistic' ? 'animate-spin' : ''
                      }`}
                    />
                    {busyKey === 'sync-marvel-realistic'
                      ? 'Syncing Marvel...'
                      : 'Sync Marvel Statues (6 credits)'}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === 'sync-anime-realistic'}
                    onClick={() => {
                      setBusyKey('sync-anime-realistic');
                      void adminService
                        .syncActionFiguresBatch({
                          pack: 'anime_realistic',
                          limitPerQuery: Math.min(30, Math.max(1, syncLimit)),
                        })
                        .then((res) => {
                          pushToast({
                            title: 'Realistic Anime Statues Synced',
                            description: `Fetched ${res.totals.fetched} • Created ${res.totals.created} • Published ${res.totals.published}`,
                            variant: 'gold',
                          });
                          return loadAll();
                        })
                        .catch((err) => {
                          pushToast({
                            title: 'Anime Sync Error',
                            description: err instanceof Error ? err.message : 'Sync failed',
                            variant: 'error',
                          });
                        })
                        .finally(() => setBusyKey(null));
                    }}
                    className="px-3.5 h-9 rounded-lg gold-shimmer-btn text-xs font-extrabold hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        busyKey === 'sync-anime-realistic' ? 'animate-spin' : ''
                      }`}
                    />
                    {busyKey === 'sync-anime-realistic'
                      ? 'Syncing Anime...'
                      : 'Sync Anime Statues (6 credits)'}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === 'sync-trending-collection'}
                    onClick={() => {
                      setBusyKey('sync-trending-collection');
                      void adminService
                        .syncActionFiguresBatch({
                          pack: 'trending_collection',
                          limitPerQuery: Math.min(30, Math.max(1, syncLimit)),
                        })
                        .then((res) => {
                          pushToast({
                            title: 'Trending Collection Models Synced',
                            description: `Fetched ${res.totals.fetched} • Created ${res.totals.created} • Published ${res.totals.published}`,
                            variant: 'gold',
                          });
                          return loadAll();
                        })
                        .catch((err) => {
                          pushToast({
                            title: 'Trending Collection Sync Error',
                            description: err instanceof Error ? err.message : 'Sync failed',
                            variant: 'error',
                          });
                        })
                        .finally(() => setBusyKey(null));
                    }}
                    className="px-3.5 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-extrabold hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        busyKey === 'sync-trending-collection' ? 'animate-spin' : ''
                      }`}
                    />
                    {busyKey === 'sync-trending-collection'
                      ? 'Syncing Trending...'
                      : 'Sync Trending Collection'}
                  </button>
                </div>
              </div>

              {/* Import Public Bambu Lab MakerWorld Collection URL */}
              <div className="bg-white rounded-xl border border-[#DFC067] p-5 space-y-3 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[#9E7722]" />
                      Import from Your MakerWorld Collection URL
                    </h2>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Set your Bambu Lab collection to Public, paste its URL (e.g. https://makerworld.com/en/collections/123456), and click <strong className="text-[#111111]">Sync Only New Models</strong> to skip everything already on your website (or <strong className="text-[#111111]">Re-sync Full Collection</strong> to update all pages).
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    value={collectionUrl}
                    onChange={(e) => {
                      setCollectionUrl(e.target.value);
                      setCollectionSyncResult(null);
                    }}
                    placeholder="https://makerworld.com/en/collections/123456-my-collection"
                    className="flex-1 h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                  />
                  <button
                    type="button"
                    disabled={
                      busyKey === 'sync-collection' ||
                      busyKey === 'sync-collection-new' ||
                      !collectionUrl.trim()
                    }
                    onClick={() => void handleImportCollection(undefined, true, true)}
                    className="px-4 h-9 rounded-lg gold-shimmer-btn text-xs font-extrabold hover:opacity-90 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        busyKey === 'sync-collection-new' ? 'animate-spin' : ''
                      }`}
                    />
                    {busyKey === 'sync-collection-new' ? 'Syncing New Only...' : 'Sync Only New Models'}
                  </button>
                  <button
                    type="button"
                    disabled={
                      busyKey === 'sync-collection' ||
                      busyKey === 'sync-collection-new' ||
                      !collectionUrl.trim()
                    }
                    onClick={() => void handleImportCollection(undefined, true, false)}
                    className="px-3.5 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold hover:bg-zinc-800 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        busyKey === 'sync-collection' ? 'animate-spin' : ''
                      }`}
                    />
                    {busyKey === 'sync-collection' ? 'Importing All...' : 'Re-sync Full Collection'}
                  </button>
                  {collectionSyncResult?.nextCursor && (
                    <button
                      type="button"
                      disabled={busyKey === 'sync-collection' || busyKey === 'sync-collection-new'}
                      onClick={() =>
                        void handleImportCollection(collectionSyncResult.nextCursor, true, true)
                      }
                      className="px-3.5 h-9 rounded-lg border border-[#E6E2D8] bg-white text-[#111111] text-xs font-bold hover:border-[#C69A3B] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      Continue Remaining Pages
                    </button>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="inline-flex items-center gap-2 text-[11px] text-zinc-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={collectionStopWhenKnown}
                      onChange={(e) => setCollectionStopWhenKnown(e.target.checked)}
                      className="rounded border-[#DFC067] text-[#9E7722] focus:ring-[#C69A3B]"
                    />
                    <span>
                      Save credits: stop checking next pages once a page has only already-synced models (uncheck if you added new models at the end of your collection)
                    </span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-[11px] text-zinc-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={collectionFetchDetails}
                      onChange={(e) => setCollectionFetchDetails(e.target.checked)}
                      className="rounded border-[#DFC067] text-[#9E7722] focus:ring-[#C69A3B]"
                    />
                    <span>
                      Fetch all Bambu Lab gallery photos for newly imported models (uses 1 extra FetchLayer credit per new model)
                    </span>
                  </label>
                </div>
                {collectionSyncResult && (
                  <div className="space-y-1">
                    <p
                      className={`text-[11px] font-medium ${
                        collectionSyncResult.modelsCreated + collectionSyncResult.modelsUpdated > 0
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {collectionSyncResult.collectionTitle ? `${collectionSyncResult.collectionTitle}: ` : ''}
                      Fetched {collectionSyncResult.modelsFetched} • New Created {collectionSyncResult.modelsCreated} • Updated {collectionSyncResult.modelsUpdated}
                      {typeof collectionSyncResult.modelsSkippedExisting === 'number' &&
                      collectionSyncResult.modelsSkippedExisting > 0
                        ? ` • Skipped Already-Synced ${collectionSyncResult.modelsSkippedExisting}`
                        : ''}
                      {` • Published ${collectionSyncResult.modelsPublished} • Credits ${collectionSyncResult.creditsOrRequestsUsed}`}
                      {collectionSyncResult.stoppedEarly
                        ? ' • Stopped early (reached already-synced models)'
                        : collectionSyncResult.nextCursor
                        ? ' • More models available'
                        : ' • Complete'}
                    </p>
                    {collectionSyncResult.providerNotes &&
                      collectionSyncResult.providerNotes.length > 0 && (
                        <p className="text-[11px] text-zinc-500">
                          Notes: {collectionSyncResult.providerNotes.join(' | ')}
                        </p>
                      )}
                  </div>
                )}
              </div>

              {/* Multi-Image Gallery Enricher */}
              <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-[#111111]">
                      Multi-Image Gallery Sync for Existing Models
                    </h2>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Models synced with fast mode only store 1 cover image. Extract saved/public galleries for 0 credits, or fetch full MakerWorld photo galleries in controlled batches of 20 (1 FetchLayer credit per model, starting with your pinned &amp; top models first).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyKey === 'enrich-free_cache' || busyKey === 'enrich-fetchlayer'}
                      onClick={() => void handleEnrichProductGalleries('free_cache', 35)}
                      className="px-3.5 h-9 rounded-lg border border-[#E6E2D8] bg-[#FAF9F6] text-[#111111] text-xs font-bold hover:border-[#C69A3B] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          busyKey === 'enrich-free_cache' ? 'animate-spin' : ''
                        }`}
                      />
                      {busyKey === 'enrich-free_cache'
                        ? 'Scanning Free...'
                        : 'Extract Free Galleries (0 credits)'}
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === 'enrich-free_cache' || busyKey === 'enrich-fetchlayer'}
                      onClick={() => void handleEnrichProductGalleries('fetchlayer', 20)}
                      className="px-3.5 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-extrabold hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          busyKey === 'enrich-fetchlayer' ? 'animate-spin' : ''
                        }`}
                      />
                      {busyKey === 'enrich-fetchlayer'
                        ? 'Fetching Galleries...'
                        : 'Fetch Top 20 Galleries (≤20 credits)'}
                    </button>
                  </div>
                </div>
                {galleryEnrichStatus && (
                  <p className="text-[11px] font-medium text-emerald-700">
                    Checked {galleryEnrichStatus.processed} single-image models • Enriched {galleryEnrichStatus.enrichedProducts} products (+{galleryEnrichStatus.addedImages} gallery images) • Credits used {galleryEnrichStatus.creditsUsed} • Remaining 1-photo products: {galleryEnrichStatus.remainingSingleImageCount}
                  </p>
                )}
              </div>

              {/* Connected Sources Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {syncSources.map((src) => (
                  <div
                    key={src.id}
                    className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Box className="w-4 h-4 text-[#9E7722]" />
                          <h2 className="text-sm font-bold text-[#111111]">{src.name}</h2>
                        </div>
                        <p className="text-[11px] text-zinc-500 mt-1">{src.configHint}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          src.configured
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {src.configured ? 'Connected' : 'Needs Key'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={syncQueryBySource[src.id] ?? src.defaultQuery}
                        onChange={(e) =>
                          setSyncQueryBySource((prev) => ({ ...prev, [src.id]: e.target.value }))
                        }
                        placeholder="Keyword (e.g., vase, lamp, dragon)"
                        className="flex-1 h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyKey === `sync-${src.id}`}
                        onClick={() => void handleRunSync(src)}
                        className="px-3.5 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            busyKey === `sync-${src.id}` ? 'animate-spin' : ''
                          }`}
                        />
                        Sync Now
                      </button>
                      {!src.builtIn && (
                        <button
                          type="button"
                          onClick={() => void adminService.removeSyncSource(src.id).then(loadAll)}
                          className="p-2 rounded-lg border border-[#E6E2D8] text-zinc-500 hover:text-red-600 cursor-pointer"
                          title="Remove source"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {src.lastSyncedAt && (
                      <p className="text-[10px] text-zinc-400">
                        Last synced: {formatDateTime(src.lastSyncedAt)}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {/* Connect More Websites Form */}
              <form
                onSubmit={handleAddWebsiteSource}
                className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs"
              >
                <h2 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#9E7722]" />
                  Connect Another 3D Print Website (JSON Catalog Feed)
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={newSiteName}
                    onChange={(e) => setNewSiteName(e.target.value)}
                    placeholder="Website name (e.g. Printables Feed)"
                    className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                  />
                  <input
                    type="url"
                    required
                    value={newSiteUrl}
                    onChange={(e) => setNewSiteUrl(e.target.value)}
                    placeholder="https://example.com/api/models.json"
                    className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newSiteQuery}
                      onChange={(e) => setNewSiteQuery(e.target.value)}
                      placeholder="Default search keyword"
                      className="flex-1 h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busyKey === 'add-source'}
                      className="px-4 h-9 rounded-lg bg-[#111111] text-white text-xs font-bold hover:bg-zinc-800 cursor-pointer"
                    >
                      Add Site
                    </button>
                  </div>
                </div>
              </form>

              {/* Sync History Table */}
              <div className="bg-white rounded-xl border border-[#E6E2D8] overflow-hidden shadow-2xs">
                <div className="px-5 py-3.5 border-b border-[#EFECE4] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-zinc-500" />
                  <h2 className="text-sm font-bold text-[#111111]">Recent Sync Logs</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF9F6] border-b border-[#E6E2D8] text-[11px] text-zinc-500">
                        <th className="py-2 px-4">Provider</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Fetched</th>
                        <th className="py-2 px-3">Created</th>
                        <th className="py-2 px-3">Updated</th>
                        <th className="py-2 px-4">Started</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4]">
                      {syncLogs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-zinc-500">
                            No sync runs recorded yet.
                          </td>
                        </tr>
                      ) : (
                        syncLogs.map((l) => (
                          <tr key={l.id}>
                            <td className="py-2.5 px-4 font-semibold align-top">{l.provider}</td>
                            <td className="py-2.5 px-3 align-top">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusPillClass(
                                  l.status
                                )}`}
                              >
                                {l.status}
                              </span>
                              {l.errorMessage && (
                                <p className="mt-1 text-[11px] text-red-700 max-w-md leading-snug">
                                  {l.errorMessage}
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-3 align-top">{l.modelsFetched}</td>
                            <td className="py-2.5 px-3 align-top">{l.modelsCreated}</td>
                            <td className="py-2.5 px-3 align-top">{l.modelsUpdated}</td>
                            <td className="py-2.5 px-4 text-zinc-500 align-top">
                              {formatDateTime(l.startedAt)}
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

          {/* PRIVATE DISCOUNT CODES GENERATOR TAB */}
          {tab === 'discounts' && (
            <MarketplaceOpsPanel initialSubTab="coupons" lockSubTab onToast={pushToast} />
          )}

          {/* OFFERS, Q&A & RETURNS TAB */}
          {tab === 'ops' && (
            <MarketplaceOpsPanel initialSubTab="qa" onToast={pushToast} />
          )}

          {/* CHATS & ANALYTICS TAB */}
          {tab === 'analytics' && <ChatsAnalyticsPanel onToast={pushToast} />}

          {/* FEEDBACK & LEADS TAB */}
          {tab === 'feedback' && <FeedbackLeadsPanel onToast={pushToast} />}

          {/* PARTNER LINKS & EARNINGS TAB */}
          {tab === 'partners' && (
            <PartnersPanel
              onToast={pushToast}
              onOpenDiscounts={() => setTab('discounts')}
            />
          )}

          {/* SYSTEM HEALTH TAB */}
          {tab === 'health' && <SystemHealthPanel onToast={pushToast} />}

          {/* SETTINGS TAB */}
          {tab === 'settings' && <SettingsPanel onToast={pushToast} />}
        </main>
      </div>
    </div>
  );
};
