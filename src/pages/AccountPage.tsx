import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  CreditCard,
  FileDown,
  Heart,
  LogOut,
  MapPin,
  Package,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Truck,
  User,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AuthPanel } from '../components/auth/AuthModal';
import { EmptyState } from '../components/common/EmptyState';
import { ProductGrid } from '../components/product/ProductGrid';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../utils/format';
import { openPrintableInvoice } from '../utils/invoice';

type AccountTab =
  | 'profile'
  | 'orders'
  | 'track'
  | 'wishlist'
  | 'addresses'
  | 'payments'
  | 'recent';

export const AccountPage: React.FC<{ defaultTab?: AccountTab }> = ({
  defaultTab = 'orders',
}) => {
  const {
    user,
    isAuthenticated,
    logout,
    orders,
    wishlistProducts,
    addresses,
    removeAddress,
    setDefaultAddress,
    paymentMethods,
    recentlyViewedProducts,
    notifications,
    unreadNotificationsCount,
    enablePushNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    cancelOrder,
    requestOrderReturn,
    reorderItems,
    pushToast,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AccountTab>(defaultTab);
  const [trackingOrderId, setTrackingOrderId] = useState(orders[0]?.id ?? '');
  const [returnOrderTarget, setReturnOrderTarget] = useState<string | null>(null);
  const [returnType, setReturnType] = useState<'REPLACEMENT' | 'RETURN'>('REPLACEMENT');
  const [returnReason, setReturnReason] = useState('Damaged during shipping');
  const [returnNote, setReturnNote] = useState('');
  const [returnPhoto, setReturnPhoto] = useState('');
  const [orderActionBusy, setOrderActionBusy] = useState<string | null>(null);

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="bg-white border border-[#E6E2D8] rounded-2xl p-6 shadow-sm">
          <AuthPanel />
        </div>
      </div>
    );
  }

  const navItems: { id: AccountTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'orders', label: 'My Orders', icon: Package },
    { id: 'track', label: 'Track Orders', icon: Truck },
    { id: 'wishlist', label: 'Wishlist', icon: Heart },
    { id: 'addresses', label: 'Saved Addresses', icon: MapPin },
    { id: 'payments', label: 'Saved Payment Methods', icon: CreditCard },
    { id: 'recent', label: 'Recently Viewed', icon: Clock },
  ];

  const trackedOrder =
    orders.find(
      (o) => o.id.replace('#', '').toLowerCase() === trackingOrderId.replace('#', '').toLowerCase()
    ) ?? orders[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-[#FAF9F6] border border-[#E6E2D8] rounded-2xl p-5 flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#111111] text-[#EAD28B] font-extrabold flex items-center justify-center shrink-0">
              {user.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-[#111111] truncate">{user.name}</p>
              <p className="text-[11px] font-semibold text-[#9E7722]">{user.tier}</p>
            </div>
          </div>

          <nav className="bg-white border border-[#E6E2D8] rounded-2xl p-2 space-y-1">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  activeTab === id
                    ? 'bg-[#111111] text-[#EAD28B]'
                    : 'text-zinc-700 hover:bg-[#FAF9F6]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => void logout()}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              Logout
            </button>
          </nav>
        </aside>

        {/* Main Content Panel */}
        <div className="lg:col-span-9">
          {activeTab === 'profile' && (
            <div className="bg-white border border-[#E6E2D8] rounded-2xl p-6 space-y-5">
              <h1 className="text-xl font-extrabold text-[#111111]">My Profile</h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8]">
                  <p className="text-xs text-zinc-500">Full Name</p>
                  <p className="font-bold text-[#111111] mt-1">{user.name}</p>
                </div>
                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8]">
                  <p className="text-xs text-zinc-500">Email Address</p>
                  <p className="font-bold text-[#111111] mt-1">{user.email || 'Not added yet'}</p>
                </div>
                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8]">
                  <p className="text-xs text-zinc-500">Phone</p>
                  <p className="font-bold text-[#111111] mt-1">{user.phone || 'Not added yet'}</p>
                </div>
                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8]">
                  <p className="text-xs text-zinc-500">Membership &amp; Rewards</p>
                  <p className="font-bold text-[#9E7722] mt-1">
                    {user.tier} (Since {user.memberSince})
                  </p>
                  <p className="text-xs font-extrabold text-[#111111] mt-1 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-[#9E7722]" />
                    {user.rewardPoints ?? 0} Atelier Reward Points
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E6E2D8] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#111111] flex items-center gap-2">
                      <Bell className="w-4 h-4 text-[#9E7722]" />
                      Order &amp; Push Notifications
                      {unreadNotificationsCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#C69A3B] text-[#111111] text-[10px] font-extrabold">
                          {unreadNotificationsCount} unread
                        </span>
                      )}
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Receive instant order status, Razorpay payment receipts, and STL quote alerts.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void enablePushNotifications().then((ok) => {
                          pushToast({
                            title: ok ? 'Push Notifications Active' : 'Push Alerts Unavailable',
                            description: ok
                              ? 'You will receive browser alerts even when the tab is closed.'
                              : 'Allow notification permissions in your browser settings.',
                            variant: ok ? 'gold' : 'default',
                          });
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold cursor-pointer"
                    >
                      Enable Browser Alerts
                    </button>
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead()}
                        className="px-3 py-1.5 rounded-lg border border-[#E6E2D8] text-xs font-semibold text-zinc-700 hover:bg-[#FAF9F6] cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                </div>
                {notifications.length > 0 && (
                  <div className="divide-y divide-[#EFECE4] border border-[#E6E2D8] rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                    {notifications.slice(0, 6).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          if (!n.isRead) void markNotificationRead(n.id);
                        }}
                        className={`w-full text-left px-3.5 py-2.5 text-xs cursor-pointer ${
                          n.isRead ? 'bg-white opacity-75' : 'bg-[#FAF3DE]/30'
                        }`}
                      >
                        <p className="font-bold text-[#111111]">{n.title}</p>
                        <p className="text-zinc-600 mt-0.5">{n.body}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-4">
              <h1 className="text-xl font-extrabold text-[#111111]">My Orders</h1>
              {orders.length === 0 ? (
                <EmptyState
                  icon={<Package className="w-6 h-6" />}
                  title="No orders placed yet"
                  description="Once you place an order, you can inspect and track every stage from 3D printing to delivery here."
                  actionLabel="EXPLORE DESIGNS"
                  actionTo="/shop"
                />
              ) : (
                orders.map((order) => (
                  <div
                    key={order.id}
                    className="bg-white border border-[#E6E2D8] rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-100">
                      <div>
                        <p className="text-sm font-extrabold text-[#111111]">
                          Order {order.id}
                        </p>
                        <p className="text-xs text-zinc-500">
                          Placed on {order.createdAt} • Est. Delivery {order.estimatedDelivery}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#FAF3DE] border border-[#DFC067] text-[#8E6919]">
                          Status: {order.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => openPrintableInvoice(order)}
                          className="px-3 py-1.5 rounded-lg border border-[#E6E2D8] text-xs font-bold text-[#111111] hover:bg-[#FAF9F6] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5 text-[#9E7722]" />
                          Invoice
                        </button>
                        <button
                          type="button"
                          disabled={orderActionBusy === `reorder-${order.id}`}
                          onClick={async () => {
                            setOrderActionBusy(`reorder-${order.id}`);
                            try {
                              await reorderItems(order);
                            } finally {
                              setOrderActionBusy(null);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[#E6E2D8] text-xs font-bold text-[#111111] hover:bg-[#FAF9F6] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <ShoppingBag className="w-3.5 h-3.5 text-[#9E7722]" />
                          Buy Again
                        </button>
                        {order.status === 'Order Placed' && (
                          <button
                            type="button"
                            disabled={orderActionBusy === `cancel-${order.id}`}
                            onClick={async () => {
                              setOrderActionBusy(`cancel-${order.id}`);
                              try {
                                await cancelOrder(order.id);
                              } catch (err) {
                                pushToast({
                                  title: 'Cancel failed',
                                  description: err instanceof Error ? err.message : 'Try again',
                                  variant: 'error',
                                });
                              } finally {
                                setOrderActionBusy(null);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg border border-red-200 text-xs font-bold text-red-600 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancel Order
                          </button>
                        )}
                        {(order.status === 'Shipped' || order.status === 'Delivered') && (
                          <button
                            type="button"
                            onClick={() =>
                              setReturnOrderTarget((prev) => (prev === order.id ? null : order.id))
                            }
                            className="px-3 py-1.5 rounded-lg border border-[#E6E2D8] text-xs font-bold text-zinc-700 hover:bg-[#FAF9F6] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-[#9E7722]" />
                            Return / Replace
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setTrackingOrderId(order.id);
                            setActiveTab('track');
                          }}
                          className="px-4 py-1.5 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold cursor-pointer"
                        >
                          Track Order
                        </button>
                      </div>
                    </div>

                    {order.returnRequests && order.returnRequests.length > 0 && (
                      <div className="bg-[#FAF9F6] border border-[#E6E2D8] rounded-xl p-3 text-xs space-y-1">
                        {order.returnRequests.map((req) => (
                          <p key={req.id} className="font-semibold text-zinc-700">
                            {req.type} ({req.status}): {req.reason}
                            {req.adminNote ? ` — Studio note: ${req.adminNote}` : ''}
                          </p>
                        ))}
                      </div>
                    )}

                    {returnOrderTarget === order.id && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setOrderActionBusy(`return-${order.id}`);
                          try {
                            await requestOrderReturn(order.id, {
                              type: returnType,
                              reason: returnReason,
                              note: returnNote.trim() || undefined,
                              photoUrl: returnPhoto || undefined,
                            });
                            setReturnOrderTarget(null);
                            setReturnNote('');
                            setReturnPhoto('');
                          } catch (err) {
                            pushToast({
                              title: 'Request failed',
                              description: err instanceof Error ? err.message : 'Try again',
                              variant: 'error',
                            });
                          } finally {
                            setOrderActionBusy(null);
                          }
                        }}
                        className="bg-[#FAF9F6] border border-[#DFC067] rounded-xl p-4 space-y-2.5 text-xs"
                      >
                        <p className="font-bold text-[#111111]">
                          Request Replacement or Return for {order.id}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={returnType}
                            onChange={(e) => setReturnType(e.target.value as 'REPLACEMENT' | 'RETURN')}
                            className="h-9 px-2.5 rounded-lg border border-[#E6E2D8] bg-white"
                          >
                            <option value="REPLACEMENT">Free Broken-Print Replacement</option>
                            <option value="RETURN">7-Day Return &amp; Refund</option>
                          </select>
                          <select
                            value={returnReason}
                            onChange={(e) => setReturnReason(e.target.value)}
                            className="h-9 px-2.5 rounded-lg border border-[#E6E2D8] bg-white"
                          >
                            <option>Damaged during shipping</option>
                            <option>Wrong size or color received</option>
                            <option>Print finish / structural defect</option>
                            <option>Item missing in package</option>
                          </select>
                        </div>
                        <textarea
                          rows={2}
                          value={returnNote}
                          onChange={(e) => setReturnNote(e.target.value)}
                          placeholder="Describe issue or share unboxing note..."
                          className="w-full p-2.5 rounded-lg border border-[#E6E2D8] bg-white"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-[11px] font-semibold text-[#9E7722] cursor-pointer">
                            {returnPhoto ? 'Photo attached ✓' : 'Attach unboxing photo (optional)'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const r = new FileReader();
                                r.onload = () => setReturnPhoto(String(r.result ?? ''));
                                r.readAsDataURL(file);
                              }}
                            />
                          </label>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setReturnOrderTarget(null)}
                              className="px-3 py-1.5 rounded-lg border border-[#E6E2D8] bg-white font-semibold cursor-pointer"
                            >
                              Close
                            </button>
                            <button
                              type="submit"
                              disabled={orderActionBusy === `return-${order.id}`}
                              className="px-4 py-1.5 rounded-lg bg-[#111111] text-[#EAD28B] font-bold cursor-pointer disabled:opacity-50"
                            >
                              Submit Request
                            </button>
                          </div>
                        </div>
                      </form>
                    )}

                    <div className="space-y-2.5">
                      {order.items.map((item) => (
                        <div key={item.id} className="flex items-center gap-3.5">
                          <img
                            src={item.product.images[0]}
                            alt={item.product.name}
                            className="w-14 h-14 rounded-lg object-cover bg-[#FAF9F6]"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-[#111111] truncate">
                              {item.product.name}
                            </p>
                            <p className="text-xs text-zinc-500">
                              {item.selectedSize} • {item.selectedColor} • Qty {item.quantity}
                            </p>
                          </div>
                          <p className="text-sm font-bold text-[#111111]">
                            {formatINR(order.totalAmount)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'track' && (
            <div className="bg-white border border-[#E6E2D8] rounded-2xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h1 className="text-xl font-extrabold text-[#111111]">Track Order</h1>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={trackingOrderId}
                    onChange={(e) => setTrackingOrderId(e.target.value)}
                    placeholder="Enter Order ID"
                    className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs font-bold focus:outline-none focus:border-[#C69A3B]"
                  />
                </div>
              </div>

              {trackedOrder ? (
                <div className="space-y-5">
                  <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8] flex flex-wrap justify-between gap-2 text-sm">
                    <span>
                      Tracking: <strong className="text-[#111111]">{trackedOrder.id}</strong>
                    </span>
                    <span className="font-bold text-[#9E7722]">{trackedOrder.status}</span>
                  </div>

                  <div className="space-y-4 pl-2">
                    {trackedOrder.timeline.map((step) => (
                      <div key={step.label} className="flex items-start gap-3.5">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                            step.completed
                              ? 'gold-metallic-bg text-[#111111]'
                              : 'bg-zinc-100 border border-zinc-300 text-zinc-400'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p
                            className={`text-sm font-bold ${
                              step.completed ? 'text-[#111111]' : 'text-zinc-400'
                            }`}
                          >
                            {step.label}
                          </p>
                          <p className="text-xs text-zinc-500">{step.date}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-500 py-4">
                  No orders available to track yet. Place an order to view live production stages.
                </p>
              )}
            </div>
          )}

          {activeTab === 'wishlist' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h1 className="text-xl font-extrabold text-[#111111]">
                  Saved Wishlist ({wishlistProducts.length})
                </h1>
                <Link to="/wishlist" className="text-xs font-bold text-[#9E7722] hover:underline">
                  Open Full Wishlist →
                </Link>
              </div>
              {wishlistProducts.length > 0 ? (
                <ProductGrid products={wishlistProducts} />
              ) : (
                <EmptyState
                  title="Nothing saved yet."
                  actionLabel="EXPLORE PRODUCTS"
                  actionTo="/shop"
                />
              )}
            </div>
          )}

          {activeTab === 'addresses' && (
            <div className="bg-white border border-[#E6E2D8] rounded-2xl p-6 space-y-4">
              <h1 className="text-xl font-extrabold text-[#111111]">Saved Addresses</h1>
              {addresses.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No delivery address saved yet. You can add one during checkout anytime.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className={`p-4 rounded-xl border ${
                        addr.isDefault ? 'border-[#C69A3B] bg-[#FAF3DE]/25' : 'border-[#E6E2D8]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-[#111111] text-[#EAD28B]">
                          {addr.label}
                        </span>
                        {addr.isDefault && (
                          <span className="text-[11px] font-bold text-[#9E7722]">Default</span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-[#111111]">{addr.fullName}</p>
                      <p className="text-xs text-zinc-600 mt-1">
                        {addr.street}, {addr.city}, {addr.state} – {addr.pinCode}
                      </p>
                      <p className="text-xs text-zinc-500 mt-1">{addr.phone}</p>
                      <div className="flex items-center gap-3 mt-3 pt-2 border-t border-zinc-100 text-xs font-semibold">
                        {!addr.isDefault && (
                          <button
                            type="button"
                            onClick={() => void setDefaultAddress(addr.id)}
                            className="text-[#9E7722] hover:underline cursor-pointer"
                          >
                            Set Default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void removeAddress(addr.id)}
                          className="text-zinc-400 hover:text-red-600 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="bg-white border border-[#E6E2D8] rounded-2xl p-6 space-y-4">
              <h1 className="text-xl font-extrabold text-[#111111]">
                Payment Methods
              </h1>
              {paymentMethods.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No saved payment methods yet. Choose UPI, Card, Net Banking, or Cash on Delivery at checkout.
                </p>
              ) : (
                <div className="space-y-3">
                  {paymentMethods.map((pm) => (
                    <div
                      key={pm.id}
                      className="p-4 rounded-xl border border-[#E6E2D8] flex items-center justify-between"
                    >
                      <div>
                        <p className="text-sm font-bold text-[#111111]">{pm.label}</p>
                        <p className="text-xs text-zinc-500 mt-0.5">{pm.detail}</p>
                      </div>
                      {pm.isDefault && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#FAF3DE] text-[#8E6919] border border-[#DFC067]">
                          Primary
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'recent' && (
            <div className="space-y-4">
              <h1 className="text-xl font-extrabold text-[#111111]">Recently Viewed</h1>
              <ProductGrid products={recentlyViewedProducts} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
