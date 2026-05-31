import React, { useState, useMemo, useEffect } from 'react';
import { 
  TenderInfo, 
  LineItem, 
  LineItemCalculated, 
  ProjectSummary, 
  CurrencyCode 
} from './types';
import { 
  getCurrencyRatesForBase, 
  getDefaultRatesMap, 
  formatCurrency,
  getSavedCurrencies
} from './data/currencies';
import { TenderMetadata } from './components/TenderMetadata';
import { CostingGrid } from './components/CostingGrid';
import { Dashboard } from './components/Dashboard';
import { AIAssistant } from './components/AIAssistant';
import { ManufacturerMatrix } from './components/ManufacturerMatrix';
import { TenderRegistryIndex } from './components/TenderRegistryIndex';
import { getHistoricalQuotes } from './data/historicalQuotes';
import { addOrUpdateTenderRegistry } from './data/tenderRegistry';
import { 
  FileSpreadsheet, 
  BarChart3, 
  Settings, 
  Sparkles, 
  Terminal, 
  Coins,
  Database,
  Briefcase
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Preset mock data so the app has high fidelity on first open
const PRESET_TENDER: TenderInfo = {
  tenderNumber: "TND-2026-X88",
  title: "Smart Grid System Expansion RFQ",
  authority: "Kuwait Oil Company (KOC)",
  expiryDate: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 45 days in future
  baseCurrency: "USD",
  globalShippingFee: 4500,
  globalClearanceFee: 2800,
  shippingAllocation: "global_percentage",
  clearanceAllocation: "global_flat_equal",
  globalShippingType: "value",
  globalShippingValue: 4500,
  globalClearanceType: "value",
  globalClearanceValue: 2800,
  authorName: "Vinu Acharya",
  authorEmail: "vinuach@gmail.com",
  sector: "KOC",
  siteName: ""
};

const PRESET_ITEMS: LineItem[] = [
  {
    id: "itm-1",
    code: "EQ-RACK-01",
    description: "Industrial Edge Server Node Cabinet (Premium High Wattage)",
    category: "Equipment",
    currency: "USD",
    quantity: 4,
    localUnitCost: 6200,
    exchangeRate: 1.0,
    shippingFee: 0,
    clearanceFee: 0,
    markupPercent: 20,
    packingType: 'each',
    packSize: 1
  },
  {
    id: "itm-2",
    code: "MT-CAB-55",
    description: "Shielded Pure Copper Fiber Optical Cable (1000m roll)",
    category: "Consumables",
    currency: "EUR",
    quantity: 12,
    localUnitCost: 350,
    exchangeRate: 1.09, // 1 EUR = 1.09 USD
    shippingFee: 0,
    clearanceFee: 0,
    markupPercent: 15,
    packingType: 'each',
    packSize: 1
  },
  {
    id: "itm-3",
    code: "RE-DIS-02",
    description: "Diagnostic Reagent Assay Pack (Anti-body screens)",
    category: "Reagents",
    currency: "GBP",
    quantity: 180,
    localUnitCost: 75,
    exchangeRate: 1.27, // 1 GBP = 1.27 USD
    shippingFee: 0,
    clearanceFee: 0,
    markupPercent: 10,
    packingType: 'each',
    packSize: 1
  },
  {
    id: "itm-4",
    code: "AC-KIT-12",
    description: "Spectrophotometer Mounting Brackets & Calibration Kits",
    category: "Accessories",
    currency: "USD",
    quantity: 2,
    localUnitCost: 11500,
    exchangeRate: 1.0,
    shippingFee: 0,
    clearanceFee: 0,
    markupPercent: 12,
    packingType: 'each',
    packSize: 1
  },
  {
    id: "itm-5",
    code: "EQ-CON-99",
    description: "Dynamic Power Rectifier Micro-Grid Sinks (Hardware)",
    category: "Equipment",
    currency: "JPY",
    quantity: 10,
    localUnitCost: 280000,
    exchangeRate: 0.0064, // 1 JPY = 0.0064 USD
    shippingFee: 0,
    clearanceFee: 0,
    markupPercent: 25,
    packingType: 'each',
    packSize: 1
  }
];

export default function App() {
  const [showSpecs, setShowSpecs] = useState(false);

  // Password security states
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const saved = localStorage.getItem('tender_cost_auth');
    return saved === 'true';
  });
  const [securePassword, setSecurePassword] = useState<string>(() => {
    const saved = localStorage.getItem('tender_secure_password');
    return saved || 'admin'; // default password is 'admin'
  });
  const [enteredPassword, setEnteredPassword] = useState('');
  const [authError, setAuthError] = useState('');

  // Load state from local storage or fall back to preset
  const [tenderInfo, setTenderInfo] = useState<TenderInfo>(() => {
    const saved = localStorage.getItem('tender_cost_info');
    return saved ? JSON.parse(saved) : PRESET_TENDER;
  });

  const [items, setItems] = useState<LineItem[]>(() => {
    const saved = localStorage.getItem('tender_cost_items');
    let loaded = saved ? JSON.parse(saved) : PRESET_ITEMS;
    // Guarantee at least 15 lines on workspace load for working sheet space
    const padded = [...loaded];
    while (padded.length < 15) {
      padded.push({
        id: 'itm-pad-' + Math.random().toString(36).substring(2, 9),
        code: '',
        description: '',
        category: 'Equipment',
        currency: 'USD',
        quantity: 1,
        localUnitCost: 0,
        exchangeRate: 1,
        shippingFee: 0,
        clearanceFee: 0,
        markupPercent: 15,
        manufacturer: "",
        packingType: 'each',
        packSize: 1
      });
    }
    return padded;
  });

  const [activeCurrencies, setActiveCurrencies] = useState(() => getSavedCurrencies());

  // Keep a state tracking our active project's base-relative conversion lookup rates standard matrix
  const [customRates, setCustomRates] = useState<{ [code: string]: number }>(() => {
    const saved = localStorage.getItem('tender_custom_rates');
    if (saved) return JSON.parse(saved);
    // Initialize rates map for standard base
    const map = getDefaultRatesMap(tenderInfo.baseCurrency);
    const flat: { [code: string]: number } = {};
    Object.keys(map).forEach(key => flat[key] = map[key].rate);
    return flat;
  });

  // Listen to dynamic currency changes to keep rates updated instantly
  useEffect(() => {
    const handleCurrenciesChanged = () => {
      setActiveCurrencies(getSavedCurrencies());
      const map = getDefaultRatesMap(tenderInfo.baseCurrency);
      setCustomRates(prev => {
        const next = { ...prev };
        getSavedCurrencies().forEach(c => {
          if (next[c.code] === undefined) {
            next[c.code] = map[c.code]?.rate || 1.0;
          }
        });
        return next;
      });
    };
    window.addEventListener('tender_currencies_changed', handleCurrenciesChanged);
    return () => {
      window.removeEventListener('tender_currencies_changed', handleCurrenciesChanged);
    };
  }, [tenderInfo.baseCurrency]);

  // Sync state to base changes
  useEffect(() => {
    // If we changed base currency and customRates was created for another base, rebuild it
    const map = getDefaultRatesMap(tenderInfo.baseCurrency);
    const flat: { [code: string]: number } = {};
    Object.keys(map).forEach(key => flat[key] = map[key].rate);
    setCustomRates(flat);

    // Also update existing item exchange rates to align with the new base default automatically!
    const updatedRatesItems = items.map(item => {
      const parentDefault = map[item.currency];
      if (parentDefault) {
        return { ...item, exchangeRate: parentDefault.rate };
      }
      return item;
    });
    setItems(updatedRatesItems);
  }, [tenderInfo.baseCurrency]);

  // Persist states automatically
  useEffect(() => {
    localStorage.setItem('tender_cost_info', JSON.stringify(tenderInfo));
  }, [tenderInfo]);

  useEffect(() => {
    localStorage.setItem('tender_cost_items', JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    localStorage.setItem('tender_custom_rates', JSON.stringify(customRates));
  }, [customRates]);

  const handleSelectSector = (secCode: 'MOH' | 'KU' | 'KOC' | 'MOI' | 'MOD' | 'PRIVATE') => {
    let authName = "";
    if (secCode === 'MOH') authName = "Ministry of Health (MOH)";
    else if (secCode === 'KU') authName = "Kuwait University (KU)";
    else if (secCode === 'KOC') authName = "Kuwait Oil Company (KOC)";
    else if (secCode === 'MOI') authName = "Ministry of Interior (MOI)";
    else if (secCode === 'MOD') authName = "Ministry of Defense (MOD)";
    else authName = "Private Sector Site (" + (tenderInfo.siteName || "Specify Site Name") + ")";

    setTenderInfo(prev => ({
      ...prev,
      sector: secCode,
      authority: authName
    }));
  };

  const handleSiteNameChange = (name: string) => {
    setTenderInfo(prev => ({
      ...prev,
      siteName: name,
      authority: prev.sector === 'PRIVATE' ? `Private Sector Site (${name || "Specify Site Name"})` : prev.authority
    }));
  };

  // Dynamic cost-mathematical equations engine (Re-calculates full ledger in real time!)
  const calculatedItems = useMemo<LineItemCalculated[]>(() => {
    const numItems = items.length;
    if (numItems === 0) return [];

    // A. Re-evaluate direct purchase base raw totals
    let totalRawCostBaseSum = 0;
    const preCalculated = items.map(item => {
      // Divide price as per packing size
      const pSize = item.packSize && item.packSize > 0 ? item.packSize : 1;
      const effectiveLocalUnitCost = item.localUnitCost / pSize;

      // Roundup the manufacturer quantity (mfrQty) to whole packs (not less than tender quantity)
      const mfrQty = Math.ceil(item.quantity / pSize);
      const rawLocalTotal = mfrQty * item.localUnitCost;
      const rawBaseTotal = rawLocalTotal * item.exchangeRate;
      const rawBaseUnit = effectiveLocalUnitCost * item.exchangeRate;
      totalRawCostBaseSum += rawBaseTotal;

      return {
        ...item,
        localTotalCost: rawLocalTotal,
        baseRawUnitCost: rawBaseUnit,
        baseRawTotalCost: rawBaseTotal,
        allocatedShipping: 0,
        allocatedClearance: 0,
        baseTotalUnitCost: 0,
        baseTotalCost: 0,
        unitSellingPrice: 0,
        totalSellingPrice: 0,
        profitMargin: 0
      };
    });

    // Compute effective global shipping and clearance from value/percentage choice
    const shipType = tenderInfo.globalShippingType || 'value';
    const shipVal = tenderInfo.globalShippingValue !== undefined ? tenderInfo.globalShippingValue : tenderInfo.globalShippingFee;
    const effectiveShippingFee = shipType === 'percentage'
      ? (shipVal / 100) * totalRawCostBaseSum
      : shipVal;

    const clearType = tenderInfo.globalClearanceType || 'value';
    const clearVal = tenderInfo.globalClearanceValue !== undefined ? tenderInfo.globalClearanceValue : tenderInfo.globalClearanceFee;
    const effectiveClearanceFee = clearType === 'percentage'
      ? (clearVal / 100) * totalRawCostBaseSum
      : clearVal;

    // B. Distribute shipping and clearance fees based on allocation modes
    return preCalculated.map(item => {
      let allocatedShipping = 0;
      let allocatedClearance = 0;

      // Shipping distribution
      if (tenderInfo.shippingAllocation === 'global_percentage') {
        allocatedShipping = totalRawCostBaseSum > 0 
          ? (item.baseRawTotalCost / totalRawCostBaseSum) * effectiveShippingFee 
          : effectiveShippingFee / numItems;
      } else if (tenderInfo.shippingAllocation === 'global_flat_equal') {
        allocatedShipping = effectiveShippingFee / numItems;
      } else if (tenderInfo.shippingAllocation === 'item_percentage') {
        // shippingFee behaves as percentage of baseRawTotalCost
        allocatedShipping = (item.shippingFee / 100) * item.baseRawTotalCost;
      } else {
        // per row flat
        allocatedShipping = (item.shippingFee * item.quantity) * item.exchangeRate;
      }

      // Clearance distribution
      if (tenderInfo.clearanceAllocation === 'global_percentage') {
        allocatedClearance = totalRawCostBaseSum > 0 
          ? (item.baseRawTotalCost / totalRawCostBaseSum) * effectiveClearanceFee 
          : effectiveClearanceFee / numItems;
      } else if (tenderInfo.clearanceAllocation === 'global_flat_equal') {
        allocatedClearance = effectiveClearanceFee / numItems;
      } else if (tenderInfo.clearanceAllocation === 'item_percentage') {
        // clearanceFee behaves as percentage of baseRawTotalCost
        allocatedClearance = (item.clearanceFee / 100) * item.baseRawTotalCost;
      } else {
        // per row flat
        allocatedClearance = (item.clearanceFee * item.quantity) * item.exchangeRate;
      }

      const totalBaseCostSum = item.baseRawTotalCost + allocatedShipping + allocatedClearance;
      const totalSellingVal = totalBaseCostSum * (1 + item.markupPercent / 100);

      return {
        ...item,
        allocatedShipping,
        allocatedClearance,
        baseTotalUnitCost: totalBaseCostSum / item.quantity,
        baseTotalCost: totalBaseCostSum,
        unitSellingPrice: totalSellingVal / item.quantity,
        totalSellingPrice: totalSellingVal,
        profitMargin: totalSellingVal - totalBaseCostSum
      };
    });
  }, [items, tenderInfo, customRates]);

  // Create Project Summary
  const summary = useMemo<ProjectSummary>(() => {
    let totalRawCostBase = 0;
    let totalShippingCostBase = 0;
    let totalClearanceCostBase = 0;
    let totalExpensesBase = 0;
    let totalProposalValueBase = 0;

    calculatedItems.forEach(item => {
      totalRawCostBase += item.baseRawTotalCost;
      totalShippingCostBase += item.allocatedShipping;
      totalClearanceCostBase += item.allocatedClearance;
      totalExpensesBase += item.baseTotalCost;
      totalProposalValueBase += item.totalSellingPrice;
    });

    const expectedProfitBase = totalProposalValueBase - totalExpensesBase;
    const overallMarkupPercent = totalExpensesBase > 0 
      ? (expectedProfitBase / totalExpensesBase) * 100 
      : 0;

    // Date math
    let daysToExpiry = 999999;
    let isExpired = false;
    if (tenderInfo.expiryDate) {
      const now = new Date();
      now.setHours(0,0,0,0);
      const expDate = new Date(tenderInfo.expiryDate);
      expDate.setHours(0,0,0,0);
      
      const diffTime = expDate.getTime() - now.getTime();
      daysToExpiry = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      isExpired = daysToExpiry < 0;
    }

    const rates = getCurrencyRatesForBase(tenderInfo.baseCurrency);
    const baseSym = rates.find(r => r.code === tenderInfo.baseCurrency)?.symbol || '$';

    return {
      totalItems: items.length,
      baseCurrencySymbol: baseSym,
      totalRawCostBase,
      totalShippingCostBase,
      totalClearanceCostBase,
      totalExpensesBase,
      totalProposalValueBase,
      expectedProfitBase,
      overallMarkupPercent,
      daysToExpiry,
      isExpired
    };
  }, [calculatedItems, tenderInfo]);

  // Synchronize secure password changes
  useEffect(() => {
    if (tenderInfo.securePassword) {
      setSecurePassword(tenderInfo.securePassword);
    }
  }, [tenderInfo.securePassword]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (enteredPassword === securePassword) {
      setIsAuthenticated(true);
      localStorage.setItem('tender_cost_auth', 'true');
      setAuthError('');
    } else {
      setAuthError('Access Denied. Invalid master security passcode.');
    }
  };

  const handleLockTerminal = () => {
    setIsAuthenticated(false);
    localStorage.setItem('tender_cost_auth', 'false');
    setEnteredPassword('');
    setAuthError('');
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 antialiased font-sans">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 space-y-6 shadow-2xl relative overflow-hidden">
          {/* Decryption lock visual overlay */}
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500"></div>

          <div className="text-center space-y-3">
            <div className="w-16 h-16 bg-indigo-500/10 border border-indigo-500/20 rounded-2xl flex items-center justify-center text-indigo-450 mx-auto">
              <Terminal className="h-8 w-8" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">CostMaster Security Lock</h1>
              <p className="text-xs text-slate-400 mt-1">This bidding spreadsheet workspace is encrypted with a master passcode.</p>
            </div>
          </div>

          <form onSubmit={handleUnlock} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block font-sans">Master System Passcode</label>
              <input
                type="password"
                required
                placeholder="Enter passcode..."
                value={enteredPassword}
                onChange={(e) => setEnteredPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 text-sm font-semibold tracking-wide text-white px-4 py-3 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 transition placeholder-slate-600"
                autoFocus
              />
            </div>

            {authError && (
              <p className="text-xs text-red-400 bg-red-950/45 border border-red-900/40 p-2.5 rounded-lg font-medium text-center leading-tight">
                ⚠️ {authError}
              </p>
            )}

            <button
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm py-3 px-4 rounded-xl shadow-md transition cursor-pointer"
            >
              Unlock Ledger Workspace &rarr;
            </button>
          </form>

          <div className="border-t border-slate-800/80 pt-4 flex flex-col items-center justify-between gap-1.5 text-[10px] text-slate-500 text-center font-sans">
            <p>Ready to collaborate or present? Password is editable in Settings.</p>
            <p className="font-mono bg-slate-950 px-2 py-0.5 rounded border border-slate-800/80 text-slate-400">
              Terminal Default Passcode: <span className="font-bold text-indigo-400">{securePassword}</span>
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col antialiased">
      
      {/* 1. Header Navigation */}
      <nav id="navbar" className="h-16 bg-white border-b border-slate-200 px-6 md:px-10 flex flex-col sm:flex-row items-center justify-between gap-4 shrink-0 z-10 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-black text-xl shadow-xs">
            C
          </div>
          <div>
            <h1 className="text-base md:text-lg font-bold text-slate-900 leading-tight">CostMaster Enterprise</h1>
            <p className="text-[10px] text-slate-500 font-bold tracking-wide uppercase">Automated Costing Engine</p>
          </div>
        </div>

        {/* Global Action Banner Info */}
        <div className="flex items-center gap-4">
          <div className="text-right hidden md:block">
            <span className="text-[10px] text-slate-400 block font-bold uppercase">Reporting Unit Base</span>
            <span className="text-xs font-semibold text-slate-700">{tenderInfo.baseCurrency} - International Ledger</span>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLockTerminal}
              className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3 py-1.5 rounded-lg border border-slate-200 transition cursor-pointer flex items-center gap-1.5"
              title="Lock costing workstation securely"
            >
              🔒 Lock Workspace
            </button>
            <span className="text-xs text-slate-600 bg-slate-100/80 hover:bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 font-bold block">
              Estimate: <span className="text-indigo-600 font-black">{formatCurrency(summary.totalProposalValueBase, tenderInfo.baseCurrency)}</span>
            </span>
            {summary.isExpired ? (
              <span className="text-[9px] bg-red-50 text-red-650 border border-red-200/50 px-2 py-1 rounded-md font-bold uppercase tracking-wider">
                Expired
              </span>
            ) : (
              <span className="text-[9px] bg-indigo-50 text-indigo-700 border border-indigo-100 px-2 py-1 rounded-md font-bold uppercase tracking-wider">
                Active Locked
              </span>
            )}
          </div>
        </div>
      </nav>

      {/* 2. Main Body Container with fluid responsive width */}
      <main className="flex-1 overflow-y-auto p-6 md:p-10 max-w-7xl w-full mx-auto space-y-6">
        
        {/* Realtime Bidding Headers and Stats */}
        <div className="space-y-4">
          
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Active Bidding Tender</p>
              <h2 className="text-lg font-black text-slate-800 tracking-tight mt-0.5">
                {tenderInfo.tenderNumber || "RFQ-PROSPECT-01"}: <span className="text-slate-600 font-semibold">{tenderInfo.title || "Untitled Project"}</span>
              </h2>
            </div>
            <button
              onClick={() => setShowSpecs(!showSpecs)}
              className="flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold px-3.5 py-2 rounded-lg border border-indigo-100 transition cursor-pointer"
            >
              <Settings className="h-4 w-4" />
              {showSpecs ? "Hide Tender Settings" : "Edit Tender Settings & Global Fees"}
            </button>
          </div>

          {/* Bid Author Profile & Kuwait Authority Sectors Selector */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
            {/* Left Box: Author Profile */}
            <div className="md:col-span-5 space-y-3.5 md:border-r border-slate-100 md:pr-5">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-3.5 bg-indigo-600 rounded-sm inline-block animate-pulse"></span>
                <h3 className="text-[11px] font-bold text-slate-850 uppercase tracking-wider">Estimator Identity / Author Profile</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 block">Name Indicator</label>
                  <input
                    type="text"
                    value={tenderInfo.authorName || ''}
                    onChange={(e) => setTenderInfo(prev => ({ ...prev, authorName: e.target.value }))}
                    placeholder="Prepared by author"
                    className="w-full bg-slate-50 border border-slate-200 text-xs font-semibold rounded-lg px-2.5 py-1.5 text-slate-850 focus:outline-hidden focus:bg-white focus:ring-1 focus:ring-indigo-300"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 block">Email Address</label>
                  <input
                    type="email"
                    value={tenderInfo.authorEmail || ''}
                    onChange={(e) => setTenderInfo(prev => ({ ...prev, authorEmail: e.target.value }))}
                    placeholder="vinuach@gmail.com"
                    className="w-full bg-slate-50 border border-slate-200 text-xs font-semibold rounded-lg px-2.5 py-1.5 text-slate-850 focus:outline-hidden focus:bg-white focus:ring-1 focus:ring-indigo-300"
                  />
                </div>
              </div>
            </div>

            {/* Right Box: Kuwait Sectors Selector */}
            <div className="md:col-span-7 flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-3.5 bg-emerald-600 rounded-sm inline-block"></span>
                  <h3 className="text-[11px] font-bold text-slate-850 uppercase tracking-wider">Kuwait Authority Sectors / Client Site</h3>
                </div>
                {tenderInfo.sector === 'PRIVATE' && (
                  <span className="text-[9px] text-indigo-700 bg-indigo-50 font-bold px-2 py-0.5 rounded uppercase leading-none border border-indigo-100">
                    Private Site Active
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['MOH', 'KU', 'KOC', 'MOI', 'MOD', 'PRIVATE'] as const).map((sec) => {
                  const isActive = tenderInfo.sector === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => handleSelectSector(sec)}
                      className={`text-xs font-black px-3 py-1.5 rounded-lg border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs scale-[1.02]'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-650'
                      }`}
                    >
                      {sec === 'PRIVATE' ? 'PRIVATE (SITE)' : sec}
                    </button>
                  );
                })}
              </div>

              {tenderInfo.sector === 'PRIVATE' && (
                <div className="mt-1 animate-fadeIn">
                  <span className="text-[9px] uppercase font-bold text-indigo-700 block mb-1">
                    Enter Name of the Private Site:
                  </span>
                  <input
                    type="text"
                    value={tenderInfo.siteName || ''}
                    onChange={(e) => handleSiteNameChange(e.target.value)}
                    placeholder="e.g. Al-Amiri Hospital Extension Site, Sabah Al-Salem Site"
                    className="w-full bg-indigo-50/30 border border-indigo-150 text-xs font-bold rounded-lg px-3 py-1.5 text-indigo-900 focus:outline-hidden focus:bg-white focus:ring-1 focus:ring-indigo-400 placeholder-indigo-300"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Tender Specifications / Global Logistics Pool setup */}
          <AnimatePresence>
            {showSpecs && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="mb-4">
                  <TenderMetadata 
                    info={tenderInfo}
                    onChange={setTenderInfo}
                    totalRawCostBase={summary.totalRawCostBase}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Integrated Financial Summary Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
            
            {/* 1. Tender Code Header Box */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Tender Number</span>
              <span className="text-sm font-extrabold text-slate-800 block mt-1 font-mono truncate">
                {tenderInfo.tenderNumber || "N/A"}
              </span>
              <span className="text-[10px] text-indigo-600 font-semibold block mt-1">Estimations Panel</span>
            </div>

            {/* 2. EX-WORKS Raw Total Cost */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Ex-Works Cost</span>
              <span className="text-sm font-extrabold text-slate-900 block mt-1 font-mono">
                {formatCurrency(summary.totalRawCostBase, tenderInfo.baseCurrency)}
              </span>
              <span className="text-[9px] text-slate-450 block mt-0.5">{items.length} line items</span>
            </div>

            {/* 3. Consolidated All-In Shipping */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Shipping</span>
              <span className="text-sm font-extrabold text-slate-900 block mt-1 font-mono text-purple-650">
                {formatCurrency(summary.totalShippingCostBase, tenderInfo.baseCurrency)}
              </span>
              <span className="text-[9px] text-purple-600 font-bold block mt-0.5">
                {summary.totalRawCostBase > 0 
                  ? ((summary.totalShippingCostBase / summary.totalRawCostBase) * 100).toFixed(1)
                  : "0.0"}% of cost
              </span>
            </div>

            {/* 4. Consolidated All-In Clearance Custom Duty */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Clearance</span>
              <span className="text-sm font-extrabold text-slate-900 block mt-1 font-mono text-indigo-650">
                {formatCurrency(summary.totalClearanceCostBase, tenderInfo.baseCurrency)}
              </span>
              <span className="text-[9px] text-indigo-600 font-bold block mt-0.5">
                {summary.totalRawCostBase > 0 
                  ? ((summary.totalClearanceCostBase / summary.totalRawCostBase) * 100).toFixed(1)
                  : "0.0"}% of cost
              </span>
            </div>

            {/* 5. Expected Bidding Net Profit Margin */}
            <div className="p-4 rounded-xl border border-emerald-150 bg-emerald-50/20 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Est Net Profit</span>
              <span className="text-sm font-black text-emerald-700 block mt-1 font-mono">
                {formatCurrency(summary.expectedProfitBase, tenderInfo.baseCurrency)}
              </span>
              <span className="text-[9px] text-emerald-600 font-bold block mt-0.5">
                Markup Eff: {summary.overallMarkupPercent.toFixed(1)}%
              </span>
            </div>

            {/* 6. Total Selling Bid Proposal Value */}
            <div className="p-4 rounded-xl border border-indigo-150 bg-indigo-50/20 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Selling Price</span>
              <span className="text-sm font-black text-indigo-700 block mt-1 font-mono">
                {formatCurrency(summary.totalProposalValueBase, tenderInfo.baseCurrency)}
              </span>
              <span className="text-[9px] text-indigo-500 font-bold block mt-0.5">Proposal Selling Value</span>
            </div>

          </div>

        </div>

        {/* Hero Excel Grid Component */}
        <div className="bg-white rounded-2xl border border-slate-250 p-1 md:p-2 shadow-xs">
          <CostingGrid 
            items={items}
            calculatedItems={calculatedItems}
            tenderInfo={tenderInfo}
            customRates={customRates}
            onUpdateRates={setCustomRates}
            onUpdateItems={setItems}
          />
        </div>

      </main>

      {/* Bottom Tool Dock */}
      <footer className="h-12 bg-slate-900 text-white flex items-center justify-between px-8 text-[11px] font-medium shrink-0">
        <div className="flex items-center space-x-6">
          <span className="flex items-center">
            <span className="w-2 h-2 bg-emerald-500 rounded-full mr-2"></span> 
            System Online
          </span>
          <span className="text-slate-500 hidden sm:inline">Last calculation: {new Date().toISOString().replace('T', ' ').split('.')[0]} GMT</span>
        </div>
        <div className="flex items-center space-x-4 uppercase tracking-tight">
          <span className="text-slate-500">Reporting: </span>
          <span className="hover:text-indigo-400 cursor-pointer transition-colors">Consolidated Financials</span>
          <span className="text-slate-700">|</span>
          <span className="hover:text-indigo-400 cursor-pointer transition-colors">User: Enterprise_Admin</span>
        </div>
      </footer>

    </div>
  );
}
