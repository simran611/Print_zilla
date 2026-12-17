import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  FolderKanban,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShoppingCart,
  Star,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  adminService,
  type AdminAnalyticsResponse,
  type AdminChatThreadDetail,
  type AdminChatThreadSummary,
} from '../../services/adminService';
import { formatINR } from '../../utils/format';

interface Props {
  onToast: (t: { title: string; description?: string; variant?: 'default' | 'gold' | 'error' }) => void;
}

export const ChatsAnalyticsPanel: React.FC<Props> = ({ onToast }) => {
  const [subTab, setSubTab] = useState<'analytics' | 'chats'>('analytics');
  const [days, setDays] = useState<number>(14);
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null);
  const [threads, setThreads] = useState<AdminChatThreadSummary[]>([]);
  const [chatFilter, setChatFilter] = useState<'ALL' | 'OPEN' | 'PENDING' | 'RESOLVED'>('ALL');
  const [selectedThread, setSelectedThread] = useState<AdminChatThreadDetail | null>(null);
  const [replyText, setReplyText] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // New conversation modal/inline state
  const [showNewChat, setShowNewChat] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [analyticsRes, threadsRes] = await Promise.all([
        adminService.getAnalytics(days),
        adminService.listChats(chatFilter),
      ]);
      setAnalytics(analyticsRes);
      setThreads(threadsRes);
    } catch (err) {
      if (!silent) {
        onToast({
          title: 'Unable to load analytics & chats',
          description: err instanceof Error ? err.message : 'Try again',
          variant: 'error',
        });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [days, chatFilter, onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Live auto-refresh every 3s while Support Chats sub-tab is open & visible
  useEffect(() => {
    if (subTab !== 'chats') return;
    const syncChatsLive = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void adminService
        .listChats(chatFilter)
        .then((list) => setThreads(list))
        .catch(() => {});
      if (selectedThread?.id) {
        void adminService
          .getChatThread(selectedThread.id)
          .then((detail) => setSelectedThread(detail))
          .catch(() => {});
      }
    };
    const interval = window.setInterval(syncChatsLive, 3000);
    document.addEventListener('visibilitychange', syncChatsLive);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', syncChatsLive);
    };
  }, [subTab, chatFilter, selectedThread?.id]);

  useEffect(() => {
    if (subTab === 'chats' && selectedThread?.messages.length) {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [subTab, selectedThread?.messages.length]);

  const openThread = async (id: string) => {
    setBusy(true);
    try {
      const detail = await adminService.getChatThread(id);
      setSelectedThread(detail);
      setThreads((prev) =>
        prev.map((t) => (t.id === id ? { ...t, unreadAdminCount: 0 } : t))
      );
    } catch (err) {
      onToast({
        title: 'Could not open chat',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThread || !replyText.trim()) return;
    setBusy(true);
    try {
      await adminService.replyToChat(selectedThread.id, { body: replyText.trim() });
      setReplyText('');
      await openThread(selectedThread.id);
      await loadData();
    } catch (err) {
      onToast({
        title: 'Failed to send reply',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (status: 'OPEN' | 'PENDING' | 'RESOLVED') => {
    if (!selectedThread) return;
    setBusy(true);
    try {
      await adminService.updateChatThread(selectedThread.id, { status });
      setSelectedThread((prev) => (prev ? { ...prev, status } : null));
      await loadData();
      onToast({ title: `Conversation marked ${status}`, variant: 'gold' });
    } catch (err) {
      onToast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim() || !newSubject.trim() || !newMessage.trim()) return;
    setBusy(true);
    try {
      await adminService.createChatThread({
        customerName: newCustomerName.trim(),
        customerPhone: newCustomerPhone.trim() || undefined,
        subject: newSubject.trim(),
        message: newMessage.trim(),
      });
      setNewCustomerName('');
      setNewCustomerPhone('');
      setNewSubject('');
      setNewMessage('');
      setShowNewChat(false);
      await loadData();
      onToast({ title: 'Conversation started', variant: 'gold' });
    } catch (err) {
      onToast({
        title: 'Could not start chat',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const maxDailyRevenue = Math.max(
    1,
    ...(analytics?.dailySeries.map((d) => d.revenueInr) ?? [1])
  );
  const maxDailyOrders = Math.max(
    1,
    ...(analytics?.dailySeries.map((d) => d.ordersCount) ?? [1])
  );

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#111111] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#9E7722]" />
            Chats &amp; Store Analytics
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Track revenue trends, customer repeat rate, product velocity &amp; respond to live support chats.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-white border border-[#E6E2D8] p-1">
            <button
              type="button"
              onClick={() => setSubTab('analytics')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                subTab === 'analytics'
                  ? 'bg-[#111111] text-[#EAD28B]'
                  : 'text-zinc-600 hover:text-[#111111]'
              }`}
            >
              Analytics
            </button>
            <button
              type="button"
              onClick={() => setSubTab('chats')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                subTab === 'chats'
                  ? 'bg-[#111111] text-[#EAD28B]'
                  : 'text-zinc-600 hover:text-[#111111]'
              }`}
            >
              Customer Chats
              {(analytics?.summary.openChatsCount ?? 0) > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-[#111111] text-[10px] font-extrabold">
                  {analytics?.summary.openChatsCount}
                </span>
              )}
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3 h-9 rounded-lg bg-white border border-[#E6E2D8] text-xs font-semibold text-zinc-700 hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {subTab === 'analytics' && analytics && (
        <>
          {/* Timeframe Selector & KPIs */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-500">
              Showing store performance across last {days} days + lifetime totals
            </span>
            <div className="flex gap-1.5">
              {[7, 14, 30, 90].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                    days === d
                      ? 'bg-[#111111] text-[#EAD28B] border-zinc-900'
                      : 'bg-white text-zinc-600 border-[#E6E2D8] hover:bg-[#FAF9F6]'
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 shadow-2xs">
              <p className="text-xs text-zinc-500 font-medium">Gross Store Revenue</p>
              <p className="text-2xl font-extrabold text-[#111111] mt-1">
                {formatINR(analytics.summary.revenueInr)}
              </p>
              <p className="text-[11px] text-zinc-400 mt-1">
                AOV {formatINR(analytics.summary.averageOrderValueInr)} •{' '}
                {analytics.summary.paidOrdersCount} paid
              </p>
            </div>
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 shadow-2xs">
              <p className="text-xs text-zinc-500 font-medium">Customer Repeat Rate</p>
              <p className="text-2xl font-extrabold text-[#111111] mt-1">
                {analytics.summary.repeatRatePercent}%
              </p>
              <p className="text-[11px] text-zinc-400 mt-1">
                {analytics.summary.repeatCustomers} repeat buyers of {analytics.summary.totalCustomers}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 shadow-2xs">
              <p className="text-xs text-zinc-500 font-medium">Customer Review Score</p>
              <p className="text-2xl font-extrabold text-[#111111] mt-1 inline-flex items-center gap-1.5">
                {analytics.summary.avgReviewRating.toFixed(1)}
                <Star className="w-5 h-5 fill-[#C69A3B] text-[#C69A3B]" />
              </p>
              <p className="text-[11px] text-zinc-400 mt-1">
                Across {analytics.summary.totalReviews} verified/store reviews
              </p>
            </div>
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 shadow-2xs">
              <p className="text-xs text-zinc-500 font-medium">Partner &amp; Quote Pipeline</p>
              <p className="text-2xl font-extrabold text-[#111111] mt-1">
                {analytics.summary.partnerConversions} sales
              </p>
              <p className="text-[11px] text-zinc-400 mt-1">
                {analytics.summary.partnerClicks} clicks • {analytics.summary.quotesCount} STL quotes
              </p>
            </div>
          </div>

          {/* Visitor Acquisition & Storefront Funnel */}
          <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#9E7722]" />
                Visitor Traffic, First-Time Visitors &amp; Store Funnel ({days}d)
              </h2>
              <span className="text-[11px] font-semibold text-[#9E7722] bg-[#FAF6EB] border border-[#E6E2D8] px-2.5 py-0.5 rounded-full">
                {analytics.visitorStats.todayNewVisitors} new visitors today •{' '}
                {analytics.visitorStats.totalVisitsAllTime} total visits
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                {
                  label: '1st-Time Visitors',
                  value: analytics.visitorStats.firstTimeVisitorsInPeriod,
                  sub: `${analytics.visitorStats.totalUniqueVisitors} total unique`,
                },
                {
                  label: 'Returning Visitors',
                  value: analytics.visitorStats.returningVisitorsInPeriod,
                  sub: `${analytics.visitorStats.pageVisitsInPeriod} sessions (${days}d)`,
                },
                {
                  label: 'Product Clicks',
                  value: analytics.visitorStats.productClicksInPeriod,
                  sub: `${analytics.visitorStats.wishlistAddsInPeriod} wishlist adds`,
                },
                {
                  label: 'Searches Run',
                  value: analytics.visitorStats.searchesInPeriod,
                  sub: `${analytics.visitorStats.categoryClicksInPeriod} category clicks`,
                },
                {
                  label: 'Added to Cart',
                  value:
                    analytics.visitorStats.cartAddsInPeriod +
                    analytics.visitorStats.buyNowClicksInPeriod,
                  sub: `${analytics.visitorStats.buyNowClicksInPeriod} Buy Now clicks`,
                },
                {
                  label: 'Checkout -> Orders',
                  value: `${analytics.visitorStats.checkoutStartsInPeriod} -> ${analytics.summary.ordersCount}`,
                  sub: `${analytics.summary.paidOrdersCount} paid orders`,
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl bg-[#FAF9F6] border border-[#E6E2D8] p-3"
                >
                  <p className="text-[11px] font-semibold text-zinc-500">{stat.label}</p>
                  <p className="text-lg font-extrabold text-[#111111] mt-0.5">{stat.value}</p>
                  <p className="text-[10px] text-zinc-500 mt-0.5">{stat.sub}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Daily Revenue & Orders Bar Chart */}
          <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#9E7722]" />
                Daily Revenue &amp; Order Volume ({days} Days)
              </h2>
              <div className="flex items-center gap-3 text-[11px] text-zinc-500">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#111111]" /> Revenue
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#C69A3B]" /> Orders
                </span>
              </div>
            </div>

            <div className="grid grid-cols-7 sm:grid-cols-14 gap-2 items-end h-44 pt-4 overflow-x-auto">
              {analytics.dailySeries.slice(-14).map((d) => {
                const revHeight = Math.max(4, Math.round((d.revenueInr / maxDailyRevenue) * 100));
                const ordHeight = Math.max(4, Math.round((d.ordersCount / maxDailyOrders) * 100));
                return (
                  <div
                    key={d.date}
                    title={`${d.label}: ${formatINR(d.revenueInr)} • ${d.ordersCount} orders • ${d.newVisitorsCount ?? 0} new visitors`}
                    className="flex flex-col items-center gap-1.5 h-full justify-end min-w-[32px]"
                  >
                    <div className="w-full flex items-end justify-center gap-0.5 h-32">
                      <div
                        className="w-2.5 rounded-t bg-[#111111] transition-all"
                        style={{ height: `${revHeight}%` }}
                      />
                      <div
                        className="w-1.5 rounded-t bg-[#C69A3B] transition-all"
                        style={{ height: `${ordHeight}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-zinc-500 whitespace-nowrap">{d.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Behavioral Demand Grid: Most Added to Cart, Most Clicked Products, Most Bought */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
              <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#9E7722]" />
                Most Added to Cart
              </h3>
              {analytics.mostAddedToCart.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No cart activity recorded yet. Customer Add-to-Cart &amp; Buy-Now actions appear here live.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {analytics.mostAddedToCart.map((p, idx) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-zinc-800 truncate">
                        {idx + 1}. {p.name}
                      </span>
                      <span className="shrink-0 font-bold text-[#111111] text-[11px]">
                        {p.addToCartCount + p.buyNowCount} adds • {p.activeCartUnits} in cart
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
              <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#9E7722]" />
                Most Clicked / Viewed Products
              </h3>
              {analytics.mostClickedProducts.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No product clicks recorded yet. Product opens from Home, Shop &amp; Search track automatically.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {analytics.mostClickedProducts.map((p, idx) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-zinc-800 truncate">
                        {idx + 1}. {p.name}
                      </span>
                      <span className="shrink-0 font-bold text-[#111111] text-[11px]">
                        {p.clicks} clicks ({p.uniqueVisitors} users)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
              <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#9E7722]" />
                Most Bought Designs
              </h3>
              {analytics.topProducts.length === 0 ? (
                <p className="text-xs text-zinc-500">No completed orders recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {analytics.topProducts.map((p, idx) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-zinc-800 truncate">
                        {idx + 1}. {p.name}
                      </span>
                      <span className="shrink-0 font-bold text-[#111111]">
                        {p.unitsSold}× • {formatINR(p.revenueInr)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Categories Clicked, Search Keywords & Payment Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
              <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-[#9E7722]" />
                Most Clicked Categories
              </h3>
              <div className="space-y-2.5">
                {analytics.mostClickedCategories.slice(0, 8).map((c) => (
                  <div key={c.slug} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-800 font-semibold truncate">{c.name}</span>
                    <span className="shrink-0 text-[11px] font-bold text-[#111111]">
                      {c.clicks} clicks • {c.unitsSold} sold
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
              <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <Search className="w-4 h-4 text-[#9E7722]" />
                Top Searched Keywords
              </h3>
              {analytics.topSearchQueries.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No searches tracked yet. Customer searches appear here with search frequency.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {analytics.topSearchQueries.map((sq) => (
                    <span
                      key={sq.query}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF9F6] border border-[#E6E2D8] text-xs"
                    >
                      <span className="font-semibold text-[#111111]">"{sq.query}"</span>
                      <span className="px-1.5 py-0.2 rounded-full bg-[#111111] text-[#EAD28B] text-[10px] font-bold">
                        {sq.searches}×
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
              <h3 className="text-sm font-bold text-[#111111]">Payment Methods &amp; Ratings</h3>
              {analytics.paymentBreakdown.length === 0 ? (
                <p className="text-xs text-zinc-500">No payment data yet.</p>
              ) : (
                <div className="space-y-2">
                  {analytics.paymentBreakdown.map((pm) => (
                    <div key={pm.method} className="flex items-center justify-between text-xs">
                      <span className="px-2 py-0.5 rounded bg-zinc-100 font-bold text-zinc-800">
                        {pm.method}
                      </span>
                      <span className="text-zinc-600">{pm.count} orders</span>
                      <span className="font-bold text-[#111111]">{formatINR(pm.revenueInr)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="pt-2 border-t border-[#EFECE4] flex items-center justify-between text-[11px] text-zinc-500">
                {analytics.ratingDistribution.map((r) => (
                  <span key={r.stars}>
                    {r.stars}★: <strong className="text-[#111111]">{r.count}</strong>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {subTab === 'chats' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {(['ALL', 'OPEN', 'PENDING', 'RESOLVED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setChatFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    chatFilter === st
                      ? 'bg-[#111111] text-[#EAD28B] border-zinc-900'
                      : 'bg-white text-zinc-600 border-[#E6E2D8] hover:bg-[#FAF9F6]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowNewChat((prev) => !prev)}
              className="px-3.5 h-9 rounded-lg gold-shimmer-btn text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Customer Chat
            </button>
          </div>

          {showNewChat && (
            <form
              onSubmit={handleCreateChat}
              className="bg-white rounded-xl border border-[#E6E2D8] p-4 space-y-3 shadow-2xs"
            >
              <h3 className="text-xs font-bold text-[#111111]">Start Concierge Conversation</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  placeholder="Customer name"
                  className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                />
                <input
                  type="text"
                  value={newCustomerPhone}
                  onChange={(e) => setNewCustomerPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                />
                <input
                  type="text"
                  required
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="Subject (e.g. Custom STL quote #PZ...)"
                  className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type initial message..."
                  className="flex-1 h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold cursor-pointer"
                >
                  Create Thread
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[420px]">
            {/* Thread List */}
            <div className="bg-white rounded-xl border border-[#E6E2D8] overflow-hidden shadow-2xs divide-y divide-[#EFECE4]">
              {threads.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500">
                  No support chats yet. Storefront messages sent via the Live Chat concierge appear here immediately.
                </div>
              ) : (
                threads.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void openThread(t.id)}
                    className={`w-full p-4 text-left hover:bg-[#FAF9F6] transition cursor-pointer ${
                      selectedThread?.id === t.id ? 'bg-amber-50/60' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#111111] truncate">
                        {t.customerName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          t.status === 'RESOLVED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : t.status === 'PENDING'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-sky-50 text-sky-700 border-sky-200'
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-zinc-700 truncate mt-1">
                      {t.subject}
                    </p>
                    <p className="text-[11px] text-zinc-500 line-clamp-1 mt-0.5">
                      {t.lastMessagePreview}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-zinc-400 mt-1.5">
                      <span>{new Date(t.lastMessageAt).toLocaleString('en-IN')}</span>
                      {t.unreadAdminCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white font-bold">
                          {t.unreadAdminCount} new
                        </span>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Active Conversation */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-[#E6E2D8] shadow-2xs flex flex-col">
              {!selectedThread ? (
                <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-zinc-500 space-y-2">
                  <MessageSquare className="w-8 h-8 text-zinc-300" />
                  <p className="text-xs font-semibold">Select a conversation on the left to read and reply</p>
                </div>
              ) : (
                <>
                  <div className="px-5 py-3.5 border-b border-[#EFECE4] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#111111] flex items-center gap-2">
                        <span>{selectedThread.customerName}</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Live (3s)
                        </span>
                        {selectedThread.customerPhone && (
                          <span className="text-xs font-medium text-zinc-500">
                            • {selectedThread.customerPhone}
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-zinc-500">{selectedThread.subject}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStatusChange('PENDING')}
                        className="px-2.5 py-1 rounded-lg border border-[#E6E2D8] text-[11px] font-bold text-zinc-700 hover:bg-[#FAF9F6] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Clock className="w-3 h-3" /> Pending
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStatusChange('RESOLVED')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Resolve
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-96 bg-[#FAF9F6]/60">
                    {selectedThread.messages.map((m) => {
                      const isAdmin = m.senderType === 'ADMIN';
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[80%] rounded-xl px-3.5 py-2.5 text-xs ${
                              isAdmin
                                ? 'bg-[#111111] text-white'
                                : 'bg-white border border-[#E6E2D8] text-zinc-800'
                            }`}
                          >
                            <p className="text-[10px] opacity-70 font-semibold mb-0.5">
                              {m.senderName} • {new Date(m.createdAt).toLocaleTimeString('en-IN')}
                            </p>
                            <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={chatBottomRef} />
                  </div>

                  <form
                    onSubmit={handleSendReply}
                    className="p-3.5 border-t border-[#EFECE4] flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Reply as Print Zilla Studio..."
                      className="flex-1 h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs focus:outline-none focus:border-zinc-400"
                    />
                    <button
                      type="submit"
                      disabled={busy || !replyText.trim()}
                      className="px-4 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send Reply
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
