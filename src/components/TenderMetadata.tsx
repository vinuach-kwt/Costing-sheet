import React from 'react';
import { TenderInfo, CurrencyCode } from '../types';
import { 
  getSavedCurrencies, 
  saveCurrencies, 
  PRESET_CURRENCY_OPTIONS, 
  SavedCurrency, 
  CURRENCIES, 
  formatCurrency 
} from '../data/currencies';
import { FileText, Calendar, DollarSign, Settings, Info, ArrowUp, ArrowDown, Trash2, Plus, Coins, Globe } from 'lucide-react';

interface TenderMetadataProps {
  info: TenderInfo;
  onChange: (info: TenderInfo) => void;
  totalRawCostBase?: number;
}

export const TenderMetadata: React.FC<TenderMetadataProps> = ({ info, onChange, totalRawCostBase = 0 }) => {
  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    onChange({
      ...info,
      [name]: value
    });
  };

  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    onChange({
      ...info,
      [name]: Math.max(0, parseFloat(value) || 0)
    });
  };

  // Set logistical option state changes
  const handleLogisticalTypeChange = (field: 'globalShippingType' | 'globalClearanceType', val: 'value' | 'percentage') => {
    onChange({
      ...info,
      [field]: val
    });
  };

  const handleLogisticalValChange = (field: 'globalShippingValue' | 'globalClearanceValue', val: number) => {
    const oldField = field === 'globalShippingValue' ? 'globalShippingFee' : 'globalClearanceFee';
    onChange({
      ...info,
      [field]: val,
      [oldField]: val // sync back to support legacy grid systems if any
    });
  };

  const handleQuickDate = (days: number) => {
    const future = new Date();
    future.setDate(future.getDate() + days);
    onChange({
      ...info,
      expiryDate: future.toISOString().split('T')[0]
    });
  };

  // Dynamic currencies list state loaded from client storage
  const [currenciesList, setCurrenciesList] = React.useState<SavedCurrency[]>(() => getSavedCurrencies());
  const [newCode, setNewCode] = React.useState('');
  const [newSymbol, setNewSymbol] = React.useState('');
  const [newName, setNewName] = React.useState('');
  const [newRateUSD, setNewRateUSD] = React.useState<number>(1.0);
  const [creationError, setCreationError] = React.useState('');

  React.useEffect(() => {
    const syncCurrencies = () => {
      setCurrenciesList(getSavedCurrencies());
    };
    window.addEventListener('tender_currencies_changed', syncCurrencies);
    return () => {
      window.removeEventListener('tender_currencies_changed', syncCurrencies);
    };
  }, []);

  const handleAddPreset = (opt: SavedCurrency) => {
    const list = [...currenciesList, opt];
    setCurrenciesList(list);
    saveCurrencies(list);
  };

  const handleDeleteCurrency = (code: string) => {
    if (code === info.baseCurrency) return; // safety check
    const list = currenciesList.filter(c => c.code !== code);
    setCurrenciesList(list);
    saveCurrencies(list);
  };

  const handleReorderCurrency = (idx: number, direction: 'up' | 'down') => {
    const nextIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (nextIdx < 0 || nextIdx >= currenciesList.length) return;
    const list = [...currenciesList];
    const temp = list[idx];
    list[idx] = list[nextIdx];
    list[nextIdx] = temp;
    setCurrenciesList(list);
    saveCurrencies(list);
  };

  const handleCreateCustomCurrency = () => {
    setCreationError('');
    if (!newCode.trim()) {
      setCreationError('Currency code is required (e.g. CAD)');
      return;
    }
    const cleanCode = newCode.trim().toUpperCase();
    if (currenciesList.some(c => c.code === cleanCode)) {
      setCreationError(`Currency code ${cleanCode} is already defined.`);
      return;
    }
    if (!newSymbol.trim()) {
      setCreationError('Currency symbol is required (e.g. C$)');
      return;
    }
    if (!newName.trim()) {
      setCreationError('Display name is required (e.g. Canadian Dollar)');
      return;
    }
    if (newRateUSD <= 0) {
      setCreationError('RateToBaseUSD must be greater than zero.');
      return;
    }

    const item: SavedCurrency = {
      code: cleanCode,
      name: newName.trim(),
      symbol: newSymbol.trim(),
      rateToBaseUSD: newRateUSD
    };

    const list = [...currenciesList, item];
    setCurrenciesList(list);
    saveCurrencies(list);

    // Reset fields
    setNewCode('');
    setNewName('');
    setNewSymbol('');
    setNewRateUSD(1.0);
  };

  // Supported Currencies list using reactive local list state
  const activeCurrencies = currenciesList.map(c => c.code);

  // Math helper for KWD conversions
  // Multiplier to convert KWD to Base (Base / RateToBase = KWD)
  const lookupRates = CURRENCIES[info.baseCurrency] || [];
  const kwdRateObj = lookupRates.find(r => r.code === 'KWD');
  const kwdRateToBase = kwdRateObj ? kwdRateObj.rateToBase : 3.25; // default 3.25 USD per KWD

  const convertBaseToKwd = (baseValue: number): number => {
    return baseValue / kwdRateToBase;
  };

  // Compute live absolute values
  const shipType = info.globalShippingType || 'value';
  const shipInputVal = info.globalShippingValue !== undefined ? info.globalShippingValue : info.globalShippingFee;
  const computedShippingBase = shipType === 'percentage' 
    ? (shipInputVal / 100) * totalRawCostBase 
    : shipInputVal;
  const computedShippingKwd = convertBaseToKwd(computedShippingBase);

  const clearType = info.globalClearanceType || 'value';
  const clearInputVal = info.globalClearanceValue !== undefined ? info.globalClearanceValue : info.globalClearanceFee;
  const computedClearanceBase = clearType === 'percentage' 
    ? (clearInputVal / 100) * totalRawCostBase 
    : clearInputVal;
  const computedClearanceKwd = convertBaseToKwd(computedClearanceBase);

  return (
    <div className="bg-white p-6 rounded-xl border border-slate-150 shadow-xs space-y-6">
      
      <div className="border-b border-slate-100 pb-4">
        <h3 className="text-base font-bold text-slate-850 tracking-tight flex items-center gap-2">
          <FileText className="h-5 w-5 text-indigo-600" />
          Tender / RFQ Project Specifications
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Set base bidding identifiers, dynamic deadlines, and import logistics parameters.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        
        {/* Tender Number */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
            Tender Registration No.
          </label>
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-slate-400 text-xs font-mono font-bold leading-none">#</span>
            <input
              type="text"
              name="tenderNumber"
              value={info.tenderNumber}
              onChange={handleTextChange}
              placeholder="e.g. TND-2026-X49"
              className="w-full bg-slate-50/50 hover:bg-slate-100/50 focus:bg-white text-sm text-slate-800 font-medium pl-8 pr-4 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>

        {/* Tender Title / Client */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Tender Title / Client Name
          </label>
          <input
            type="text"
            name="title"
            value={info.title}
            onChange={handleTextChange}
            placeholder="e.g. Ministry of IT - Server Procurement"
            className="w-full bg-slate-50/50 hover:bg-slate-100/50 focus:bg-white text-sm text-slate-800 font-medium px-4 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {/* Base Currency Selection */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
            Consolidated Base Currency
            <Info className="h-3 w-3 text-slate-400 cursor-help" title="All international currencies are automatically converted into this setting for consolidated reporting." />
          </label>
          <select
            name="baseCurrency"
            value={info.baseCurrency}
            onChange={handleTextChange}
            className="w-full bg-slate-50/50 hover:bg-slate-100/50 focus:bg-white text-sm text-slate-850 font-semibold px-3 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            {activeCurrencies.map(code => (
              <option key={code} value={code}>
                {code} ({CURRENCIES[code]?.[0]?.symbol || '$'})
              </option>
            ))}
          </select>
        </div>

        {/* Expiry Date */}
        <div className="space-y-1.5 md:col-span-1">
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
            Tender Submission Deadline
          </label>
          <div className="relative">
            <Calendar className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="date"
              name="expiryDate"
              value={info.expiryDate}
              onChange={handleTextChange}
              className="w-full bg-slate-50/50 hover:bg-slate-100/50 focus:bg-white text-sm text-slate-800 font-medium pl-10 pr-4 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <div className="flex gap-1.5 mt-1.5">
            <button
              onClick={() => handleQuickDate(7)}
              className="text-[10px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded transition cursor-pointer"
            >
              +7 Days
            </button>
            <button
              onClick={() => handleQuickDate(30)}
              className="text-[10px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded transition cursor-pointer"
            >
              +30 Days
            </button>
            <button
              onClick={() => handleQuickDate(90)}
              className="text-[10px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded transition cursor-pointer"
            >
              +90 Days
            </button>
          </div>
        </div>

        {/* Authority / Issuer */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Issuing Authority
          </label>
          <input
            type="text"
            name="authority"
            value={info.authority}
            onChange={handleTextChange}
            placeholder="e.g. Government ICT Board"
            className="w-full bg-slate-50/50 hover:bg-slate-100/50 focus:bg-white text-sm text-slate-800 font-medium px-4 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {/* Prepared By Name */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Prepared By (Author)
          </label>
          <input
            type="text"
            name="authorName"
            value={info.authorName || ''}
            onChange={handleTextChange}
            placeholder="Author / Estimator Name"
            className="w-full bg-slate-50/50 hover:bg-slate-100/50 focus:bg-white text-sm text-slate-800 font-medium px-4 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {/* Author Email ID */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Author Email ID
          </label>
          <input
            type="email"
            name="authorEmail"
            value={info.authorEmail || ''}
            onChange={handleTextChange}
            placeholder="vinuach@gmail.com"
            className="w-full bg-slate-50/50 hover:bg-slate-100/50 focus:bg-white text-sm text-slate-800 font-medium px-4 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {/* Local Folder Path Input */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span>Local Target Backup Directory</span>
            <span className="text-[9px] bg-indigo-100 text-indigo-700 font-black px-1.5 py-0.5 rounded leading-none">ACTIVE ROOT</span>
          </label>
          <div className="relative">
            <input
              type="text"
              name="localSavePath"
              value={info.localSavePath || ''}
              onChange={handleTextChange}
              placeholder="e.g. C:/Estimations/Kuwait_Tenders/Drafts/"
              className="w-full bg-slate-50/50 hover:bg-slate-100/50 focus:bg-white text-xs font-mono font-bold text-slate-800 px-4 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
            <button
              type="button"
              onClick={() => {
                const dummyPath = window.prompt(
                  "Choose/Type raw local folder target backup directory:", 
                  info.localSavePath || "C:/Bids_History/Kuwait/"
                );
                if (dummyPath !== null) {
                  const fakeEvent = {
                    target: { name: 'localSavePath', value: dummyPath }
                  } as any;
                  handleTextChange(fakeEvent);
                }
              }}
              className="absolute right-2 top-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black px-2.5 py-1 rounded bg-slate-800 transition cursor-pointer"
            >
              Select Folder
            </button>
          </div>
          <p className="text-[10px] text-slate-450 leading-tight">Configured directory address for saving backup logs & sheets.</p>
        </div>

        {/* Custom Security Password Setting */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Custom Security Passcode
          </label>
          <input
            type="text"
            name="securePassword"
            value={info.securePassword || 'admin'}
            onChange={(e) => {
              handleTextChange(e);
              localStorage.setItem('tender_secure_password', e.target.value);
            }}
            placeholder="Set custom lock screen password"
            className="w-full bg-slate-50/50 hover:bg-slate-100/50 focus:bg-white text-xs font-mono font-bold text-indigo-700 px-4 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
          <p className="text-[10px] text-slate-450 leading-tight">Change password protecting your bid workbook sheets. Defaults to <span className="font-bold">admin</span>.</p>
        </div>

      </div>

      {/* Logistics & Clearance Fees Allocations */}
      <div className="bg-slate-50/50 rounded-xl p-5 border border-slate-150 space-y-4">
        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-widest flex items-center gap-2">
          <Settings className="h-4 w-4 text-slate-500" />
          Global Logistical Cost Allocation
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">

          {/* Shipping Fee Allocation Choice */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-500">
              Shipping Allocation Policy
            </label>
            <select
              name="shippingAllocation"
              value={info.shippingAllocation}
              onChange={handleTextChange}
              className="w-full bg-white text-xs text-slate-800 font-semibold px-3 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 cursor-pointer"
            >
              <option value="global_percentage">Global Allocated % of Value</option>
              <option value="global_flat_equal">Global Divided Equally</option>
              <option value="per_item">Row-specific (Custom input flat)</option>
              <option value="item_percentage">Row-specific % Rate (of Cost)</option>
            </select>
          </div>

          {/* Custom Type Configurator dropdown for Shipping mode details */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-500">Shipping Value Type</label>
            <select
              value={shipType}
              onChange={e => handleLogisticalTypeChange('globalShippingType', e.target.value as any)}
              disabled={info.shippingAllocation === 'per_item' || info.shippingAllocation === 'item_percentage'}
              className="w-full bg-white text-xs text-slate-800 font-semibold px-3 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 cursor-pointer disabled:bg-slate-100 disabled:text-slate-450"
            >
              <option value="value">Fixed Currency Value</option>
              <option value="percentage">% Percentage of Raw Bids</option>
            </select>
          </div>

          {/* New Global Shipping Config Input */}
          <div className="space-y-1.5 col-span-2">
            <label className={`text-xs font-bold flex items-center justify-between ${(info.shippingAllocation === 'per_item' || info.shippingAllocation === 'item_percentage') ? 'text-slate-400' : 'text-slate-500'}`}>
              <span>Global Fee Level Input</span>
              {shipType === 'percentage' && (
                <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded leading-none uppercase">Rate Input ( % )</span>
              )}
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold leading-none">
                {shipType === 'percentage' ? '%' : (CURRENCIES[info.baseCurrency]?.[0]?.symbol || '$')}
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={shipInputVal}
                onChange={e => handleLogisticalValChange('globalShippingValue', Math.max(0, parseFloat(e.target.value) || 0))}
                disabled={info.shippingAllocation === 'per_item' || info.shippingAllocation === 'item_percentage'}
                className="w-full bg-white disabled:bg-slate-100 disabled:text-slate-450 text-xs font-bold pl-8 pr-4 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 shadow-3xs"
              />
            </div>
            {shipType === 'percentage' && (info.shippingAllocation !== 'per_item' && info.shippingAllocation !== 'item_percentage') && (
              <div className="text-[10px] text-indigo-850 font-semibold bg-indigo-50 rounded-lg p-2 mt-1 space-y-0.5 border border-indigo-120/40 font-sans">
                <div className="flex justify-between">
                  <span>Calculated Raw Base Cost:</span>
                  <span className="font-mono font-bold">{formatCurrency(totalRawCostBase, info.baseCurrency)}</span>
                </div>
                <div className="flex justify-between text-indigo-700 font-bold">
                  <span>Shipping Value (Converted KWD):</span>
                  <span className="font-mono text-xs font-black bg-white px-1.5 py-0.5 border border-indigo-100 rounded text-indigo-800">
                    {formatCurrency(computedShippingKwd, 'KWD')}
                  </span>
                </div>
                <div className="text-[9px] text-slate-450 text-right mt-1">
                  equivalent base value: {formatCurrency(computedShippingBase, info.baseCurrency)}
                </div>
              </div>
            )}
          </div>

          <hr className="col-span-1 md:col-span-2 lg:col-span-4 border-slate-200/50 my-1" />

          {/* Clearance Fee Allocation Choice */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-500">
              Clearance & Customs Policy
            </label>
            <select
              name="clearanceAllocation"
              value={info.clearanceAllocation}
              onChange={handleTextChange}
              className="w-full bg-white text-xs text-slate-800 font-semibold px-3 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 cursor-pointer"
            >
              <option value="global_percentage">Global Allocated % of Value</option>
              <option value="global_flat_equal">Global Divided Equally</option>
              <option value="per_item">Row-specific (Custom input flat)</option>
              <option value="item_percentage">Row-specific % Rate (of Cost)</option>
            </select>
          </div>

          {/* Clearance Type Option Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-500">Clearance Value Type</label>
            <select
              value={clearType}
              onChange={e => handleLogisticalTypeChange('globalClearanceType', e.target.value as any)}
              disabled={info.clearanceAllocation === 'per_item' || info.clearanceAllocation === 'item_percentage'}
              className="w-full bg-white text-xs text-slate-800 font-semibold px-3 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 cursor-pointer disabled:bg-slate-100 disabled:text-slate-450"
            >
              <option value="value">Fixed Currency Value</option>
              <option value="percentage">% Percentage of Raw Bids</option>
            </select>
          </div>

          {/* Clearance Value level input */}
          <div className="space-y-1.5 col-span-2">
            <label className={`text-xs font-bold flex items-center justify-between ${(info.clearanceAllocation === 'per_item' || info.clearanceAllocation === 'item_percentage') ? 'text-slate-400' : 'text-slate-500'}`}>
              <span>Global Fee Level Input</span>
              {clearType === 'percentage' && (
                <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded leading-none uppercase">Rate Input ( % )</span>
              )}
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold leading-none">
                {clearType === 'percentage' ? '%' : (CURRENCIES[info.baseCurrency]?.[0]?.symbol || '$')}
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={clearInputVal}
                onChange={e => handleLogisticalValChange('globalClearanceValue', Math.max(0, parseFloat(e.target.value) || 0))}
                disabled={info.clearanceAllocation === 'per_item' || info.clearanceAllocation === 'item_percentage'}
                className="w-full bg-white disabled:bg-slate-100 disabled:text-slate-450 text-xs font-bold pl-8 pr-4 py-2 border border-slate-200 rounded-xl transition duration-150 focus:outline-hidden focus:border-indigo-500 shadow-3xs"
              />
            </div>
            {clearType === 'percentage' && (info.clearanceAllocation !== 'per_item' && info.clearanceAllocation !== 'item_percentage') && (
              <div className="text-[10px] text-indigo-850 font-semibold bg-indigo-50 rounded-lg p-2 mt-1 space-y-0.5 border border-indigo-120/40 font-sans">
                <div className="flex justify-between">
                  <span>Calculated Raw Base Cost:</span>
                  <span className="font-mono font-bold">{formatCurrency(totalRawCostBase, info.baseCurrency)}</span>
                </div>
                <div className="flex justify-between text-indigo-700 font-bold">
                  <span>Clearance Value (Converted KWD):</span>
                  <span className="font-mono text-xs font-black bg-white px-1.5 py-0.5 border border-indigo-100 rounded text-indigo-800">
                    {formatCurrency(computedClearanceKwd, 'KWD')}
                  </span>
                </div>
                <div className="text-[9px] text-slate-450 text-right mt-1">
                  equivalent base value: {formatCurrency(computedClearanceBase, info.baseCurrency)}
                </div>
              </div>
            )}
          </div>

        </div>
      </div>

      {/* 4. Currencies Selection & Management Panel */}
      <div className="border-t border-slate-100 pt-6 mt-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
          <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Coins className="h-4 w-4 text-indigo-650" />
            Currencies Selection & Exchange Rates Panel
          </h4>
          <span className="text-[10px] bg-indigo-50 text-indigo-700 font-bold px-2.5 py-0.5 rounded-lg uppercase">
            Active: {currenciesList.length} Units
          </span>
        </div>

        <p className="text-xs text-slate-500 mb-4">
          Configure, delete, or reorder the list of foreign source currencies available across your bidding sheets. All rates are defined as <strong>1 Unit of Currency = X USD</strong>.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: List and Reorder (8 Cols) */}
          <div className="lg:col-span-8 flex flex-col gap-2">
            <div className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-500 font-bold">
                    <th className="p-3 w-16">Priority</th>
                    <th className="p-3 w-28">Code / Symbol</th>
                    <th className="p-3">Currency Name</th>
                    <th className="p-3 w-40">Value (USD)</th>
                    <th className="p-3 text-right w-24">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-150">
                  {currenciesList.map((c, idx) => {
                    const isBase = info.baseCurrency === c.code;
                    return (
                      <tr 
                        key={c.code} 
                        className={`hover:bg-white transition ${isBase ? 'bg-indigo-50/15 font-semibold' : ''}`}
                      >
                        <td className="p-3 flex items-center gap-1 font-mono text-slate-400">
                          {idx + 1}
                          <div className="flex flex-col ml-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleReorderCurrency(idx, 'up')}
                              className="text-slate-400 hover:text-indigo-600 disabled:opacity-30 cursor-pointer"
                              title="Move Up"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === currenciesList.length - 1}
                              onClick={() => handleReorderCurrency(idx, 'down')}
                              className="text-slate-400 hover:text-indigo-600 disabled:opacity-30 cursor-pointer"
                              title="Move Down"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                        <td className="p-3">
                          <span className="font-sans font-black bg-slate-200/60 text-slate-850 px-2 py-0.5 rounded text-[11px] mr-1.5 border border-slate-300/40">
                            {c.code}
                          </span>
                          <span className="text-indigo-600 font-bold">{c.symbol}</span>
                        </td>
                        <td className="p-3 text-slate-650">{c.name}</td>
                        <td className="p-3 font-mono font-bold text-slate-800">
                          {c.code === 'USD' ? (
                            <span>1.000 <span className="text-[10px] text-slate-400 font-sans font-normal">(Base USD Benchmark)</span></span>
                          ) : (
                            <span>{c.rateToBaseUSD.toFixed(4)} <span className="text-[10px] text-slate-450 font-sans font-normal">USD</span></span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            {isBase && (
                              <span className="text-[9px] bg-indigo-100 text-indigo-700 font-bold px-1.5 py-0.5 rounded leading-none flex items-center self-center h-5">
                                Base
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={isBase}
                              onClick={() => handleDeleteCurrency(c.code)}
                              className={`p-1.5 rounded-lg border text-red-650 border-red-100 bg-red-50 hover:bg-red-105 transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed`}
                              title={isBase ? "Cannot delete the project's selected reporting base currency!" : "Delete Currency"}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Column: Custom Creator Form (4 Cols) */}
          <div className="lg:col-span-4 space-y-4">
            {/* Quick Add Presets selector card */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 shadow-3xs">
              <h5 className="text-xs font-bold text-slate-650 flex items-center gap-1.5 uppercase tracking-wide">
                <Globe className="w-3.5 h-3.5 text-indigo-600" />
                Quick Preset Launcher
              </h5>
              <p className="text-[10px] text-slate-500">Pick standard presets from geopolitical bidding markets:</p>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_CURRENCY_OPTIONS.filter(opt => !currenciesList.some(c => c.code === opt.code)).map(opt => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => handleAddPreset(opt)}
                    className="text-[10px] bg-white hover:bg-indigo-600 hover:text-white text-slate-705 font-black px-2 py-1 rounded-md border border-slate-200 shadow-3xs cursor-pointer transition flex items-center gap-1"
                  >
                    <span>+</span> {opt.code} ({opt.symbol})
                  </button>
                ))}
                {PRESET_CURRENCY_OPTIONS.filter(opt => !currenciesList.some(c => c.code === opt.code)).length === 0 && (
                  <p className="text-[10px] text-emerald-600 italic">All presets have been activated!</p>
                )}
              </div>
            </div>

            {/* Custom Manual Register Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5 shadow-2xs">
              <h5 className="text-xs font-black text-indigo-700 flex items-center gap-1.5 uppercase tracking-wide">
                <Plus className="w-4 h-4 text-emerald-500" />
                Add Custom Currency Unit
              </h5>
              
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-450 block">Code (ISO)</label>
                  <input
                    type="text"
                    placeholder="e.g. CAD"
                    value={newCode}
                    onChange={e => setNewCode(e.target.value.toUpperCase().slice(0, 4))}
                    className="w-full bg-slate-50 border border-slate-200 text-xs font-black rounded-lg px-2.5 py-1.5 uppercase text-slate-800 focus:bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-450 block">Symbol</label>
                  <input
                    type="text"
                    placeholder="e.g. C$"
                    value={newSymbol}
                    onChange={e => setNewSymbol(e.target.value.slice(0, 4))}
                    className="w-full bg-slate-50 border border-slate-200 text-xs font-semibold rounded-lg px-2.5 py-1.5 text-slate-800 focus:bg-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[9px] uppercase font-bold text-slate-450 block">Full Display Name</label>
                <input
                  type="text"
                  placeholder="e.g. Canadian Dollar"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-xs font-semibold rounded-lg px-2.5 py-1.5 text-slate-800 focus:bg-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[9px] uppercase font-bold text-slate-450 inline-flex items-center gap-1">
                  <span>USD Value (1 Unit = X USD)</span>
                  <Info className="w-3 h-3 text-indigo-500 cursor-help" title="Enter the value of one unit of this currency in US Dollars. E.g., for Euro enter 1.09. For Yen enter 0.0064." />
                </label>
                <input
                  type="number"
                  step="0.00001"
                  min="0.00001"
                  placeholder="e.g. 0.73"
                  value={newRateUSD || ''}
                  onChange={e => setNewRateUSD(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full bg-slate-50 border border-slate-200 text-xs font-mono font-bold rounded-lg px-2.5 py-1.5 text-slate-800 focus:bg-white"
                />
              </div>

              {creationError && (
                <p className="text-[10px] text-red-600 bg-red-50 border border-red-100 p-1.5 rounded">{creationError}</p>
              )}

              <button
                type="button"
                onClick={handleCreateCustomCurrency}
                className="w-full bg-indigo-650 hover:bg-slate-900 hover:text-white text-white font-bold text-xs py-2 px-3 rounded-lg shadow-3xs cursor-pointer transition flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add & Save Currency Unit
              </button>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
};
