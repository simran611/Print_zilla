import type { Address, Order, SavedPaymentMethod, UserProfile } from '../types';

export const MOCK_USER: UserProfile = {
  name: 'Aarav Mehta',
  email: 'aarav.mehta@example.com',
  phone: '+91 98204 51290',
  memberSince: 'March 2025',
  tier: 'Gold Atelier Member',
};

export const INITIAL_ADDRESSES: Address[] = [
  {
    id: 'addr-1',
    fullName: 'Aarav Mehta',
    phone: '+91 98204 51290',
    street: '402, Aurelia Heights, Linking Road, Bandra West',
    landmark: 'Near National College',
    city: 'Mumbai',
    state: 'Maharashtra',
    pinCode: '400050',
    label: 'Home',
    isDefault: true,
  },
  {
    id: 'addr-2',
    fullName: 'Aarav Mehta (Studio)',
    phone: '+91 98204 51290',
    street: 'Level 7, One Horizon Tower, Golf Course Road',
    landmark: 'Sector 43',
    city: 'Gurugram',
    state: 'Haryana',
    pinCode: '122002',
    label: 'Studio',
    isDefault: false,
  },
];

export const INITIAL_PAYMENT_METHODS: SavedPaymentMethod[] = [
  {
    id: 'pm-1',
    type: 'UPI',
    label: 'Google Pay / UPI',
    detail: 'aarav.mehta@okaxis',
    isDefault: true,
  },
  {
    id: 'pm-2',
    type: 'CARD',
    label: 'HDFC Regalia Gold Visa',
    detail: '•••• •••• •••• 4821',
    isDefault: false,
  },
];

export const INITIAL_ORDERS: Order[] = [
  {
    id: '#PZ102938',
    createdAt: '01 Dec 2026',
    estimatedDelivery: '06 Dec 2026',
    status: '3D Printing in Progress',
    items: [],
    address: INITIAL_ADDRESSES[0],
    paymentMethod: 'UPI',
    subtotalOriginal: 999,
    discount: 200,
    deliveryFee: 0,
    totalAmount: 799,
    timeline: [
      { label: 'Order Placed', date: '01 Dec, 11:20 AM', completed: true },
      {
        label: '3D Printing in Progress',
        date: '02 Dec, 09:15 AM',
        completed: true,
        current: true,
      },
      { label: 'Quality Inspection', date: 'Pending', completed: false },
      { label: 'Shipped', date: 'Pending', completed: false },
      { label: 'Delivered', date: 'Est. 06 Dec', completed: false },
    ],
  },
  {
    id: '#PZ102411',
    createdAt: '14 Nov 2026',
    estimatedDelivery: '19 Nov 2026',
    status: 'Delivered',
    items: [],
    address: INITIAL_ADDRESSES[0],
    paymentMethod: 'CARD',
    subtotalOriginal: 2199,
    discount: 500,
    deliveryFee: 0,
    totalAmount: 1699,
    timeline: [
      { label: 'Order Placed', date: '14 Nov, 02:40 PM', completed: true },
      { label: '3D Printing in Progress', date: '15 Nov, 10:00 AM', completed: true },
      { label: 'Quality Inspection', date: '16 Nov, 04:30 PM', completed: true },
      { label: 'Shipped', date: '17 Nov, 08:15 AM', completed: true },
      { label: 'Delivered', date: '19 Nov, 01:12 PM', completed: true },
    ],
  },
];
