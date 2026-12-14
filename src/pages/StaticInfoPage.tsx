import React, { useState } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { apiPost } from '../services/apiClient';

const TOPICS: Record<string, { title: string; subtitle: string; body: string[] }> = {
  contact: {
    title: 'Contact Print Zilla Concierge',
    subtitle: 'Studio support for custom quotes, bulk corporate gifting, and order updates.',
    body: [
      'Email: concierge@printzilla.in (Average response under 3 business hours)',
      'Phone: +91 22 4890 1122 (Mon–Sat, 10:00 AM – 7:00 PM IST)',
      'Flagship Fabrication Studios: Bandra West, Mumbai & Indiranagar, Bengaluru.',
    ],
  },
  shipping: {
    title: 'Shipping & Packaging',
    subtitle: 'Insured pan-India express delivery engineered for delicate 3D prints.',
    body: [
      'Orders above ₹999 ship free across India via insured express air courier.',
      'Ready-to-ship collectibles dispatch within 24 hours; personalized lithophanes & custom orders dispatch in 2–3 business days.',
      'All sculptures ship in custom high-density foam cradles.',
    ],
  },
  returns: {
    title: 'Returns & Transit Protection',
    subtitle: 'Zero-hassle replacement if anything arrives imperfect.',
    body: [
      'Every shipment carries 100% transit breakage protection — share an unboxing photo within 48 hours for an immediate complimentary reprint.',
      'Standard catalog editions are eligible for 7-day easy returns in original packaging.',
    ],
  },
  faqs: {
    title: 'Frequently Asked Questions',
    subtitle: 'Everything you need to know about materials, durability, and custom prints.',
    body: [
      'What materials do you print with? We use plant-based PLA+, Silk Metallic PLA, Carrara Marble-infused PLA, Timber Wood-Fill, and 8K Tough Photopolymer Resin.',
      'Can I upload my own STL file? Yes — visit Customized Printing to upload .STL, .OBJ, .3MF, or .STEP files for an instant estimate.',
      'Are lithophane portraits safe for gifts? Yes, each includes a low-heat 5V USB-C LED diffuser.',
    ],
  },
  about: {
    title: 'About Print Zilla',
    subtitle: 'Where precision additive manufacturing meets curated luxury commerce.',
    body: [
      'Print Zilla was founded by the owner of Light In Motion, Abhay Kushwaha, to bring gallery-grade 3D-printed design objects out of hobby workshops and into modern homes, workspaces, and gift collections.',
      'Our fleet of calibrated 8K resin and multi-extruder architectural printers produces each piece to 50-micron tolerances.',
    ],
  },
  story: {
    title: 'Our Craft & Story',
    subtitle: 'Designed digitally, crafted layer by microscopic layer.',
    body: [
      'Every product in our catalog undergoes iterative structural validation, surface finishing, and a 6-point studio inspection before earning the Print Zilla seal.',
    ],
  },
};

export const StaticInfoPage: React.FC = () => {
  const { topic = 'about' } = useParams<{ topic: string }>();
  const { pushToast } = useStore();
  const info = TOPICS[topic] ?? TOPICS.about;

  const [leadType, setLeadType] = useState<'LEAD' | 'FEEDBACK' | 'BULK_INQUIRY' | 'SUPPORT'>('LEAD');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiPost('/api/v1/leads', {
        type: leadType,
        name: name.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        subject: subject.trim(),
        message: message.trim(),
        sourcePage: `/info/${topic}`,
      });
      setSubmitted(true);
      setName('');
      setPhone('');
      setEmail('');
      setSubject('');
      setMessage('');
      pushToast({
        title: 'Inquiry sent to Print Zilla Concierge',
        description: 'Our team will reach out shortly.',
        variant: 'gold',
      });
    } catch (err) {
      pushToast({
        title: 'Submission failed',
        description: err instanceof Error ? err.message : 'Please check your details and try again',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <div className="bg-[#FAF9F6] border border-[#E6E2D8] rounded-2xl p-6 sm:p-10 space-y-4">
        <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#9E7722]">
          Print Zilla Information
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111111]">{info.title}</h1>
        <p className="text-sm sm:text-base text-zinc-600">{info.subtitle}</p>
        <div className="pt-4 border-t border-[#E6E2D8] space-y-3 text-sm text-zinc-700 leading-relaxed">
          {info.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>

        {topic === 'contact' && (
          <form
            onSubmit={handleLeadSubmit}
            className="mt-6 bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3"
          >
            <h2 className="text-base font-extrabold text-[#111111]">
              Send Feedback, Callback Request, or Bulk Order Lead
            </h2>
            {submitted && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Thank you! Your message has been logged with our studio concierge team.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <select
                value={leadType}
                onChange={(e) => setLeadType(e.target.value as typeof leadType)}
                className="h-10 px-3 rounded-lg border border-zinc-200 font-semibold"
              >
                <option value="LEAD">General Inquiry / Callback</option>
                <option value="BULK_INQUIRY">Bulk / Corporate Gifting Quote</option>
                <option value="FEEDBACK">Store Feedback / Suggestion</option>
                <option value="SUPPORT">Order Support</option>
              </select>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your Full Name"
                className="h-10 px-3 rounded-lg border border-zinc-200"
              />
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone / WhatsApp (+91...)"
                className="h-10 px-3 rounded-lg border border-zinc-200"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (optional)"
                className="h-10 px-3 rounded-lg border border-zinc-200"
              />
            </div>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject (e.g. Custom batch pricing for 30 desk organizers)"
              className="w-full h-10 px-3 rounded-lg border border-zinc-200 text-xs"
            />
            <textarea
              required
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share quantity, dimensions, timeline, or feedback..."
              className="w-full p-3 rounded-lg border border-zinc-200 text-xs"
            />
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-xl bg-[#111111] text-[#EAD28B] text-xs font-extrabold hover:bg-zinc-900 cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Sending...' : 'Submit Inquiry'}
            </button>
          </form>
        )}

        <div className="pt-4">
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 h-11 px-6 rounded-xl gold-shimmer-btn text-xs font-extrabold tracking-wide"
          >
            EXPLORE COLLECTION
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
};
