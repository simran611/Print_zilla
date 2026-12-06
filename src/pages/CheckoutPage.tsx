import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CreditCard,
  Landmark,
  MapPin,
  Plus,
  ShoppingBag,
  Smartphone,
  Truck,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PriceSummaryCard } from '../components/cart/PriceSummaryCard';
import { EmptyState } from '../components/common/EmptyState';
import { useStore } from '../context/StoreContext';
import type { Address, PaymentMethodType } from '../types';
import { formatINR } from '../utils/format';

export const CheckoutPage: React.FC = () => {
  const {
    cart,
    cartSummary,
    addresses,
    addAddress,
    placeOrder,
    pushToast,
    isAuthenticated,
    openAuthModal,
  } = useStore();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? ''
  );
  const [showNewAddressForm, setShowNewAddressForm] = useState(addresses.length === 0);
  const [newAddress, setNewAddress] = useState<Omit<Address, 'id'>>({
    fullName: '',
    phone: '',
    street: '',
    city: '',
    state: '',
    pinCode: '',
    label: 'Home',
    isDefault: true,
  });

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('UPI');
  const [upiId, setUpiId] = useState('aarav.mehta@okaxis');

  if (!isAuthenticated) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <EmptyState
          icon={<ShoppingBag className="w-6 h-6" />}
          title="Sign in to complete checkout"
          description="Log in with your phone OTP or password to confirm your delivery address and place your order."
          actionLabel="SIGN IN TO CHECKOUT"
          onAction={() => openAuthModal('Please log in to complete your order.')}
        />
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <EmptyState
          icon={<ShoppingBag className="w-6 h-6" />}
          title="Your checkout bag is empty"
          description="Add a 3D printed creation to your cart before proceeding to checkout."
          actionLabel="SHOP NOW"
          actionTo="/shop"
        />
      </div>
    );
  }

  const activeAddress =
    addresses.find((a) => a.id === selectedAddressId) ?? addresses[0];

  const handleSaveNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !newAddress.fullName.trim() ||
      !newAddress.phone.trim() ||
      !newAddress.street.trim() ||
      !newAddress.city.trim() ||
      !newAddress.state.trim() ||
      !newAddress.pinCode.trim()
    ) {
      pushToast({ title: 'Please fill all required address fields', variant: 'error' });
      return;
    }
    try {
      const created = await addAddress(newAddress);
      setSelectedAddressId(created.id);
      setShowNewAddressForm(false);
      setStep(2);
    } catch (err) {
      pushToast({
        title: 'Could not save address',
        description: err instanceof Error ? err.message : 'Please try again',
        variant: 'error',
      });
    }
  };

  const handlePlaceOrder = async () => {
    if (!activeAddress) {
      setStep(1);
      return;
    }
    try {
      const order = await placeOrder({
        address: activeAddress,
        paymentMethod,
      });
      navigate('/order-success', { state: { order } });
    } catch (err) {
      pushToast({
        title: 'Order could not be placed',
        description: err instanceof Error ? err.message : 'Please try again',
        variant: 'error',
      });
    }
  };

  const steps = [
    { num: 1 as const, label: 'Delivery Address' },
    { num: 2 as const, label: 'Order Summary' },
    { num: 3 as const, label: 'Payment' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Multi-step Indicator */}
      <div className="bg-[#FAF9F6] border border-[#E6E2D8] rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#111111]">
            Secure Checkout
          </h1>
          <div className="flex items-center gap-2 sm:gap-4">
            {steps.map((s, idx) => {
              const completed = step > s.num;
              const current = step === s.num;
              return (
                <React.Fragment key={s.num}>
                  <button
                    type="button"
                    onClick={() => s.num < step && setStep(s.num)}
                    className={`flex items-center gap-2 text-xs sm:text-sm font-bold cursor-pointer ${
                      current
                        ? 'text-[#111111]'
                        : completed
                        ? 'text-[#9E7722]'
                        : 'text-zinc-400'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full text-xs flex items-center justify-center ${
                        completed
                          ? 'gold-metallic-bg text-[#111111]'
                          : current
                          ? 'bg-[#111111] text-[#EAD28B]'
                          : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {completed ? <Check className="w-3.5 h-3.5" /> : s.num}
                    </span>
                    <span className="hidden sm:inline">{s.label}</span>
                  </button>
                  {idx < steps.length - 1 && (
                    <span className="w-6 sm:w-10 h-[1px] bg-[#E6E2D8]" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-6">
          {/* STEP 1: DELIVERY ADDRESS */}
          {step === 1 && (
            <div className="bg-white border border-[#E6E2D8] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#111111] flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-[#9E7722]" />
                  1. Delivery Address
                </h2>
                {!showNewAddressForm && (
                  <button
                    type="button"
                    onClick={() => setShowNewAddressForm(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9E7722] hover:underline cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add New Address
                  </button>
                )}
              </div>

              {!showNewAddressForm && addresses.length > 0 ? (
                <div className="space-y-3">
                  {addresses.map((addr) => {
                    const active = selectedAddressId === addr.id;
                    return (
                      <label
                        key={addr.id}
                        className={`block p-4 rounded-xl border cursor-pointer transition ${
                          active
                            ? 'border-[#C69A3B] bg-[#FAF3DE]/35 ring-1 ring-[#C69A3B]'
                            : 'border-[#E6E2D8] hover:border-zinc-400'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="delivery-address"
                            checked={active}
                            onChange={() => setSelectedAddressId(addr.id)}
                            className="mt-1 accent-[#C69A3B]"
                          />
                          <div className="text-sm space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[#111111]">{addr.fullName}</span>
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#111111] text-[#EAD28B]">
                                {addr.label}
                              </span>
                            </div>
                            <p className="text-zinc-600 text-xs sm:text-sm">
                              {addr.street}, {addr.city}, {addr.state} – {addr.pinCode}
                            </p>
                            <p className="text-xs text-zinc-500">Phone: {addr.phone}</p>
                          </div>
                        </div>
                      </label>
                    );
                  })}

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="h-11 px-7 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide cursor-pointer"
                    >
                      DELIVER HERE &amp; CONTINUE
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSaveNewAddress} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-zinc-600 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={newAddress.fullName}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, fullName: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-600 mb-1">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={newAddress.phone}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, phone: e.target.value })
                      }
                      placeholder="+91 98XXXXXXXX"
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-zinc-600 mb-1">
                      Street Address / Flat / Building *
                    </label>
                    <input
                      type="text"
                      required
                      value={newAddress.street}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, street: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-600 mb-1">
                      City *
                    </label>
                    <input
                      type="text"
                      required
                      value={newAddress.city}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, city: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-600 mb-1">
                      State *
                    </label>
                    <input
                      type="text"
                      required
                      value={newAddress.state}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, state: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-600 mb-1">
                      PIN Code *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={newAddress.pinCode}
                      onChange={(e) =>
                        setNewAddress({ ...newAddress, pinCode: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center gap-3 pt-2">
                    <button
                      type="submit"
                      className="h-11 px-6 rounded-xl gold-shimmer-btn font-extrabold text-sm cursor-pointer"
                    >
                      Save &amp; Continue
                    </button>
                    {addresses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowNewAddressForm(false)}
                        className="h-11 px-4 rounded-xl border border-[#E6E2D8] text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          )}

          {/* STEP 2: ORDER SUMMARY */}
          {step === 2 && (
            <div className="bg-white border border-[#E6E2D8] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#111111]">2. Order Summary</h2>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs font-bold text-[#9E7722] inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Change Address
                </button>
              </div>

              {activeAddress && (
                <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8] text-xs text-zinc-700">
                  <span className="font-bold text-[#111111]">Delivering to:</span>{' '}
                  {activeAddress.fullName} — {activeAddress.street}, {activeAddress.city},{' '}
                  {activeAddress.state} ({activeAddress.pinCode})
                </div>
              )}

              <div className="divide-y divide-zinc-100">
                {cart.map((item) => (
                  <div key={item.id} className="py-3.5 flex items-center gap-4">
                    <img
                      src={item.product.images[0]}
                      alt={item.product.name}
                      className="w-16 h-16 rounded-lg object-cover bg-[#FAF9F6] border border-zinc-100 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-[#111111] truncate">
                        {item.product.name}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {item.selectedSize} • {item.selectedColor} • Qty: {item.quantity}
                      </p>
                    </div>
                    <p className="text-sm font-extrabold text-[#111111] shrink-0">
                      {formatINR(item.product.price * item.quantity)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="h-11 px-7 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide cursor-pointer"
                >
                  CONTINUE TO PAYMENT
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: PAYMENT (MOCK UI) */}
          {step === 3 && (
            <div className="bg-white border border-[#E6E2D8] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#111111]">
                  3. Payment Method (Demo Preview)
                </h2>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-xs font-bold text-[#9E7722] inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
              </div>

              <div className="space-y-3">
                {[
                  {
                    id: 'UPI' as PaymentMethodType,
                    title: 'UPI (GPay, PhonePe, Paytm)',
                    desc: 'Instant verification via UPI ID',
                    icon: Smartphone,
                  },
                  {
                    id: 'CARD' as PaymentMethodType,
                    title: 'Credit / Debit Card',
                    desc: 'Visa, Mastercard, RuPay, Amex',
                    icon: CreditCard,
                  },
                  {
                    id: 'COD' as PaymentMethodType,
                    title: 'Cash on Delivery (COD)',
                    desc: 'Pay via cash or UPI QR at your doorstep',
                    icon: Truck,
                  },
                  {
                    id: 'NETBANKING' as PaymentMethodType,
                    title: 'Net Banking & Wallets',
                    desc: 'HDFC, ICICI, SBI, Axis & major wallets',
                    icon: Landmark,
                  },
                ].map(({ id, title, desc, icon: Icon }) => {
                  const active = paymentMethod === id;
                  return (
                    <div
                      key={id}
                      onClick={() => setPaymentMethod(id)}
                      className={`p-4 rounded-xl border cursor-pointer transition ${
                        active
                          ? 'border-[#C69A3B] bg-[#FAF3DE]/35 ring-1 ring-[#C69A3B]'
                          : 'border-[#E6E2D8] hover:border-zinc-400'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="payment-method"
                          checked={active}
                          onChange={() => setPaymentMethod(id)}
                          className="accent-[#C69A3B]"
                        />
                        <Icon className="w-5 h-5 text-[#9E7722]" />
                        <div>
                          <p className="text-sm font-bold text-[#111111]">{title}</p>
                          <p className="text-xs text-zinc-500">{desc}</p>
                        </div>
                      </div>

                      {active && id === 'UPI' && (
                        <div className="mt-3 pl-7">
                          <input
                            type="text"
                            value={upiId}
                            onChange={(e) => setUpiId(e.target.value)}
                            placeholder="yourname@okaxis"
                            className="w-full sm:w-72 h-9 px-3 rounded-lg bg-white border border-[#E6E2D8] text-xs font-medium"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handlePlaceOrder}
                className="w-full sm:w-auto h-12 px-9 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide cursor-pointer"
              >
                PLACE ORDER • {formatINR(cartSummary.grandTotal)}
              </button>
            </div>
          )}
        </div>

        {/* Right Column Summary */}
        <div className="lg:col-span-4">
          <PriceSummaryCard summary={cartSummary} hideCta />
        </div>
      </div>
    </div>
  );
};
