import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Gift,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PriceSummaryCard } from '../components/cart/PriceSummaryCard';
import { EmptyState } from '../components/common/EmptyState';
import { useStore } from '../context/StoreContext';
import { trackStoreEvent } from '../services/analyticsTracker';
import { apiGet } from '../services/apiClient';
import type { Address, PaymentMethodType } from '../types';
import { formatINR } from '../utils/format';

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

const PAYMENT_LABELS: Record<PaymentMethodType, string> = {
  UPI: 'Razorpay Secure (UPI, Card, Wallets, NetBanking)',
  CARD: 'Razorpay Secure (UPI, Card, Wallets, NetBanking)',
  COD: 'Cash on Delivery (COD)',
  NETBANKING: 'Razorpay Secure (UPI, Card, Wallets, NetBanking)',
};

export const CheckoutPage: React.FC = () => {
  const {
    user,
    cart,
    cartSummary,
    addresses,
    addAddress,
    placeOrder,
    pushToast,
    isAuthenticated,
    openAuthModal,
    appliedCoupon,
    applyCouponCode,
    clearCouponCode,
  } = useStore();
  const navigate = useNavigate();

  const [step, setStep] = useState<2 | 3 | 4>(2);
  const activeStep: 1 | 2 | 3 | 4 = !isAuthenticated ? 1 : step;

  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    () => addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? ''
  );
  const [showNewAddressForm, setShowNewAddressForm] = useState(() => addresses.length === 0);

  const [fullName, setFullName] = useState(() => user.name || '');
  const [phone, setPhone] = useState(() => user.phone || '');
  const [pinCode, setPinCode] = useState('');
  const [flatHouse, setFlatHouse] = useState('');
  const [areaStreet, setAreaStreet] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [addressLabel, setAddressLabel] = useState<Address['label']>('Home');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [savingAddress, setSavingAddress] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('UPI');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [isGift, setIsGift] = useState(false);
  const [giftMessage, setGiftMessage] = useState('');
  const [gstin, setGstin] = useState('');
  const [razorpayMode, setRazorpayMode] = useState<'live' | 'test' | 'sandbox'>('sandbox');
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);

  useEffect(() => {
    apiGet<{ razorpay?: { enabled: boolean; mode: 'live' | 'test' | 'sandbox' } }>(
      '/api/v1/payments/gateway-config'
    )
      .then((cfg) => {
        if (cfg.razorpay) {
          setRazorpayEnabled(Boolean(cfg.razorpay.enabled));
          setRazorpayMode(cfg.razorpay.mode);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (addresses.length > 0 && !selectedAddressId) {
      const def = addresses.find((a) => a.isDefault)?.id ?? addresses[0].id;
      setSelectedAddressId(def);
      setShowNewAddressForm(false);
    }
  }, [addresses, selectedAddressId]);

  useEffect(() => {
    if (user.name) setFullName((prev) => prev || user.name);
    if (user.phone) setPhone((prev) => prev || user.phone);
  }, [user.name, user.phone]);

  useEffect(() => {
    if (cart.length > 0) {
      trackStoreEvent({ eventType: 'CHECKOUT_START', quantity: cart.length });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isAuthenticated && cart.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <EmptyState
          icon={<ShoppingBag className="w-6 h-6" />}
          title="Your checkout bag is empty"
          description="Choose a 3D printed creation and click Add to Cart or Buy Now before proceeding to checkout."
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
    const cleanName = fullName.trim() || user.name.trim();
    const cleanPhone = phone.trim() || user.phone.trim();
    const combinedStreet = [flatHouse.trim(), areaStreet.trim()].filter(Boolean).join(', ');

    if (
      !cleanName ||
      !cleanPhone ||
      !combinedStreet ||
      !city.trim() ||
      !stateName.trim() ||
      !/^\d{6}$/.test(pinCode.trim())
    ) {
      pushToast({
        title: 'Please complete all required address fields (including 6-digit PIN code)',
        variant: 'error',
      });
      return;
    }

    setSavingAddress(true);
    try {
      const created = await addAddress({
        fullName: cleanName,
        phone: cleanPhone,
        street: combinedStreet,
        landmark:
          [landmark.trim(), deliveryInstructions.trim()].filter(Boolean).join(' • ') ||
          undefined,
        city: city.trim(),
        state: stateName.trim(),
        pinCode: pinCode.trim(),
        label: addressLabel,
        isDefault: true,
      });
      setSelectedAddressId(created.id);
      setShowNewAddressForm(false);
      setStep(3);
    } catch (err) {
      pushToast({
        title: 'Could not save address',
        description: err instanceof Error ? err.message : 'Please try again',
        variant: 'error',
      });
    } finally {
      setSavingAddress(false);
    }
  };

  const handleConfirmOrder = async () => {
    if (!isAuthenticated) {
      openAuthModal('Step 1: Log in to place your order.');
      return;
    }
    if (!activeAddress) {
      setStep(2);
      return;
    }
    setPlacingOrder(true);
    setPaymentError(null);
    try {
      const order = await placeOrder({
        address: activeAddress,
        paymentMethod,
        couponCode: appliedCoupon?.code,
        isGift,
        giftMessage: giftMessage.trim() || undefined,
        gstin: gstin.trim() || undefined,
      });
      navigate('/order-success', { state: { order } });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Please try again';
      setPaymentError(errMsg);
      pushToast({
        title: 'Order could not be placed',
        description: errMsg,
        variant: 'error',
      });
    } finally {
      setPlacingOrder(false);
    }
  };

  const steps = [
    { num: 1 as const, label: 'Login' },
    { num: 2 as const, label: 'Address & Info' },
    { num: 3 as const, label: 'Payment Method' },
    { num: 4 as const, label: 'Confirm Order' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* 4-Step Amazon-Style Progress Header */}
      <div className="bg-[#FAF9F6] border border-[#E6E2D8] rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#111111] flex items-center gap-2">
            <Lock className="w-5 h-5 text-[#9E7722]" />
            Secure Checkout
          </h1>
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            {steps.map((s, idx) => {
              const completed = activeStep > s.num;
              const current = activeStep === s.num;
              const clickable = isAuthenticated && s.num >= 2 && s.num < activeStep;
              return (
                <React.Fragment key={s.num}>
                  <button
                    type="button"
                    disabled={!clickable}
                    onClick={() => clickable && setStep(s.num as 2 | 3 | 4)}
                    className={`flex items-center gap-2 text-xs sm:text-sm font-bold ${
                      clickable ? 'cursor-pointer' : 'cursor-default'
                    } ${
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
                    <span className="w-4 sm:w-8 h-[1px] bg-[#E6E2D8]" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-6">
          {/* STEP 1: ACCOUNT / LOGIN */}
          {activeStep === 1 ? (
            <div className="bg-white border border-[#E6E2D8] rounded-2xl p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2.5 text-[#111111]">
                <UserCheck className="w-5 h-5 text-[#9E7722]" />
                <h2 className="text-lg font-extrabold">1. Login or Create Account</h2>
              </div>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Sign in with your mobile OTP, email, or password to enter your delivery address, choose a payment option, and confirm your 3D print order.
              </p>
              <button
                type="button"
                onClick={() => openAuthModal('Step 1: Log in or sign up to continue checkout.')}
                className="h-12 px-8 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide cursor-pointer"
              >
                LOG IN / SIGN UP TO CONTINUE
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#E6E2D8] rounded-2xl px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs sm:text-sm">
                <span className="w-6 h-6 rounded-full gold-metallic-bg text-[#111111] flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </span>
                <div>
                  <span className="font-bold text-[#111111]">1. Logged in as {user.name}</span>
                  {(user.phone || user.email) && (
                    <span className="text-zinc-500 ml-2">
                      ({user.phone || user.email})
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: DELIVERY ADDRESS & CUSTOMER INFO */}
          {activeStep === 2 && (
            <div className="bg-white border border-[#E6E2D8] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#111111] flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-[#9E7722]" />
                  2. Delivery Address &amp; Contact Info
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
                    const active = (selectedAddressId || addresses[0]?.id) === addr.id;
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
                              {addr.street}
                              {addr.landmark ? `, ${addr.landmark}` : ''}, {addr.city},{' '}
                              {addr.state} – {addr.pinCode}
                            </p>
                            <p className="text-xs text-zinc-500">Mobile: {addr.phone}</p>
                          </div>
                        </div>
                      </label>
                    );
                  })}

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="h-11 px-7 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide cursor-pointer"
                    >
                      DELIVER TO THIS ADDRESS
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSaveNewAddress} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Full Name (First and Last name) *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Receiver's full name"
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX (for delivery updates)"
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      PIN Code *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      inputMode="numeric"
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit PIN code (e.g. 400050)"
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Address Type *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['Home', 'Work', 'Studio'] as const).map((lbl) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => setAddressLabel(lbl)}
                          className={`h-10 rounded-lg border text-xs font-bold cursor-pointer transition ${
                            addressLabel === lbl
                              ? 'bg-[#111111] text-[#EAD28B] border-[#111111]'
                              : 'bg-white text-zinc-700 border-[#E6E2D8]'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Flat, House no., Building, Company, Apartment *
                    </label>
                    <input
                      type="text"
                      required
                      value={flatHouse}
                      onChange={(e) => setFlatHouse(e.target.value)}
                      placeholder="e.g. Flat 402, Lotus Residency"
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Area, Street, Sector, Village *
                    </label>
                    <input
                      type="text"
                      required
                      value={areaStreet}
                      onChange={(e) => setAreaStreet(e.target.value)}
                      placeholder="e.g. Pali Hill Road, Bandra West"
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Landmark (Optional)
                    </label>
                    <input
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="e.g. Near Metro Gate 2"
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Town / City *
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Mumbai"
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      State *
                    </label>
                    <select
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm bg-white focus:outline-none focus:border-[#C69A3B]"
                    >
                      <option value="">Choose a state</option>
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      Delivery Instructions (Optional)
                    </label>
                    <input
                      type="text"
                      value={deliveryInstructions}
                      onChange={(e) => setDeliveryInstructions(e.target.value)}
                      placeholder="e.g. Call on arrival / Leave at reception"
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={savingAddress}
                      className="h-11 px-7 rounded-xl gold-shimmer-btn font-extrabold text-sm cursor-pointer disabled:opacity-50"
                    >
                      {savingAddress ? 'Saving Address...' : 'SAVE & USE THIS ADDRESS'}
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

          {/* STEP 3: PAYMENT METHOD */}
          {activeStep === 3 && (
            <div className="bg-white border border-[#E6E2D8] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-[#111111]">3. Payment</h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    All transactions are secure and encrypted.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                      razorpayEnabled
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-[#FAF6EB] text-[#8E6919] border-[#E6E2D8]'
                    }`}
                  >
                    {razorpayEnabled
                      ? `Razorpay ${razorpayMode === 'live' ? 'Live' : 'Test'} Gateway`
                      : 'Razorpay Gateway'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="text-xs font-bold text-[#9E7722] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Change Address
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#E6E2D8] overflow-hidden divide-y divide-[#E6E2D8]">
                {/* Option 1: Razorpay Secure */}
                <div
                  onClick={() => setPaymentMethod('UPI')}
                  className={`cursor-pointer transition ${
                    paymentMethod !== 'COD' ? 'bg-[#FAF3DE]/35' : 'bg-white hover:bg-[#FAF9F6]'
                  }`}
                >
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="radio"
                        name="payment-method"
                        checked={paymentMethod !== 'COD'}
                        onChange={() => setPaymentMethod('UPI')}
                        className="accent-[#C69A3B] shrink-0"
                      />
                      <span className="text-sm font-bold text-[#111111] truncate">
                        Razorpay Secure (UPI, Card, Int&apos;l Card, Wallets)
                      </span>
                    </div>
                    <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                      <span className="px-1.5 py-0.5 rounded border border-[#E6E2D8] bg-white text-[10px] font-extrabold text-emerald-700">
                        UPI
                      </span>
                      <span className="px-1.5 py-0.5 rounded border border-[#E6E2D8] bg-white text-[10px] font-extrabold text-blue-700">
                        VISA
                      </span>
                      <span className="px-1.5 py-0.5 rounded border border-[#E6E2D8] bg-white text-[10px] font-extrabold text-red-600">
                        MC
                      </span>
                      <span className="px-1.5 py-0.5 rounded border border-[#E6E2D8] bg-white text-[10px] font-bold text-zinc-500">
                        +18
                      </span>
                    </div>
                  </div>
                  {paymentMethod !== 'COD' && (
                    <div className="px-4 pb-4 pt-1 pl-10 text-xs text-zinc-600 border-t border-[#EFECE4]/70 bg-[#FAF9F6]">
                      Razorpay Secure (UPI, Cards, Wallets &amp; NetBanking) will open when you click Pay Now to complete your purchase safely.
                    </div>
                  )}
                </div>

                {/* Option 2: Cash on Delivery (COD) */}
                <div
                  onClick={() => setPaymentMethod('COD')}
                  className={`cursor-pointer transition ${
                    paymentMethod === 'COD' ? 'bg-[#FAF3DE]/35' : 'bg-white hover:bg-[#FAF9F6]'
                  }`}
                >
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="payment-method"
                        checked={paymentMethod === 'COD'}
                        onChange={() => setPaymentMethod('COD')}
                        className="accent-[#C69A3B]"
                      />
                      <span className="text-sm font-bold text-[#111111]">
                        Cash on Delivery (COD)
                      </span>
                    </div>
                    <Truck className="w-4 h-4 text-[#9E7722] shrink-0" />
                  </div>
                  {paymentMethod === 'COD' && (
                    <div className="px-4 pb-4 pt-1 pl-10 text-xs text-zinc-600 border-t border-[#EFECE4]/70 bg-[#FAF9F6]">
                      Pay via cash or UPI QR at your doorstep when your 3D-printed order is delivered.
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStep(4)}
                className="w-full sm:w-auto h-12 px-8 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide cursor-pointer"
              >
                {paymentMethod === 'COD'
                  ? 'CONTINUE TO CONFIRM COD ORDER'
                  : 'USE RAZORPAY & REVIEW ORDER'}
              </button>
            </div>
          )}

          {/* STEP 4: REVIEW & CONFIRM ORDER */}
          {activeStep === 4 && (
            <div className="bg-white border border-[#E6E2D8] rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#111111] flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-[#9E7722]" />
                  4. Review Items &amp; Confirm Order
                </h2>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="text-xs font-bold text-[#9E7722] inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold uppercase tracking-wider text-[10px] text-[#9E7722]">
                      Delivering To
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="text-[11px] font-bold text-[#9E7722] hover:underline cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                  {activeAddress && (
                    <>
                      <p className="font-bold text-[#111111]">
                        {activeAddress.fullName} ({activeAddress.label})
                      </p>
                      <p className="text-zinc-600">
                        {activeAddress.street}
                        {activeAddress.landmark ? `, ${activeAddress.landmark}` : ''},{' '}
                        {activeAddress.city}, {activeAddress.state} – {activeAddress.pinCode}
                      </p>
                      <p className="text-zinc-500">Mobile: {activeAddress.phone}</p>
                    </>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold uppercase tracking-wider text-[10px] text-[#9E7722]">
                      Payment Method
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="text-[11px] font-bold text-[#9E7722] hover:underline cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                  <p className="font-bold text-[#111111]">{PAYMENT_LABELS[paymentMethod]}</p>
                  <p className="text-zinc-500 inline-flex items-center gap-1 pt-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Order places only after clicking Confirm Order
                  </p>
                </div>
              </div>

              <div className="divide-y divide-[#EFECE4] border-t border-[#EFECE4]">
                {cart.map((item) => (
                  <div key={item.id} className="py-3.5 flex items-center gap-4">
                    <img
                      src={item.product.images[0]}
                      alt={item.product.name}
                      className="w-16 h-16 rounded-lg object-cover bg-[#FAF9F6] border border-[#E6E2D8] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-[#111111] truncate">
                        {item.product.name}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {item.selectedSize} • {item.selectedColor} • Qty: {item.quantity}
                      </p>
                      {item.customNote && (
                        <p className="text-[11px] text-[#8E6919] mt-0.5">
                          Note: {item.customNote}
                        </p>
                      )}
                    </div>
                    <p className="text-sm font-extrabold text-[#111111] shrink-0">
                      {formatINR(item.product.price * item.quantity)}
                    </p>
                  </div>
                ))}
              </div>

              {/* Coupon, Gift Message & Optional GSTIN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EFECE4]">
                <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8] space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#9E7722] flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" />
                    Promo Code / Coupon
                  </p>
                  {appliedCoupon ? (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#FAF3DE] border border-[#DFC067] text-xs font-bold text-[#8E6919]">
                      <span>
                        {appliedCoupon.code} (−₹{appliedCoupon.discountInr})
                      </span>
                      <button
                        type="button"
                        onClick={clearCouponCode}
                        className="p-0.5 cursor-pointer"
                        aria-label="Remove coupon"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="WELCOME10 / PRINT100"
                        className="flex-1 h-8 px-2.5 rounded-lg border border-[#E6E2D8] bg-white text-xs font-bold uppercase"
                      />
                      <button
                        type="button"
                        disabled={applyingCoupon || !couponInput.trim()}
                        onClick={async () => {
                          setApplyingCoupon(true);
                          try {
                            await applyCouponCode(couponInput);
                            setCouponInput('');
                          } catch (err) {
                            pushToast({
                              title: 'Coupon invalid',
                              description: err instanceof Error ? err.message : 'Check code',
                              variant: 'error',
                            });
                          } finally {
                            setApplyingCoupon(false);
                          }
                        }}
                        className="px-3 h-8 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {applyingCoupon ? '...' : 'Apply'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8] space-y-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-[#111111] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isGift}
                      onChange={(e) => setIsGift(e.target.checked)}
                      className="accent-[#C69A3B]"
                    />
                    <Gift className="w-3.5 h-3.5 text-[#9E7722]" />
                    This order is a gift (free printed card)
                  </label>
                  {isGift && (
                    <input
                      type="text"
                      maxLength={300}
                      value={giftMessage}
                      onChange={(e) => setGiftMessage(e.target.value)}
                      placeholder="Write your personalized gift message..."
                      className="w-full h-8 px-2.5 rounded-lg border border-[#E6E2D8] bg-white text-xs"
                    />
                  )}
                  <input
                    type="text"
                    maxLength={24}
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="Optional Business GSTIN (for Tax Invoice)"
                    className="w-full h-8 px-2.5 rounded-lg border border-[#E6E2D8] bg-white text-xs uppercase"
                  />
                </div>
              </div>

              {paymentError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700"
                >
                  {paymentError}
                </div>
              )}

              <button
                type="button"
                disabled={placingOrder}
                onClick={() => void handleConfirmOrder()}
                className="w-full h-12 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide cursor-pointer disabled:opacity-50"
              >
                {placingOrder
                  ? paymentMethod === 'COD'
                    ? 'CONFIRMING YOUR ORDER...'
                    : razorpayEnabled
                      ? 'OPENING RAZORPAY CHECKOUT...'
                      : 'PROCESSING PAYMENT...'
                  : paymentMethod === 'COD' || !razorpayEnabled
                    ? `CONFIRM & PLACE ORDER • ${formatINR(Math.max(0, cartSummary.grandTotal - (appliedCoupon?.discountInr ?? 0)))}`
                    : `PAY NOW VIA RAZORPAY • ${formatINR(Math.max(0, cartSummary.grandTotal - (appliedCoupon?.discountInr ?? 0)))}`}
              </button>
            </div>
          )}
        </div>

        {/* Right Column Summary */}
        <div className="lg:col-span-4">
          <PriceSummaryCard summary={cartSummary} coupon={appliedCoupon} hideCta />
        </div>
      </div>
    </div>
  );
};
