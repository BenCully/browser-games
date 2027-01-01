import {
  CHIPS_PRICE,
  HOUSEBAG_PRICE,
  SCRATCHER_PRICE,
  SMOKES_PRICE,
  SODA_PRICE,
} from './economy';

export type ItemId = 'chips' | 'soda' | 'smokes' | 'scratcher' | 'housebag';

export interface ItemDef {
  id: ItemId;
  name: string;
  price: number;
  blurb: string;
}

export const BODEGA_ITEMS: ItemDef[] = [
  { id: 'chips', name: 'Hot Chips', price: CHIPS_PRICE, blurb: 'Tiny HP snack' },
  { id: 'soda', name: 'Grape Soda', price: SODA_PRICE, blurb: 'Refill stamina' },
  { id: 'smokes', name: 'Corner Smokes', price: SMOKES_PRICE, blurb: 'Short speed kick' },
  { id: 'scratcher', name: 'Lucky Scratcher', price: SCRATCHER_PRICE, blurb: 'Luck, or a joke · 3 a night' },
];

export const ITEMS: Record<ItemId, ItemDef> = {
  chips: BODEGA_ITEMS[0]!,
  soda: BODEGA_ITEMS[1]!,
  smokes: BODEGA_ITEMS[2]!,
  scratcher: BODEGA_ITEMS[3]!,
  housebag: { id: 'housebag', name: 'Back-Room Bag', price: HOUSEBAG_PRICE, blurb: 'Heavier HP restore + longer high' },
};
