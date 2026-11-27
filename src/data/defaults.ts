import type { CanteenItem, ClubSettings, Station } from '../types/pos.ts';

export const DEFAULT_STATIONS: Station[] = [
  {
    id: 'snk-royal-1',
    name: 'Royal Snooker 1',
    subtitle: 'Royal Table',
    type: 'snooker',
    billingUnit: 'minute',
    rate: 4,
  },
  {
    id: 'snk-royal-2',
    name: 'Royal Snooker 2',
    subtitle: 'Royal Table',
    type: 'snooker',
    billingUnit: 'minute',
    rate: 4,
  },
  {
    id: 'snk-mini-1',
    name: 'Mini Snooker 1',
    subtitle: 'Mini Table',
    type: 'snooker',
    billingUnit: 'minute',
    rate: 3,
  },
  {
    id: 'ps5-1',
    name: 'PS5 Setup 1',
    subtitle: 'PlayStation 5',
    type: 'ps5',
    billingUnit: 'hour',
    rate: 100,
    ps5Rates: {
      '1p': 100,
      '2p': 160,
      '3p': 220,
      '4p': 280,
    },
  },
  {
    id: 'ps5-2',
    name: 'PS5 Setup 2',
    subtitle: 'PlayStation 5',
    type: 'ps5',
    billingUnit: 'hour',
    rate: 100,
    ps5Rates: {
      '1p': 100,
      '2p': 160,
      '3p': 220,
      '4p': 280,
    },
  },
];

export const DEFAULT_CANTEEN_MENU: CanteenItem[] = [
  { id: 'item-chai', name: 'Chai', price: 25, category: 'drinks' },
  { id: 'item-coffee', name: 'Cold Coffee', price: 80, category: 'drinks' },
  { id: 'item-water', name: 'Water', price: 20, category: 'drinks' },
  { id: 'item-fries', name: 'Fries', price: 90, category: 'snacks' },
  { id: 'item-maggi', name: 'Maggi', price: 60, category: 'snacks' },
  { id: 'item-energy', name: 'Energy Drink', price: 125, category: 'drinks' },
];

export const DEFAULT_SETTINGS: ClubSettings = {
  clubName: 'Cue & Console',
  clubSubtitle: 'Snooker Club & PS5 Lounge',
  receiptFooter: 'Thank you for playing with us. See you on the next frame!',
  roundingIncrement: 1,
  nextReceiptSeq: 1001,
};
