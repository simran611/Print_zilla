import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, CreditCard, RefreshCw, Save, Settings } from 'lucide-react';
import {
  adminService,
  type AdminSettingsResponse,
  type AdminStoreSettings,
} from '../../services/adminService';

interface Props {
  onToast: (t: { title: string; description?: string; variant?: 'default' | 'gold' | 'error' }) => void;
}

export const SettingsPanel: React.FC<Props> = ({ onToast }) => {
  const [form, setForm] = useState<AdminStoreSettings | null>(null);
  const [integrations, setIntegrations] = useState<AdminSettingsResponse['integrations'] | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingAlert, setTestingAlert] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.getSettings();
      setForm(res.settings);
      setIntegrations(res.integrations);
    } catch (err) {
      onToast({
        title: 'Unable to load settings',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const updated = await adminService.updateSettings({
        storeName: form.storeName,
        supportEmail: form.supportEmail,
        supportPhone: form.supportPhone,
        announcementEnabled: form.announcementEnabled,
        announcementText: form.announcementText,
        dispatchPromiseText: form.dispatchPromiseText,
        pricePerGramInr: form.pricePerGramInr,
        freeShippingThresholdInr: form.freeShippingThresholdInr,
        standardDeliveryFeeInr: form.standardDeliveryFeeInr,
        customQuoteBaseInr: form.customQuoteBaseInr,
        codEnabled: form.codEnabled,
        upiEnabled: form.upiEnabled,
        cardEnabled: form.cardEnabled,
        autoSyncEnabled: form.autoSyncEnabled,
        makerworldOnlyMode: form.makerworldOnlyMode,
        defaultSyncLimit: form.defaultSyncLimit,
        maintenanceMode: form.maintenanceMode,
        orderAlertEmail: form.orderAlertEmail,
        lowRatingAlertThreshold: form.lowRatingAlertThreshold,
      });
      setForm(updated);
      onToast({
        title: 'Store settings saved',
        description: 'Changes persisted to PostgreSQL & catalog caches refreshed.',
        variant: 'gold',
      });
    } catch (err) {
      onToast({
        title: 'Failed to save settings',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !form) {
    return (
      <div className="max-w-5xl mx-auto bg-white rounded-xl border border-[#E6E2D8] p-8 text-center text-xs text-zinc-500">
        Loading studio configuration...
      </div>
    );
  }

  if (!form) return null;

  return (
    <form onSubmit={handleSave} className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#111111] flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#9E7722]" />
            Studio Settings &amp; Store Rules
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Configure storefront branding, weight-based pricing rates, shipping thresholds, payments &amp; alerts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSettings()}
            className="px-3 h-9 rounded-lg bg-white border border-[#E6E2D8] text-xs font-semibold text-zinc-700 hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Reload
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-extrabold hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* Storefront & Contact */}
      <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-4 shadow-2xs">
        <h2 className="text-sm font-bold text-[#111111]">Storefront &amp; Concierge Info</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-zinc-600 mb-1">Store Name</label>
            <input
              type="text"
              required
              value={form.storeName}
              onChange={(e) => setForm({ ...form, storeName: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8]"
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-600 mb-1">Support Email</label>
            <input
              type="email"
              required
              value={form.supportEmail}
              onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8]"
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-600 mb-1">Support Phone</label>
            <input
              type="text"
              required
              value={form.supportPhone}
              onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-zinc-600 mb-1">Dispatch Promise Copy</label>
            <input
              type="text"
              value={form.dispatchPromiseText}
              onChange={(e) => setForm({ ...form, dispatchPromiseText: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8]"
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-600 mb-1">Top Announcement Text</label>
            <input
              type="text"
              value={form.announcementText}
              onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8]"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1 text-xs font-semibold text-zinc-800">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.announcementEnabled}
              onChange={(e) => setForm({ ...form, announcementEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#111111]"
            />
            Show Storefront Announcement Banner
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-amber-800">
            <input
              type="checkbox"
              checked={form.maintenanceMode}
              onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
              className="w-4 h-4 accent-[#111111]"
            />
            Maintenance Mode Banner
          </label>
        </div>
      </div>

      {/* Pricing & Shipping */}
      <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-4 shadow-2xs">
        <h2 className="text-sm font-bold text-[#111111]">Pricing, Weight Rate &amp; Checkout Rules</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-zinc-600 mb-1">Base Rate (₹ / gram)</label>
            <input
              type="number"
              min={1}
              max={200}
              step="0.5"
              value={form.pricePerGramInr}
              onChange={(e) =>
                setForm({ ...form, pricePerGramInr: Number(e.target.value) || 5 })
              }
              className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] font-bold"
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-600 mb-1">
              Free Shipping Above (₹) <span className="font-normal text-zinc-400">(0 = always charge)</span>
            </label>
            <input
              type="number"
              min={0}
              value={form.freeShippingThresholdInr}
              onChange={(e) =>
                setForm({
                  ...form,
                  freeShippingThresholdInr: Number.parseInt(e.target.value, 10) || 0,
                })
              }
              className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8]"
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-600 mb-1">Standard Delivery Fee (₹)</label>
            <input
              type="number"
              min={0}
              value={form.standardDeliveryFeeInr}
              onChange={(e) =>
                setForm({
                  ...form,
                  standardDeliveryFeeInr: Number.parseInt(e.target.value, 10) || 0,
                })
              }
              className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8]"
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-600 mb-1">Custom STL Base Fee (₹)</label>
            <input
              type="number"
              min={0}
              value={form.customQuoteBaseInr}
              onChange={(e) =>
                setForm({
                  ...form,
                  customQuoteBaseInr: Number.parseInt(e.target.value, 10) || 0,
                })
              }
              className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8]"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1 text-xs font-semibold text-zinc-800">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.upiEnabled}
              onChange={(e) => setForm({ ...form, upiEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#111111]"
            />
            UPI Payments Enabled
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.cardEnabled}
              onChange={(e) => setForm({ ...form, cardEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#111111]"
            />
            Card / NetBanking Enabled
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.codEnabled}
              onChange={(e) => setForm({ ...form, codEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#111111]"
            />
            Cash on Delivery (COD) Enabled
          </label>
        </div>
      </div>

      {/* Sync & Notifications + Environment Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-4 shadow-2xs">
          <h2 className="text-sm font-bold text-[#111111]">Catalog Sync &amp; Ops Alerts</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-zinc-600 mb-1">Order Alert Email</label>
              <input
                type="email"
                required
                value={form.orderAlertEmail}
                onChange={(e) => setForm({ ...form, orderAlertEmail: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8]"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-600 mb-1">
                Default Sync Batch Size
              </label>
              <input
                type="number"
                min={4}
                max={2000}
                value={form.defaultSyncLimit}
                onChange={(e) =>
                  setForm({
                    ...form,
                    defaultSyncLimit: Math.min(2000, Math.max(4, Number.parseInt(e.target.value, 10) || 2000)),
                  })
                }
                className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8]"
              />
            </div>
          </div>
          <div className="flex flex-col gap-2.5 text-xs font-semibold text-zinc-800">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.makerworldOnlyMode}
                onChange={(e) => setForm({ ...form, makerworldOnlyMode: e.target.checked })}
                className="w-4 h-4 accent-[#111111]"
              />
              MakerWorld-Only Store Catalog Mode
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoSyncEnabled}
                onChange={(e) => setForm({ ...form, autoSyncEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#111111]"
              />
              Allow Automatic Background Catalog Sync
            </label>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#111111] flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-[#9E7722]" />
              Payment &amp; Notification Gateways
            </h2>
            <button
              type="button"
              disabled={testingAlert}
              onClick={async () => {
                setTestingAlert(true);
                try {
                  const res = await adminService.sendTestNotification();
                  const active = Object.entries(res.channels)
                    .filter(([, enabled]) => enabled)
                    .map(([name]) => name);
                  onToast({
                    title: 'Test notification dispatched',
                    description:
                      active.length > 0
                        ? `Sent via In-App + ${active.join(', ')}.`
                        : 'Sent via In-App alerts (add VAPID/Resend/SMS keys for external push).',
                    variant: 'gold',
                  });
                } catch (err) {
                  onToast({
                    title: 'Test notification failed',
                    description: err instanceof Error ? err.message : 'Try again',
                    variant: 'error',
                  });
                } finally {
                  setTestingAlert(false);
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-[#FAF6EB] border border-[#DFC067] text-[11px] font-bold text-[#8E6919] hover:bg-[#FAF0D0] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Bell className="w-3 h-3" />
              {testingAlert ? 'Sending...' : 'Test Alerts'}
            </button>
          </div>
          {integrations && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#EFECE4] flex items-center justify-between">
                <span className="text-zinc-700 font-medium">Razorpay Gateway</span>
                <span
                  className={`inline-flex items-center gap-1 font-bold uppercase ${
                    integrations.razorpayConfigured ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {integrations.razorpayConfigured && <CheckCircle2 className="w-3 h-3" />}
                  {integrations.razorpayConfigured ? integrations.razorpayMode ?? 'Active' : 'Sandbox'}
                </span>
              </div>
              {[
                ['Web Push VAPID', integrations.webPushConfigured],
                ['Email (Resend)', Boolean(integrations.emailConfigured)],
                ['Admin Webhook', Boolean(integrations.adminWebhookConfigured)],
                ['FetchLayer MakerWorld', integrations.fetchlayerConfigured],
                ['Sketchfab Token', integrations.sketchfabConfigured],
                ['Thingiverse Token', integrations.thingiverseConfigured],
                ['Admin JWT RBAC', integrations.requireAdminAuth],
              ].map(([label, ok]) => (
                <div
                  key={String(label)}
                  className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#EFECE4] flex items-center justify-between"
                >
                  <span className="text-zinc-700 font-medium">{label}</span>
                  <span
                    className={`inline-flex items-center gap-1 font-bold ${
                      ok ? 'text-emerald-700' : 'text-zinc-500'
                    }`}
                  >
                    {ok && <CheckCircle2 className="w-3 h-3" />}
                    {ok ? 'Active' : 'Off'}
                  </span>
                </div>
              ))}
              <div className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#EFECE4] flex items-center justify-between">
                <span className="text-zinc-700 font-medium">SMS Gateway</span>
                <span className="font-bold text-[#111111] uppercase">
                  {integrations.smsProvider}
                  {integrations.smsConfigured ? ' ✓' : ''}
                </span>
              </div>
            </div>
          )}
          <p className="text-[11px] text-zinc-500">
            Razorpay Webhook URL:{' '}
            <code className="bg-[#FAF9F6] px-1.5 py-0.5 rounded border border-[#EFECE4]">
              /api/v1/payments/razorpay/webhook
            </code>
          </p>
          <p className="text-[11px] text-zinc-400">
            Last updated: {new Date(form.updatedAt).toLocaleString('en-IN')}
          </p>
        </div>
      </div>
    </form>
  );
};
