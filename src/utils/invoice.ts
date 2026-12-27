import type { Order } from '../types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function openPrintableInvoice(order: Order): void {
  if (typeof window === 'undefined') return;

  const rowsHtml = order.items
    .map(
      (item, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td>
            <strong>${escapeHtml(item.product.name)}</strong><br/>
            <span style="color:#666;font-size:11px">${escapeHtml(item.selectedSize)} • ${escapeHtml(item.selectedColor)}</span>
          </td>
          <td>3926</td>
          <td style="text-align:center">${item.quantity}</td>
          <td style="text-align:right">₹${item.product.price.toLocaleString('en-IN')}</td>
          <td style="text-align:right"><strong>₹${(item.product.price * item.quantity).toLocaleString('en-IN')}</strong></td>
        </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Tax Invoice ${escapeHtml(order.id)} - Printora</title>
  <style>
    body { font-family: Inter, system-ui, -apple-system, sans-serif; margin: 0; padding: 32px; color: #111; background: #fff; }
    .box { max-width: 820px; margin: 0 auto; border: 1px solid #e5e2d8; border-radius: 12px; padding: 28px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 22px; font-weight: 800; letter-spacing: 0.04em; }
    .sub { font-size: 11px; color: #8E6919; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; font-size: 13px; }
    .card { background: #FAF9F6; border: 1px solid #E6E2D8; border-radius: 8px; padding: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }
    th { text-align: left; background: #111; color: #EAD28B; padding: 9px 10px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; }
    td { padding: 10px; border-bottom: 1px solid #EFECE4; vertical-align: top; }
    .totals { width: 320px; margin-left: auto; margin-top: 18px; font-size: 13px; }
    .totals div { display: flex; justify-content: space-between; padding: 5px 0; }
    .grand { border-top: 2px solid #111; padding-top: 8px !important; margin-top: 6px; font-size: 16px; font-weight: 800; }
    .footer { margin-top: 28px; font-size: 11px; color: #666; border-top: 1px dashed #ddd; padding-top: 12px; display: flex; justify-content: space-between; }
    @media print { body { padding: 0; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="box">
    <div class="header">
      <div>
        <div class="sub">Tax Invoice / Supply Receipt</div>
        <div class="brand">PRINTORA ATELIER</div>
        <div style="font-size:12px;color:#555;margin-top:4px">Precision 50-Micron 3D Printing • Founded by Abhay Kushwaha (Light In Motion)</div>
        <div style="font-size:12px;color:#555">Support: printora.lim@gmail.com • ${typeof window !== 'undefined' ? escapeHtml(window.location.origin) : 'https://printoraofficial.vercel.app'}</div>
      </div>
      <div style="text-align:right;font-size:13px">
        <div><strong>Invoice / Order:</strong> ${escapeHtml(order.id)}</div>
        <div><strong>Date:</strong> ${escapeHtml(order.createdAt)}</div>
        <div><strong>Payment:</strong> ${escapeHtml(order.paymentMethod)}${order.paymentStatus ? ` (${escapeHtml(order.paymentStatus)})` : ''}</div>
        ${order.gstin ? `<div><strong>Customer GSTIN:</strong> ${escapeHtml(order.gstin)}</div>` : ''}
      </div>
    </div>

    <div class="grid">
      <div class="card">
        <div style="font-size:11px;font-weight:700;color:#8E6919;text-transform:uppercase;margin-bottom:4px">Billed &amp; Shipped To</div>
        <strong>${escapeHtml(order.address.fullName)}</strong><br/>
        ${escapeHtml(order.address.street)}${order.address.landmark ? `, ${escapeHtml(order.address.landmark)}` : ''}<br/>
        ${escapeHtml(order.address.city)}, ${escapeHtml(order.address.state)} – ${escapeHtml(order.address.pinCode)}<br/>
        Phone: ${escapeHtml(order.address.phone)}
      </div>
      <div class="card">
        <div style="font-size:11px;font-weight:700;color:#8E6919;text-transform:uppercase;margin-bottom:4px">Order Fulfillment</div>
        <div>Status: <strong>${escapeHtml(order.status)}</strong></div>
        <div>Estimated Delivery: ${escapeHtml(order.estimatedDelivery)}</div>
        ${order.isGift ? `<div style="margin-top:4px"><strong>Gift Order:</strong> ${escapeHtml(order.giftMessage || 'Complimentary gift presentation')}</div>` : ''}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Product Description</th>
          <th>HSN</th>
          <th style="text-align:center">Qty</th>
          <th style="text-align:right">Unit Price</th>
          <th style="text-align:right">Amount</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="totals">
      <div><span>Subtotal (MRP)</span><span>₹${order.subtotalOriginal.toLocaleString('en-IN')}</span></div>
      ${order.discount > 0 ? `<div style="color:#047857"><span>Total Savings / Discounts</span><span>− ₹${order.discount.toLocaleString('en-IN')}</span></div>` : ''}
      ${order.couponCode && (order.couponDiscountInr ?? 0) > 0 ? `<div style="color:#8E6919"><span>Promo Code (${escapeHtml(order.couponCode)})</span><span>− ₹${(order.couponDiscountInr ?? 0).toLocaleString('en-IN')}</span></div>` : ''}
      <div><span>Insured Delivery</span><span>${order.deliveryFee === 0 ? 'FREE' : `₹${order.deliveryFee.toLocaleString('en-IN')}`}</span></div>
      <div class="grand"><span>Total Amount</span><span>₹${order.totalAmount.toLocaleString('en-IN')}</span></div>
    </div>

    <div class="footer">
      <span>Computer-generated invoice • No physical signature required</span>
      <button class="no-print" onclick="window.print()" style="padding:6px 14px;background:#111;color:#EAD28B;border:none;border-radius:6px;font-weight:700;cursor:pointer">Print / Save PDF</button>
    </div>
  </div>
  <script>setTimeout(() => { window.print(); }, 250);</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}
