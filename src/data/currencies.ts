import { CurrencyRate, CostCategory } from '../types';

export interface SavedCurrency {
  code: string;
  name: string;
  symbol: string;
  rateToBaseUSD: number; // Value of 1 Unit in terms of USD (e.g. 1 EUR = 1.09 USD, 1 KWD = 3.25 USD)
}

export const DEFAULT_SAVED_CURRENCIES: SavedCurrency[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', rateToBaseUSD: 1.0 },
  { code: 'EUR', name: 'Euro', symbol: '€', rateToBaseUSD: 1.09 },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'KD', rateToBaseUSD: 3.25 }
];

// Presets that users can quickly add from
export const PRESET_CURRENCY_OPTIONS: SavedCurrency[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', rateToBaseUSD: 1.0 },
  { code: 'EUR', name: 'Euro', symbol: '€', rateToBaseUSD: 1.09 },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'KD', rateToBaseUSD: 3.25 },
  { code: 'GBP', name: 'British Pound', symbol: '£', rateToBaseUSD: 1.27 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', rateToBaseUSD: 0.012 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'Dh', rateToBaseUSD: 0.272 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', rateToBaseUSD: 0.0064 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', rateToBaseUSD: 0.66 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', rateToBaseUSD: 0.73 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', rateToBaseUSD: 0.74 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', rateToBaseUSD: 0.14 }
];

export function getSavedCurrencies(): SavedCurrency[] {
  if (typeof window === 'undefined') return DEFAULT_SAVED_CURRENCIES;
  const saved = localStorage.getItem('tender_dynamic_currencies');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch (e) {
      // Fall through to fallback
    }
  }
  return DEFAULT_SAVED_CURRENCIES;
}

export function saveCurrencies(list: SavedCurrency[]): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('tender_dynamic_currencies', JSON.stringify(list));
    // Trigger storage event or custom event so other components or hooks update if needed
    window.dispatchEvent(new CustomEvent('tender_currencies_changed'));
  }
}

export function getCurrencyRatesForBase(base: string): CurrencyRate[] {
  const list = getSavedCurrencies();
  const baseCurrencyObj = list.find(c => c.code === base) || list[0] || DEFAULT_SAVED_CURRENCIES[0];
  const baseRateInUsd = baseCurrencyObj ? baseCurrencyObj.rateToBaseUSD : 1;
  
  return list.map(c => {
    return {
      code: c.code,
      name: c.name,
      symbol: c.symbol,
      rateToBase: c.rateToBaseUSD / baseRateInUsd
    };
  });
}

export function getDefaultRatesMap(base: string): { [code: string]: { rate: number; symbol: string; name: string } } {
  const rates = getCurrencyRatesForBase(base);
  const map: { [code: string]: { rate: number; symbol: string; name: string } } = {};
  rates.forEach(r => {
    map[r.code] = { rate: r.rateToBase, symbol: r.symbol, name: r.name };
  });
  return map;
}

// Transparent Backward-Compatible Proxy to return dynamic standard rate objects
export const CURRENCIES: { [base: string]: CurrencyRate[] } = new Proxy({}, {
  get(target, prop) {
    if (typeof prop !== 'string') return undefined;
    const currencies = getSavedCurrencies();
    if (currencies.some(c => c.code === prop)) {
      return getCurrencyRatesForBase(prop);
    }
    // Fallback if requested Base is not in our direct saved currencies list
    return getCurrencyRatesForBase(prop);
  },
  ownKeys(target) {
    return getSavedCurrencies().map(c => c.code);
  },
  getOwnPropertyDescriptor(target, prop) {
    if (typeof prop !== 'string') return undefined;
    const currencies = getSavedCurrencies();
    if (currencies.some(c => c.code === prop)) {
      return {
        enumerable: true,
        configurable: true,
        writable: true,
        value: getCurrencyRatesForBase(prop)
      };
    }
    return undefined;
  }
});

export const DEFAULT_BASE_CURRENCY = 'USD';

export const CATEGORIES: CostCategory[] = [
  'Reagents',
  'Consumables',
  'Equipment',
  'Accessories'
];

export const CATEGORY_COLORS: { [key: string]: string } = {
  Reagents: '#ec4899', // pink/rose
  Consumables: '#10b981', // emerald
  Equipment: '#3b82f6', // blue
  Accessories: '#f59e0b', // amber
};

export function getCategoryColor(category: string): string {
  return CATEGORY_COLORS[category] || '#6b7280';
}

export function formatCurrency(amount: number, code: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: code === 'KWD' ? 3 : 2,
      maximumFractionDigits: code === 'KWD' ? 3 : 2
    }).format(amount);
  } catch (e) {
    const list = getSavedCurrencies();
    const match = list.find(r => r.code === code);
    const symbol = match ? match.symbol : code;
    const decimals = code === 'KWD' ? 3 : 2;
    return `${symbol}${amount.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
  }
}
