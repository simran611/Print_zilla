import React from 'react';
import { Mail, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../common/BrandLogo';

const InstagramIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="2" y="2" width="20" height="20" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
  </svg>
);

const FacebookIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

const YoutubeIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 12a29 29 0 0 0 .46 5.58 2.78 2.78 0 0 0 1.94 2C5.12 20 12 20 12 20s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2A29 29 0 0 0 23 12a29 29 0 0 0-.46-5.58z" />
    <polygon points="9.75 15.02 15.5 12 9.75 8.98 9.75 15.02" fill="currentColor" stroke="none" />
  </svg>
);

export const Footer: React.FC = () => {
  return (
    <footer className="bg-[#FAF9F6] border-t border-[#E6E2D8] mt-16 pb-20 md:pb-0">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-8 lg:gap-10">
          {/* Brand Summary */}
          <div className="lg:col-span-2 space-y-4">
            <BrandLogo size="md" />
            <p className="text-sm text-zinc-600 leading-relaxed max-w-sm">
              India&apos;s premier marketplace for precision 3D-printed luxury decor, collector
              figurines, illuminated portraits, and bespoke on-demand manufacturing.
            </p>
            <div className="space-y-2 text-xs text-zinc-600">
              <a
                href="mailto:printora.lim@gmail.com"
                className="flex items-center gap-2 hover:text-[#111111] transition"
              >
                <Mail className="w-4 h-4 text-[#9E7722]" />
                printora.lim@gmail.com
              </a>
              <a
                href="tel:+912248901122"
                className="flex items-center gap-2 hover:text-[#111111] transition"
              >
                <Phone className="w-4 h-4 text-[#9E7722]" />
                +91 22 4890 1122 (Mon–Sat, 10 AM – 7 PM)
              </a>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              {[
                {
                  icon: InstagramIcon,
                  label: 'Instagram',
                  href: 'https://www.instagram.com/printora__lim?bqrl=cnM1NGh3ZjM2enMx',
                  external: true,
                },
                { icon: FacebookIcon, label: 'Facebook', href: '#facebook', external: false },
                { icon: YoutubeIcon, label: 'YouTube', href: '#youtube', external: false },
              ].map(({ icon: Icon, label, href, external }) => (
                <a
                  key={label}
                  href={href}
                  target={external ? '_blank' : undefined}
                  rel={external ? 'noopener noreferrer' : undefined}
                  onClick={external ? undefined : (e) => e.preventDefault()}
                  aria-label={label}
                  className="w-9 h-9 rounded-full bg-white border border-[#E6E2D8] flex items-center justify-center text-[#111111] hover:border-[#C69A3B] hover:text-[#9E7722] transition"
                >
                  <Icon className="w-4 h-4" />
                </a>
              ))}
            </div>
          </div>

          {/* Shop Column */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#111111] mb-4">
              Shop
            </h4>
            <ul className="space-y-2.5 text-sm text-zinc-600">
              <li>
                <Link to="/shop" className="hover:text-[#111111] transition">
                  All Products
                </Link>
              </li>
              <li>
                <Link to="/custom-printing" className="hover:text-[#111111] transition">
                  Customized Printing
                </Link>
              </li>
              <li>
                <Link to="/wishlist" className="hover:text-[#111111] transition">
                  Wishlist
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-[#111111] transition">
                  My Account
                </Link>
              </li>
            </ul>
          </div>

          {/* Categories Column */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#111111] mb-4">
              Categories
            </h4>
            <ul className="space-y-2.5 text-sm text-zinc-600">
              <li>
                <Link to="/shop?category=figurines" className="hover:text-[#111111] transition">
                  Figurines
                </Link>
              </li>
              <li>
                <Link
                  to="/shop?category=lamps-lighting"
                  className="hover:text-[#111111] transition"
                >
                  Lamps
                </Link>
              </li>
              <li>
                <Link to="/shop?category=home-decor" className="hover:text-[#111111] transition">
                  Home Decor
                </Link>
              </li>
              <li>
                <Link to="/shop?category=keychains" className="hover:text-[#111111] transition">
                  Keychains
                </Link>
              </li>
              <li>
                <Link
                  to="/shop?category=personalized-gifts"
                  className="hover:text-[#111111] transition"
                >
                  Personalized
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Service Column */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#111111] mb-4">
              Customer Service
            </h4>
            <ul className="space-y-2.5 text-sm text-zinc-600">
              <li>
                <Link to="/info/contact" className="hover:text-[#111111] transition">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link to="/info/shipping" className="hover:text-[#111111] transition">
                  Shipping
                </Link>
              </li>
              <li>
                <Link to="/info/returns" className="hover:text-[#111111] transition">
                  Returns
                </Link>
              </li>
              <li>
                <Link to="/info/faqs" className="hover:text-[#111111] transition">
                  FAQs
                </Link>
              </li>
              <li>
                <Link to="/track-order" className="hover:text-[#111111] transition">
                  Track Order
                </Link>
              </li>
            </ul>
          </div>

          {/* About Printora Column */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#111111] mb-4">
              About Printora
            </h4>
            <ul className="space-y-2.5 text-sm text-zinc-600">
              <li>
                <Link to="/info/about" className="hover:text-[#111111] transition">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/info/story" className="hover:text-[#111111] transition">
                  Our Story
                </Link>
              </li>
              <li>
                <Link to="/custom-printing" className="hover:text-[#111111] transition">
                  Custom Printing
                </Link>
              </li>
              <li>
                <Link to="/manage" className="hover:text-[#111111] transition">
                  Manage Catalog
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="mt-10 pt-6 border-t border-[#E6E2D8] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <p>© 2026 Printora. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <span>Precision Additive Manufacturing</span>
            <span className="w-1 h-1 rounded-full bg-[#C69A3B]" />
            <span>100% Secure Checkout Preview</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
