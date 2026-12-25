import type { StoreChain } from '../types';

export const STORE_CHAINS: StoreChain[];
export const PRODUCT_CATEGORIES: {
  id: string;
  ro: string;
  ru: string;
  en: string;
}[];
export function getChainById(chainId: string): StoreChain;
