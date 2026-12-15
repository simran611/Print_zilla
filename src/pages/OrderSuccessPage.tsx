import React from 'react';
import { Check, FileDown, MapPin, Package, Truck } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import type { Order } from '../types';
import { formatINR } from '../utils/format';
import { openPrintableInvoice } from '../utils/invoice';

export const OrderSuccessPage: React.FC = () => {
  const location = useLocation();
  const { orders } = useStore();
  const stateOrder = (location.state as { order?: Order } | null)?.order;
  const order = stateOrder ?? orders[0];

  if (!order) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#111111]">No recent order found</h1>
        <Link
          to="/shop"
          className="inline-flex h-11 px-6 rounded-xl gold-shimmer-btn font-bold text-sm items-center"
        >
          CONTINUE SHOPPING
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-[#E6E2D8] rounded-2xl p-6 sm:p-10 shadow-sm space-y-8">
        {/* Success Animation Header */}
        <div className="text-center space-y-3">
          <div className="w-16 h-16 mx-auto rounded-full gold-metallic-bg flex items-center justify-center text-[#111111] shadow-md animate-success-pop">
            <Check className="w-8 h-8 stroke-[3]" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111111] tracking-tight">
            Order Placed Successfully!
          </h1>
          <p className="text-sm text-zinc-600">
            Order ID: <strong className="text-[#111111] text-base">{order.id}</strong>
          </p>
        </div>

        {/* Key Meta Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-[#FAF9F6] border border-[#E6E2D8] rounded-xl p-4 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[#9E7722]" />
              Estimated Delivery
            </p>
            <p className="text-sm font-bold text-[#111111]">{order.estimatedDelivery}</p>
            <p className="text-xs text-zinc-500">Insured Express Courier</p>
          </div>

          <div className="bg-[#FAF9F6] border border-[#E6E2D8] rounded-xl p-4 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#9E7722]" />
              Delivery Address
            </p>
            <p className="text-sm font-bold text-[#111111]">{order.address.fullName}</p>
            <p className="text-xs text-zinc-600 line-clamp-2">
              {order.address.street}, {order.address.city}, {order.address.state} –{' '}
              {order.address.pinCode}
            </p>
          </div>
        </div>

        {/* Ordered Products */}
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
            <Package className="w-4 h-4 text-[#9E7722]" />
            Ordered Products
          </h2>
          <div className="divide-y divide-zinc-100 border border-[#E6E2D8] rounded-xl px-4">
            {order.items.map((item) => (
              <div key={item.id} className="py-3 flex items-center gap-3.5">
                <img
                  src={item.product.images[0]}
                  alt={item.product.name}
                  className="w-12 h-12 rounded-lg object-cover bg-[#FAF9F6]"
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
                  {formatINR(item.product.price * item.quantity)}
                </p>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between pt-2 text-base font-extrabold text-[#111111]">
            <span>Total Paid ({order.paymentMethod})</span>
            <span>{formatINR(order.totalAmount)}</span>
          </div>
        </div>

        {/* CTAs */}
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Link
            to="/track-order"
            className="flex-1 h-12 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide inline-flex items-center justify-center"
          >
            TRACK ORDER
          </Link>
          <button
            type="button"
            onClick={() => openPrintableInvoice(order)}
            className="h-12 px-5 rounded-xl border border-[#111111] bg-white text-[#111111] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#FAF9F6] cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            DOWNLOAD INVOICE
          </button>
          <Link
            to="/shop"
            className="flex-1 h-12 rounded-xl gold-outline-btn font-bold text-sm tracking-wide inline-flex items-center justify-center"
          >
            CONTINUE SHOPPING
          </Link>
        </div>
      </div>
    </div>
  );
};
