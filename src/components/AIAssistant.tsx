import React, { useState } from 'react';
import { LineItem, TenderInfo, CostCategory } from '../types';
import { 
  Sparkles, 
  HelpCircle, 
  FileCheck, 
  Lightbulb, 
  Loader2, 
  ChevronRight, 
  CheckCircle,
  AlertTriangle,
  FlameKindling
} from 'lucide-react';

interface AIAssistantProps {
  tenderInfo: TenderInfo;
  items: LineItem[];
  baseCurrency: string;
  onApplyAIItems: (items: LineItem[], tenderNo: string, expiry: string) => void;
}

export const AIAssistant: React.FC<AIAssistantProps> = ({
  tenderInfo,
  items,
  baseCurrency,
  onApplyAIItems,
}) => {
  const [description, setDescription] = useState('');
  const [loadingItems, setLoadingItems] = useState(false);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditReport, setAuditReport] = useState<string | null>(null);
  const [aiSuggestions, setAiSuggestions] = useState<any | null>(null);

  const handleGenerateItems = async () => {
    if (!description.trim()) return;
    setLoadingItems(true);
    setAiSuggestions(null);

    try {
      const res = await fetch('/api/gemini/generate-items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenderDescription: description,
          baseCurrency: baseCurrency
        })
      });

      if (!res.ok) {
        throw new Error(await res.text());
      }

      const data = await res.json();
      setAiSuggestions(data);
    } catch (err) {
      console.error(err);
      alert("Failed to connect to the AI model on server. Please check your setup.");
    } finally {
      setLoadingItems(false);
    }
  };

  const handleRunAudit = async () => {
    setLoadingAudit(true);
    setAuditReport(null);

    try {
      const res = await fetch('/api/gemini/analyze-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenderInfo: tenderInfo,
          lineItems: items
        })
      });

      if (!res.ok) {
        throw new Error(await res.text());
      }

      const data = await res.json();
      setAuditReport(data.auditHtml);
    } catch (err) {
      console.error(err);
      alert("Failed to analyze current worksheet.");
    } finally {
      setLoadingAudit(false);
    }
  };

  const applySuggestions = () => {
    if (!aiSuggestions) return;
    
    // Structure of suggests: items = LineItem
    const suggestedLines: LineItem[] = aiSuggestions.items.map((it: any, index: number) => ({
      id: Math.random().toString(36).substring(2, 9),
      code: it.code || `ITEM-${index + 1}`,
      description: it.description || 'Estimated cost option',
      category: (it.category || 'Equipment') as CostCategory,
      currency: it.currency || baseCurrency,
      quantity: it.quantity || 1,
      localUnitCost: it.localUnitCost || 100,
      exchangeRate: 1.0, // default placeholder, will load custom standard
      shippingFee: it.shippingFee || 0,
      clearanceFee: it.clearanceFee || 0,
      markupPercent: it.markupPercent || 15
    }));

    onApplyAIItems(
      suggestedLines, 
      aiSuggestions.suggestedTenderNumber || 'TND-AUTO', 
      aiSuggestions.suggestedExpiryDate || new Date().toISOString().split('T')[0]
    );
    setAiSuggestions(null);
    setDescription('');
  };

  return (
    <div id="ai-workspace" className="grid grid-cols-1 lg:grid-cols-2 gap-6">

      {/* Panel A: AI Parsing and Generation */}
      <div className="bg-white p-6 rounded-xl border border-slate-150 shadow-xs flex flex-col justify-between">
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-gray-800 tracking-tight">AI Tender Cost Map Parser</h4>
              <p className="text-xs text-gray-500">Paste your tender description or RFQ, and let Gemini compile standard costing lines, quantities and currencies.</p>
            </div>
          </div>

          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Paste raw tender requirements here (e.g., 'We require 3 high-volume enterprise switches sourced in EUR, 10 rolls of CAT6 cable from London, and two senior engineers to install them over 80 hours...')"
            className="w-full h-44 p-3 bg-gray-50 hover:bg-gray-100/50 focus:bg-white border border-gray-200 text-xs font-medium text-gray-800 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition"
          />

          <button
            onClick={handleGenerateItems}
            disabled={loadingItems || !description.trim()}
            className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs py-2.5 rounded-xl transition cursor-pointer shadow-xs"
          >
            {loadingItems ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Drafting costing structures...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Analyze & Auto-Populate Sheets
              </>
            )}
          </button>
        </div>

        {/* Suggestion Summary applied */}
        {aiSuggestions && (
          <div className="mt-5 p-4 bg-indigo-50/50 border border-indigo-150 rounded-xl space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h5 className="text-xs font-bold text-indigo-900">Structures Mapped Successfully!</h5>
                <p className="text-[10px] text-indigo-700 mt-0.5">Identified {aiSuggestions.items.length} items suitable for consolidated bidding.</p>
              </div>
              <span className="text-[9px] font-bold text-indigo-600 bg-indigo-100 px-1.5 py-0.5 rounded">
                Ref: {aiSuggestions.suggestedTenderNumber}
              </span>
            </div>

            <div className="max-h-36 overflow-y-auto space-y-1 bg-white p-2 rounded-lg border border-indigo-150 divide-y divide-indigo-50/20">
              {aiSuggestions.items.map((it: any, i: number) => (
                <div key={i} className="flex justify-between items-center text-[10px] py-1 text-gray-600">
                  <span className="font-semibold truncate max-w-[200px]" title={it.description}>{it.description}</span>
                  <span className="font-mono font-semibold text-gray-800">
                    {it.quantity}x {it.currency} {it.localUnitCost}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setAiSuggestions(null)}
                className="text-[10px] bg-white text-gray-600 hover:bg-gray-100 border border-gray-200 py-1.5 px-3 rounded-lg font-bold transition flex-1"
              >
                Cancel
              </button>
              <button
                onClick={applySuggestions}
                className="text-[10px] bg-indigo-600 text-white hover:bg-indigo-700 py-1.5 px-3 rounded-lg font-bold shadow-xs transition flex-1 flex items-center justify-center gap-1"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                Overwrite Costume Grid
              </button>
            </div>
            {aiSuggestions.sourceNote && (
              <p className="text-[8px] text-gray-400 text-center font-medium mt-1">{aiSuggestions.sourceNote}</p>
            )}
          </div>
        )}
      </div>

      {/* Panel B: Financial Audit and Risk Analyzer */}
      <div className="bg-white p-6 rounded-xl border border-slate-150 shadow-xs flex flex-col justify-between">
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
              <FileCheck className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-gray-800 tracking-tight">Financial Bid Audit</h4>
              <p className="text-xs text-gray-500">Run a zero-trust compliance check to inspect margin leakage, currency risk exposures, and logistical gaps.</p>
            </div>
          </div>

          <div className="text-xs text-gray-600 leading-relaxed bg-slate-50 rounded-xl p-4 border border-slate-100 flex items-start gap-3">
            <Lightbulb className="h-5 w-5 mt-0.5 text-amber-500 shrink-0" />
            <div>
              <span className="font-bold text-gray-800">Regulatory compliance checks include:</span>
              <ul className="list-disc pl-4 mt-1.5 space-y-1 text-gray-500">
                <li>Check for target pricing shortfalls & sub-par markups</li>
                <li>Evaluate exposure to international exchange rate fluctuations</li>
                <li>Acknowledge logistics allocations (e.g. shipping, customs, local freight)</li>
                <li>Strategic suggestion of contingency buffers</li>
              </ul>
            </div>
          </div>

          <button
            onClick={handleRunAudit}
            disabled={loadingAudit || items.length === 0}
            className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs py-2.5 rounded-xl transition cursor-pointer shadow-xs"
          >
            {loadingAudit ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Auditing financial structures...
              </>
            ) : (
              <>
                <FileCheck className="h-4 w-4" />
                Analyze Financial & Bidding Strategy
              </>
            )}
          </button>
        </div>

        {/* Audit Report Result markdown */}
        {auditReport && (
          <div className="mt-5 p-4 bg-indigo-50/50 border border-indigo-150 rounded-xl space-y-3">
            <span className="text-[10px] font-bold text-indigo-900 uppercase tracking-wider flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              Auditor Strategic Advice
            </span>
            <div 
              className="text-xs text-slate-700 leading-relaxed max-h-56 overflow-y-auto bg-white p-3 rounded-lg border border-indigo-150 space-y-2 prose"
              dangerouslySetInnerHTML={{ __html: auditReport }}
            />
          </div>
        )}
      </div>

    </div>
  );
};
