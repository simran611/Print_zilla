import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';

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
      'Print Zilla was founded to bring gallery-grade 3D-printed design objects out of hobby workshops and into modern homes, workspaces, and gift collections.',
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
  const info = TOPICS[topic] ?? TOPICS.about;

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
