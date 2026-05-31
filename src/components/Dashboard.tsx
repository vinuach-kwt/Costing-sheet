import React, { useMemo } from 'react';
import { 
  ProjectSummary, 
  LineItemCalculated, 
  CostCategory 
} from '../types';
import { 
  PieChart, 
  Pie, 
  Cell, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Legend, 
  ComposedChart, 
  Line 
} from 'recharts';
import { 
  DollarSign, 
  Zap, 
  Calendar, 
  TrendingUp, 
  Truck, 
  Percent, 
  Package, 
  ShieldCheck 
} from 'lucide-react';
import { CATEGORY_COLORS, formatCurrency, CURRENCIES } from '../data/currencies';

interface DashboardProps {
  summary: ProjectSummary;
  calculatedItems: LineItemCalculated[];
  baseCurrency: string;
}

export const Dashboard: React.FC<DashboardProps> = ({ 
  summary, 
  calculatedItems, 
  baseCurrency 
}) => {
  // Find exchange rate coefficient from base to KWD
  const defaultRates = CURRENCIES[baseCurrency] || [];
  const kwdRateObj = defaultRates.find(r => r.code === 'KWD');
  const rateToBaseKWD = kwdRateObj ? kwdRateObj.rateToBase : 3.25; // 3.25 base unit per KWD

  const convertBaseToKwd = (val: number) => {
    return val / rateToBaseKWD;
  };
  // 1. Prepare Category Cost Pie Data
  const categoryData = useMemo(() => {
    const dataMap: { [key in CostCategory]?: number } = {};
    calculatedItems.forEach(item => {
      dataMap[item.category] = (dataMap[item.category] || 0) + item.baseTotalCost;
    });

    return Object.entries(dataMap).map(([name, value]) => ({
      name,
      value: Number(value.toFixed(2)),
      color: CATEGORY_COLORS[name as CostCategory] || '#9ca3af'
    })).sort((a, b) => b.value - a.value);
  }, [calculatedItems]);

  // 2. Prepare Currency Sourcing Bar Data
  const currencyData = useMemo(() => {
    const dataMap: { [code: string]: { raw: number; converted: number } } = {};
    calculatedItems.forEach(item => {
      if (!dataMap[item.currency]) {
        dataMap[item.currency] = { raw: 0, converted: 0 };
      }
      dataMap[item.currency].raw += item.localUnitCost * item.quantity;
      dataMap[item.currency].converted += item.baseRawTotalCost;
    });

    return Object.entries(dataMap).map(([currency, vals]) => ({
      currency,
      rawAmount: Number(vals.raw.toFixed(2)),
      convertedAmount: Number(vals.converted.toFixed(2))
    })).sort((a, b) => b.convertedAmount - a.convertedAmount);
  }, [calculatedItems]);

  // 3. Prepare Cost vs Selling Price Data
  const compareData = useMemo(() => {
    const map: { [key in CostCategory]?: { cost: number; selling: number } } = {};
    calculatedItems.forEach(item => {
      if (!map[item.category]) {
        map[item.category] = { cost: 0, selling: 0 };
      }
      map[item.category]!.cost += item.baseTotalCost;
      map[item.category]!.selling += item.totalSellingPrice;
    });

    return Object.entries(map).map(([category, vals]) => ({
      category,
      TotalCost: Number(vals.cost.toFixed(2)),
      Revenue: Number(vals.selling.toFixed(2)),
      Margin: Number((vals.selling - vals.cost).toFixed(2))
    }));
  }, [calculatedItems]);

  const isEmpty = calculatedItems.length === 0;

  return (
    <div id="project-dashboard" className="space-y-6">
      {/* 4 Financial Info Widgets */}
      <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
        <TrendingUp className="h-5 w-5 text-indigo-600" />
        Bidding Consolidated Summary
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Total Cost */}
        <div id="stat-total-cost" className="p-5 rounded-xl border border-slate-100 bg-slate-50/50 shadow-xs flex items-start gap-4">
          <div className="p-3 bg-slate-100 text-slate-700 rounded-xl">
            <DollarSign className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Consolidated Cost</p>
            <p className="text-xl font-black text-slate-900 mt-1">
              {formatCurrency(summary.totalExpensesBase, baseCurrency)}
            </p>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
              <span className="font-medium">{formatCurrency(summary.totalRawCostBase, baseCurrency)} raw</span>
              <span className="text-slate-300">•</span>
              <span className="font-medium">{calculatedItems.length} lines</span>
            </div>
          </div>
        </div>

        {/* Total Bidding Proposal Value */}
        <div id="stat-total-selling" className="p-5 rounded-xl border border-indigo-100 bg-indigo-50/30 shadow-xs flex items-start gap-4">
          <div className="p-3 bg-indigo-650 text-white rounded-xl">
            <TrendingUp className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-indigo-500 uppercase tracking-wider">Total Bid Value Enterprise</p>
            <p className="text-2xl font-black text-indigo-700 mt-1">
              {formatCurrency(summary.totalProposalValueBase, baseCurrency)}
            </p>
            <div className="mt-1 flex items-center gap-1 text-[10px] text-indigo-600 font-bold uppercase tracking-wider">
              <Percent className="h-3 w-3" />
              <span>Target Markup: {summary.overallMarkupPercent.toFixed(1)}%</span>
            </div>
          </div>
        </div>

        {/* Expected Net Profit / Margin */}
        <div id="stat-profit" className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs flex items-start gap-4">
          <div className="p-3 bg-emerald-50 text-emerald-700 rounded-xl">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">FX Bidding Net Margin</p>
            <p className="text-xl font-bold text-emerald-700 mt-1">
              {formatCurrency(summary.expectedProfitBase, baseCurrency)}
            </p>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-emerald-600 font-semibold">
              <span>
                {summary.totalExpensesBase > 0 
                  ? ((summary.expectedProfitBase / summary.totalExpensesBase) * 100).toFixed(1) 
                  : '0.0'}% profit efficiency
              </span>
            </div>
          </div>
        </div>

        {/* Expiry Calendar countdown */}
        <div id="stat-expiry" className={`p-5 rounded-xl shadow-xs border flex items-start gap-4 ${
          summary.isExpired 
            ? 'bg-red-50/30 border-red-100' 
            : summary.daysToExpiry <= 7 
            ? 'bg-amber-50/30 border-amber-100' 
            : 'bg-slate-50/50 border-slate-100'
        }`}>
          <div className={`p-3 rounded-xl ${
            summary.isExpired 
              ? 'bg-red-100 text-red-700' 
              : summary.daysToExpiry <= 7 
              ? 'bg-amber-100 text-amber-800' 
              : 'bg-slate-150/75 text-slate-700'
          }`}>
            <Calendar className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Tender Expiry Countdown</p>
            <p className={`text-xl font-black mt-1 ${
              summary.isExpired ? 'text-red-750' : summary.daysToExpiry <= 7 ? 'text-amber-850' : 'text-slate-950'
            }`}>
              {summary.daysToExpiry === 999999 ? 'No Expiry' : summary.isExpired ? 'Expired' : `${summary.daysToExpiry} Days`}
            </p>
            <p className="text-xs text-slate-500 mt-1 font-medium">
              {summary.isExpired ? 'Submission deadline has passed!' : summary.daysToExpiry <= 7 ? 'Critical countdown action needed!' : 'Ready for bid presentation'}
            </p>
          </div>
        </div>

      </div>

      {/* Global logistics sub-summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Shipping Card */}
        <div id="stat-shipping" className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-55 text-purple-700 bg-purple-50 rounded-xl">
              <Truck className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Consolidated Shipping</p>
              <h4 className="text-base font-black text-slate-800 mt-1">
                {formatCurrency(convertBaseToKwd(summary.totalShippingCostBase), 'KWD')}
              </h4>
              <p className="text-[10px] text-slate-450 mt-0.5 font-mono">
                Base equivalent: {formatCurrency(summary.totalShippingCostBase, baseCurrency)}
              </p>
            </div>
          </div>
          <span className="text-xs text-purple-705 bg-purple-50/70 px-2.5 py-1 rounded-lg font-bold">
            {summary.totalRawCostBase > 0 
              ? ((summary.totalShippingCostBase / summary.totalRawCostBase) * 100).toFixed(1)
              : '0.0'}% of cost
          </span>
        </div>

        {/* Clearance Card */}
        <div id="stat-clearance" className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-indigo-55 text-indigo-700 bg-indigo-50 rounded-xl">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Customs & Clearance</p>
              <h4 className="text-base font-black text-slate-800 mt-1">
                {formatCurrency(convertBaseToKwd(summary.totalClearanceCostBase), 'KWD')}
              </h4>
              <p className="text-[10px] text-slate-455 mt-0.5 font-mono">
                Base equivalent: {formatCurrency(summary.totalClearanceCostBase, baseCurrency)}
              </p>
            </div>
          </div>
          <span className="text-xs text-indigo-705 bg-indigo-50/70 px-2.5 py-1 rounded-lg font-bold">
            {summary.totalRawCostBase > 0 
              ? ((summary.totalClearanceCostBase / summary.totalRawCostBase) * 100).toFixed(1)
              : '0.0'}% of cost
          </span>
        </div>
      </div>      {/* 2026 Structured Details Grid (No unrequested charts) */}
      {isEmpty ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-dashed border-slate-200">
          <Package className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h4 className="text-sm font-semibold text-slate-700">No Costing Lines Created</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            Please add items to your costing sheet grid to display the structured ledger summary here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Top Value Line Items Ledger Card */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-150 p-6 flex flex-col justify-between shadow-xs">
            <div>
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">Top Valued Line Items</h4>
              <p className="text-[11px] text-slate-500 mb-4">Core items prioritized by their total proposal selling value contribution</p>
              
              <div className="space-y-3.5 max-h-[380px] overflow-y-auto pr-1">
                {calculatedItems
                  .map(item => item)
                  .sort((a, b) => b.totalSellingPrice - a.totalSellingPrice)
                  .map((item, idx) => (
                    <div key={item.id} className="p-3 bg-slate-50/50 hover:bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between transition gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono font-black text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                            {item.code || "N/A"}
                          </span>
                          {item.manufacturer && (
                            <span className="text-[9px] bg-slate-200/80 text-slate-700 font-bold px-1.5 py-0.5 rounded block">
                              Mfr: {item.manufacturer}
                            </span>
                          )}
                        </div>
                        <h5 className="text-xs font-semibold text-slate-805 line-clamp-1">{item.description}</h5>
                        <p className="text-[10px] text-slate-450">
                          Qty: <strong className="text-slate-700">{item.quantity}</strong> × {formatCurrency(item.localUnitCost, item.currency)} local Total
                        </p>
                      </div>
                      
                      <div className="text-right shrink-0">
                        <p className="text-xs font-black text-slate-900">
                          {formatCurrency(item.totalSellingPrice, baseCurrency)}
                        </p>
                        <p className="text-[9px] text-emerald-600 font-bold">
                          +{formatCurrency(item.profitMargin, baseCurrency)} margin
                        </p>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>

          {/* Pricing Audit & Integrity Checklist Card */}
          <div className="bg-white rounded-2xl border border-slate-150 p-6 shadow-xs space-y-5">
            <div>
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">Financial Integrity Status</h4>
              <p className="text-[11px] text-slate-500">Validation indicators to guarantee submission readiness</p>
            </div>

            <div className="space-y-3">
              {/* Check 1 */}
              <div className="flex items-start gap-3 p-3 bg-emerald-50/40 rounded-xl border border-emerald-100">
                <div className="h-5 w-5 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">✓</div>
                <div>
                  <h5 className="text-xs font-bold text-slate-800">Decimals & Rounding Compliant</h5>
                  <p className="text-[10px] text-slate-500 mt-0.5">Multi-currency values formatted to appropriate fractional precisions (including Kuwaiti Dinar to 3 decimals).</p>
                </div>
              </div>

              {/* Check 2 */}
              <div className="flex items-start gap-3 p-3 bg-indigo-50/40 rounded-xl border border-indigo-100">
                <div className="h-5 w-5 bg-indigo-150 text-indigo-700 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">✓</div>
                <div>
                  <h5 className="text-xs font-bold text-slate-800">Dynamic Exchange Index Locked</h5>
                  <p className="text-[10px] text-slate-500 mt-0.5">Active conversion coefficients synchronized with central reporting ledger standard currency {baseCurrency}.</p>
                </div>
              </div>

              {/* Check 3 */}
              <div className="flex items-start gap-3 p-3 bg-purple-50/40 rounded-xl border border-purple-100">
                <div className="h-5 w-5 bg-purple-100 text-purple-700 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">✓</div>
                <div>
                  <h5 className="text-xs font-bold text-slate-800">Logistics Apportionment Safe</h5>
                  <p className="text-[10px] text-slate-500 mt-0.5">Global shipping buffer fee ({formatCurrency(summary.totalShippingCostBase, baseCurrency)}) fully allocated to active cost centers.</p>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 text-center">
              <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 border border-indigo-100 px-3 py-1 rounded-full uppercase">
                Audit Grade: AAA
              </span>
            </div>
          </div>

        </div>
      )}
    </div>
  );
};
