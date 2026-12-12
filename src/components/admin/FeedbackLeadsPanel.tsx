import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Inbox, MessageSquareQuote, Plus, RefreshCw, Star, Trash2 } from 'lucide-react';
import {
  adminService,
  type AdminFeedbackLeadsResponse,
  type AdminLeadItem,
} from '../../services/adminService';

interface Props {
  onToast: (t: { title: string; description?: string; variant?: 'default' | 'gold' | 'error' }) => void;
}

export const FeedbackLeadsPanel: React.FC<Props> = ({ onToast }) => {
  const [data, setData] = useState<AdminFeedbackLeadsResponse | null>(null);
  const [subTab, setSubTab] = useState<'leads' | 'reviews'>('leads');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const [showAdd, setShowAdd] = useState(false);
  const [leadType, setLeadType] = useState<'LEAD' | 'FEEDBACK' | 'BULK_INQUIRY' | 'SUPPORT'>('LEAD');
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadSubject, setLeadSubject] = useState('');
  const [leadMessage, setLeadMessage] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.getFeedbackAndLeads();
      setData(res);
      setNoteDrafts(
        Object.fromEntries(res.leads.map((l) => [l.id, l.adminNotes ?? '']))
      );
    } catch (err) {
      onToast({
        title: 'Unable to load feedback & leads',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredLeads = useMemo(() => {
    const items = data?.leads ?? [];
    if (statusFilter === 'ALL') return items;
    return items.filter((l) => l.status === statusFilter);
  }, [data?.leads, statusFilter]);

  const handleAddLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('add-lead');
    try {
      await adminService.createLead({
        type: leadType,
        name: leadName.trim(),
        phone: leadPhone.trim() || undefined,
        email: leadEmail.trim() || undefined,
        subject: leadSubject.trim(),
        message: leadMessage.trim(),
      });
      setLeadName('');
      setLeadPhone('');
      setLeadEmail('');
      setLeadSubject('');
      setLeadMessage('');
      setShowAdd(false);
      await loadData();
      onToast({ title: 'Lead / feedback saved', variant: 'gold' });
    } catch (err) {
      onToast({
        title: 'Could not create lead',
        description: err instanceof Error ? err.message : 'Check fields',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateLead = async (
    lead: AdminLeadItem,
    patch: { status?: AdminLeadItem['status']; adminNotes?: string }
  ) => {
    setBusyKey(`lead-${lead.id}`);
    try {
      await adminService.updateLead(lead.id, patch);
      await loadData();
      onToast({ title: 'Lead updated', variant: 'gold' });
    } catch (err) {
      onToast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteLead = async (id: string) => {
    setBusyKey(`del-lead-${id}`);
    try {
      await adminService.deleteLead(id);
      await loadData();
      onToast({ title: 'Entry removed' });
    } catch (err) {
      onToast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteReview = async (productId: string, reviewId: string) => {
    setBusyKey(`del-rev-${reviewId}`);
    try {
      await adminService.deleteProductReview(productId, reviewId);
      await loadData();
      onToast({ title: 'Customer review removed' });
    } catch (err) {
      onToast({
        title: 'Could not remove review',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#111111] flex items-center gap-2">
            <Inbox className="w-5 h-5 text-[#9E7722]" />
            Feedback &amp; Customer Leads
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Capture bulk printing inquiries, customer concierge leads, and moderate verified product feedback.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAdd((prev) => !prev)}
            className="px-3.5 h-9 rounded-lg gold-shimmer-btn text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Manual Lead
          </button>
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

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-white rounded-xl border border-[#E6E2D8] p-4">
        <div>
          <p className="text-[11px] text-zinc-500">Total Leads</p>
          <p className="text-lg font-extrabold text-[#111111]">{data?.stats.totalLeads ?? 0}</p>
        </div>
        <div>
          <p className="text-[11px] text-zinc-500">New Unanswered</p>
          <p className="text-lg font-extrabold text-amber-700">{data?.stats.newLeads ?? 0}</p>
        </div>
        <div>
          <p className="text-[11px] text-zinc-500">Bulk Inquiries</p>
          <p className="text-lg font-extrabold text-[#111111]">{data?.stats.bulkInquiries ?? 0}</p>
        </div>
        <div>
          <p className="text-[11px] text-zinc-500">Store Reviews</p>
          <p className="text-lg font-extrabold text-[#111111]">{data?.stats.totalReviews ?? 0}</p>
        </div>
        <div>
          <p className="text-[11px] text-zinc-500">Avg Store Rating</p>
          <p className="text-lg font-extrabold text-emerald-700 inline-flex items-center gap-1">
            {(data?.stats.averageRating ?? 0).toFixed(1)}
            <Star className="w-4 h-4 fill-[#C69A3B] text-[#C69A3B]" />
          </p>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAddLead}
          className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs"
        >
          <h2 className="text-sm font-bold text-[#111111]">Record New Phone / WhatsApp / Email Lead</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={leadType}
              onChange={(e) => setLeadType(e.target.value as typeof leadType)}
              className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs font-semibold"
            >
              <option value="LEAD">Sales Lead</option>
              <option value="BULK_INQUIRY">Bulk / Corporate Order</option>
              <option value="FEEDBACK">Customer Feedback</option>
              <option value="SUPPORT">Support Callback</option>
            </select>
            <input
              type="text"
              required
              value={leadName}
              onChange={(e) => setLeadName(e.target.value)}
              placeholder="Contact Name"
              className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
            />
            <input
              type="text"
              value={leadPhone}
              onChange={(e) => setLeadPhone(e.target.value)}
              placeholder="Phone (+91...)"
              className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
            />
            <input
              type="email"
              value={leadEmail}
              onChange={(e) => setLeadEmail(e.target.value)}
              placeholder="Email (optional)"
              className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
            />
          </div>
          <input
            type="text"
            required
            value={leadSubject}
            onChange={(e) => setLeadSubject(e.target.value)}
            placeholder="Subject (e.g. 50 customized company trophy prints)"
            className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
          />
          <div className="flex gap-2">
            <input
              type="text"
              required
              value={leadMessage}
              onChange={(e) => setLeadMessage(e.target.value)}
              placeholder="Requirement details & target timeline..."
              className="flex-1 h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
            />
            <button
              type="submit"
              disabled={busyKey === 'add-lead'}
              className="px-4 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold cursor-pointer"
            >
              Save Lead
            </button>
          </div>
        </form>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-white border border-[#E6E2D8] p-1">
          <button
            type="button"
            onClick={() => setSubTab('leads')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              subTab === 'leads' ? 'bg-[#111111] text-[#EAD28B]' : 'text-zinc-600'
            }`}
          >
            Leads &amp; Inquiries ({data?.leads.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('reviews')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'reviews' ? 'bg-[#111111] text-[#EAD28B]' : 'text-zinc-600'
            }`}
          >
            <MessageSquareQuote className="w-3.5 h-3.5" />
            Product Feedback &amp; Reviews ({data?.reviews.length ?? 0})
          </button>
        </div>

        {subTab === 'leads' && (
          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'NEW', 'CONTACTED', 'QUALIFIED', 'RESOLVED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#111111] text-[#EAD28B] border-zinc-900'
                    : 'bg-white text-zinc-600 border-[#E6E2D8]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}
      </div>

      {subTab === 'leads' ? (
        <div className="space-y-3">
          {filteredLeads.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-10 text-center text-xs text-zinc-500">
              No leads or feedback submissions match this filter. Submissions from Contact Us appear here automatically.
            </div>
          ) : (
            filteredLeads.map((lead) => (
              <div
                key={lead.id}
                className="bg-white rounded-xl border border-[#E6E2D8] p-4 space-y-3 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 text-zinc-700">
                        {lead.type.replace(/_/g, ' ')}
                      </span>
                      <h3 className="text-sm font-extrabold text-[#111111]">{lead.subject}</h3>
                      {lead.rating && (
                        <span className="text-xs font-bold text-[#9E7722] inline-flex items-center gap-0.5">
                          {lead.rating}★
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-600 mt-1">
                      <strong className="text-[#111111]">{lead.name}</strong>
                      {lead.companyOrCity ? ` (${lead.companyOrCity})` : ''} •{' '}
                      {lead.phone ?? 'No phone'} • {lead.email ?? 'No email'} •{' '}
                      {new Date(lead.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={lead.status}
                      disabled={busyKey === `lead-${lead.id}`}
                      onChange={(e) =>
                        void handleUpdateLead(lead, {
                          status: e.target.value as AdminLeadItem['status'],
                        })
                      }
                      className="h-8 px-2.5 rounded-lg border border-[#E6E2D8] text-xs font-bold bg-white"
                    >
                      <option value="NEW">NEW</option>
                      <option value="CONTACTED">CONTACTED</option>
                      <option value="QUALIFIED">QUALIFIED</option>
                      <option value="RESOLVED">RESOLVED</option>
                      <option value="ARCHIVED">ARCHIVED</option>
                    </select>
                    <button
                      type="button"
                      disabled={busyKey === `del-lead-${lead.id}`}
                      onClick={() => void handleDeleteLead(lead.id)}
                      className="p-2 rounded-lg border border-[#E6E2D8] text-zinc-500 hover:text-red-600 cursor-pointer"
                      title="Delete lead"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-zinc-700 bg-[#FAF9F6] border border-[#EFECE4] rounded-lg p-3 leading-relaxed">
                  {lead.message}
                </p>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={noteDrafts[lead.id] ?? ''}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [lead.id]: e.target.value }))
                    }
                    placeholder="Internal studio follow-up notes..."
                    className="flex-1 h-8 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                  />
                  <button
                    type="button"
                    disabled={busyKey === `lead-${lead.id}`}
                    onClick={() =>
                      void handleUpdateLead(lead, { adminNotes: noteDrafts[lead.id] ?? '' })
                    }
                    className="px-3 h-8 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold cursor-pointer"
                  >
                    Save Note
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#E6E2D8] divide-y divide-[#EFECE4] shadow-2xs">
          {(data?.reviews ?? []).length === 0 ? (
            <div className="p-10 text-center text-xs text-zinc-500">
              No customer product reviews submitted yet.
            </div>
          ) : (
            (data?.reviews ?? []).map((rev) => (
              <div key={rev.id} className="p-4 flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-[#111111]">
                      {rev.rating}★ — {rev.title}
                    </span>
                    <span className="text-[11px] font-semibold text-[#9E7722]">
                      {rev.productName}
                    </span>
                    {rev.verifiedPurchase && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Verified Buyer
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-700">{rev.comment}</p>
                  <p className="text-[11px] text-zinc-400">
                    By {rev.customerName} {rev.variantLabel ? `• ${rev.variantLabel}` : ''} •{' '}
                    {new Date(rev.createdAt).toLocaleString('en-IN')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyKey === `del-rev-${rev.id}`}
                  onClick={() => void handleDeleteReview(rev.productId, rev.id)}
                  className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100 shrink-0 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
