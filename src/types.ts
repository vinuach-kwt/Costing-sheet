export type CurrencyCode = string;

export interface CurrencyRate {
  code: CurrencyCode;
  name: string;
  symbol: string;
  rateToBase: number; // multiplier to convert Local to Base (e.g. Rate * Local = Base)
}

export interface TenderInfo {
  tenderNumber: string;
  title: string;
  authority: string;
  expiryDate: string; // ISO string or YYYY-MM-DD
  baseCurrency: CurrencyCode;
  globalShippingFee: number; // global buffer fee
  globalClearanceFee: number; // global buffer fee
  shippingAllocation: 'global_percentage' | 'global_flat_equal' | 'per_item' | 'item_percentage';
  clearanceAllocation: 'global_percentage' | 'global_flat_equal' | 'per_item' | 'item_percentage';
  globalShippingType?: 'value' | 'percentage';
  globalShippingValue?: number;
  globalClearanceType?: 'value' | 'percentage';
  globalClearanceValue?: number;
  authorName?: string;
  authorEmail?: string;
  sector?: 'MOH' | 'KU' | 'KOC' | 'MOI' | 'MOD' | 'PRIVATE';
  siteName?: string;
  localSavePath?: string;
  securePassword?: string;
}

export type CostCategory = string;

export interface LineItem {
  id: string;
  code: string;
  description: string;
  category: CostCategory;
  currency: CurrencyCode;
  quantity: number;
  localUnitCost: number;
  exchangeRate: number; // rate to base currency, defaults to preset but overrideable
  shippingFee: number; // per item if 'per_item', otherwise ignored or display of allocated
  clearanceFee: number; // per item if 'per_item', otherwise ignored or display of allocated
  markupPercent: number; // target markup % (e.g., 20 means 20% markup on total base cost)
  manufacturer?: string; // manufacturer name imported or entered from the matrix
  packingType?: 'each' | 'mlt' | 'grm' | 'meter' | 'eng' | 'other';
  packSize?: number;
}

// Result model for UI-layer calculations
export interface LineItemCalculated extends LineItem {
  localTotalCost: number;
  baseRawUnitCost: number;
  baseRawTotalCost: number;
  allocatedShipping: number;
  allocatedClearance: number;
  baseTotalUnitCost: number;
  baseTotalCost: number; // baseRawTotalCost + allocatedShipping + allocatedClearance
  unitSellingPrice: number;
  totalSellingPrice: number;
  profitMargin: number; // totalSellingPrice - baseTotalCost
}

export interface ProjectSummary {
  totalItems: number;
  baseCurrencySymbol: string;
  totalRawCostBase: number;
  totalShippingCostBase: number;
  totalClearanceCostBase: number;
  totalExpensesBase: number; // cost + shipping + clearance
  totalProposalValueBase: number; // cost with markups
  expectedProfitBase: number;
  overallMarkupPercent: number;
  daysToExpiry: number;
  isExpired: boolean;
}
