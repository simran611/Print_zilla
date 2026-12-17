import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiGet, apiPost } from '../../services/apiClient';

interface SupportChatMessage {
  id: string;
  senderType: 'CUSTOMER' | 'ADMIN' | 'SYSTEM';
  senderName: string;
  body: string;
  createdAt: string;
}

interface SupportChatThread {
  id: string;
  subject: string;
  status: string;
  lastMessageAt: string;
  messages: SupportChatMessage[];
}

export const SupportChatWidget: React.FC = () => {
  const { user, isAuthenticated, pushToast } = useStore();
  const [open, setOpen] = useState(false);
  const [threads, setThreads] = useState<SupportChatThread[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('Custom Print & Order Help');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isAuthenticated && user.name && !name) {
      setName(user.name);
    }
    if (isAuthenticated && user.phone && !phone) {
      setPhone(user.phone);
    }
  }, [isAuthenticated, user.name, user.phone, name, phone]);

  const loadThreads = useCallback(async () => {
    try {
      const data = await apiGet<{ items: SupportChatThread[] }>('/api/v1/support/chats');
      setThreads(data.items);
      if (!activeId && data.items.length > 0) {
        setActiveId(data.items[0].id);
      }
    } catch {
      // silent fallback
    }
  }, [activeId]);

  useEffect(() => {
    if (!open) return;
    void loadThreads();

    const pollIfVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void loadThreads();
    };

    const interval = window.setInterval(pollIfVisible, 3000);
    document.addEventListener('visibilitychange', pollIfVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', pollIfVisible);
    };
  }, [open, loadThreads]);

  const activeThread = threads.find((t) => t.id === activeId) ?? threads[0] ?? null;

  useEffect(() => {
    if (open && activeThread?.messages.length) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [open, activeThread?.messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    try {
      if (activeThread) {
        await apiPost(`/api/v1/support/chats/${encodeURIComponent(activeThread.id)}/messages`, {
          customerName: name.trim() || 'Store Visitor',
          body: message.trim(),
        });
      } else {
        const res = await apiPost<{ thread: SupportChatThread }>('/api/v1/support/chats', {
          customerName: name.trim() || 'Store Visitor',
          customerPhone: phone.trim() || undefined,
          subject: subject.trim() || 'Print Concierge Inquiry',
          message: message.trim(),
        });
        setActiveId(res.thread.id);
      }
      setMessage('');
      await loadThreads();
    } catch (err) {
      pushToast({
        title: 'Unable to send message',
        description: err instanceof Error ? err.message : 'Please try again',
        variant: 'error',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-20 md:bottom-5 right-4 sm:right-6 z-40">
      {open ? (
        <div className="w-[330px] sm:w-[360px] bg-white rounded-2xl border border-[#E6E2D8] shadow-2xl overflow-hidden flex flex-col">
          <div className="bg-[#111111] text-white px-4 py-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-extrabold tracking-wide text-[#EAD28B] flex items-center gap-2">
                PRINT ZILLA CONCIERGE
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[9px] font-bold text-emerald-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live
                </span>
              </p>
              <p className="text-[11px] text-zinc-400">
                Custom STL help, weight pricing &amp; order support
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="p-1 rounded-lg hover:bg-zinc-800 text-zinc-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3.5 max-h-64 overflow-y-auto space-y-2.5 bg-[#FAF9F6]">
            {!activeThread ? (
              <p className="text-xs text-zinc-600 leading-relaxed">
                Ask our 3D printing studio about filament weights, custom scaling, bulk gifting, or order tracking.
              </p>
            ) : (
              activeThread.messages.map((m) => {
                const isCustomer = m.senderType === 'CUSTOMER';
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isCustomer ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-xl px-3 py-2 text-xs ${
                        isCustomer
                          ? 'bg-[#111111] text-white'
                          : 'bg-white border border-[#E6E2D8] text-zinc-800'
                      }`}
                    >
                      <p className="text-[10px] opacity-70 font-semibold mb-0.5">
                        {m.senderName}
                      </p>
                      <p className="whitespace-pre-wrap">{m.body}</p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSubmit} className="p-3 border-t border-[#E6E2D8] space-y-2 bg-white">
            {!activeThread && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  required
                  className="h-8 px-2.5 rounded-lg border border-zinc-200 text-xs"
                />
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="h-8 px-2.5 rounded-lg border border-zinc-200 text-xs"
                />
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Topic"
                  className="col-span-2 h-8 px-2.5 rounded-lg border border-zinc-200 text-xs"
                />
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 h-9 px-3 rounded-lg border border-zinc-200 text-xs focus:outline-none focus:border-[#C69A3B]"
              />
              <button
                type="submit"
                disabled={sending || !message.trim()}
                className="h-9 px-3 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-11 px-4 rounded-full bg-[#111111] text-[#EAD28B] border border-[#C69A3B]/50 shadow-lg hover:bg-zinc-900 inline-flex items-center gap-2 text-xs font-extrabold cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span className="hidden sm:inline">Studio Chat</span>
        </button>
      )}
    </div>
  );
};
