import React, { useState, useEffect } from 'react';
import { 
  getTenderRegistry, 
  saveTenderRegistry, 
  TenderRegistryEntry,
  addOrUpdateTenderRegistry 
} from '../data/tenderRegistry';
import { 
  Briefcase, 
  Plus, 
  Check, 
  X, 
  Trash2, 
  Play, 
  Search, 
  FileText, 
  HelpCircle, 
  AlertCircle,
  TrendingUp,
  Save,
  CheckCircle,
  XCircle,
  Clock
} from 'lucide-react';
import { formatCurrency } from '../data/currencies';
import { TenderInfo, LineItem } from '../types';

interface TenderRegistryIndexProps {
  currentTender: TenderInfo;
  currentItemsCount: number;
  currentEstimatedVal: number;
  onLoadTender: (tenderNo: string, title: string, authority: string, expiry: string) => void;
  onSaveCurrentToRegistry: () => void;
}

export const TenderRegistryIndex: React.FC<TenderRegistryIndexProps> = ({ 
  currentTender, 
  currentItemsCount,
  currentEstimatedVal,
  onLoadTender,
  onSaveCurrentToRegistry
}) => {
  const [registry, setRegistry] = useState<TenderRegistryEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [awardedFilter, setAwardedFilter] = useState('All');

  // New tender modal state
  const [isAdding, setIsAdding] = useState(false);
  const [newEntry, setNewEntry] = useState<Partial<TenderRegistryEntry>>({
    tenderNumber: '',
    title: '',
    authority: '',
    status: 'Open',
    awarded: 'Pending',
    estimatedValue: 0,
    baseCurrency: 'KWD',
    itemsCount: 0,
    notes: ''
  });

  useEffect(() => {
    setRegistry(getTenderRegistry());
  }, []);

  const refreshRegistry = () => {
    setRegistry(getTenderRegistry());
  };

  const handleUpdateStatus = (id: string, field: 'status' | 'awarded', value: string) => {
    const updated = registry.map(e => {
      if (e.id === id) {
        return { 
          ...e, 
          [field]: value,
          lastUpdated: new Date().toISOString().split('T')[0] 
        };
      }
      return e;
    });
    setRegistry(updated);
    saveTenderRegistry(updated);
  };

  const handleUpdateNotes = (id: string, notes: string) => {
    const updated = registry.map(e => {
      if (e.id === id) {
        return { ...e, notes };
      }
      return e;
    });
    setRegistry(updated);
    saveTenderRegistry(updated);
  };

  const handleDelete = (id: string) => {
    if (window.confirm("Are you sure you want to delete this tender registry record?")) {
      const filtered = registry.filter(e => e.id !== id);
      setRegistry(filtered);
      saveTenderRegistry(filtered);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEntry.tenderNumber || !newEntry.title) {
      alert("Please provide a Tender Number and Tender Title.");
      return;
    }

    const entry: TenderRegistryEntry = {
      id: 'reg-' + Date.now(),
      tenderNumber: newEntry.tenderNumber.trim(),
      title: newEntry.title.trim(),
      authority: newEntry.authority?.trim() || 'General Client',
      status: newEntry.status || 'Open',
      awarded: (newEntry.awarded as any) || 'Pending',
      estimatedValue: Number(newEntry.estimatedValue) || 0,
      baseCurrency: newEntry.baseCurrency || 'KWD',
      itemsCount: Number(newEntry.itemsCount) || 0,
      lastUpdated: new Date().toISOString().split('T')[0],
      notes: newEntry.notes?.trim() || ''
    };

    addOrUpdateTenderRegistry(entry);
    setNewEntry({
      tenderNumber: '',
      title: '',
      authority: '',
      status: 'Open',
      awarded: 'Pending',
      estimatedValue: 0,
      baseCurrency: 'KWD',
      itemsCount: 0,
      notes: ''
    });
    setIsAdding(false);
    refreshRegistry();
  };

  // Filter tender list
  const filteredTenders = registry.filter(item => {
    const matchesSearch = 
      item.tenderNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.authority.toLowerCase().includes(searchQuery.toLowerCase());
    
    // Status Filter
    const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
    
    // Awarded Filter
    const matchesAwarded = awardedFilter === 'All' || item.awarded === awardedFilter;

    return matchesSearch && matchesStatus && matchesAwarded;
  });

  const handleSyncCurrent = () => {
    onSaveCurrentToRegistry();
    setTimeout(() => {
      refreshRegistry();
    }, 100);
  };

  return (
    <div className="space-y-6">
      
      {/* Overview stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        
        {/* Total Registered Tenders */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[10px] text-slate-450 font-bold uppercase tracking-wider block">Total Tracked Tenders</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-slate-805">{registry.length}</span>
            <span className="text-xs text-slate-500 font-medium">Bids</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-2 font-mono">Tenders registered in dynamic index</p>
        </div>

        {/* Awarded Tenders count */}
        <div className="bg-emerald-50/20 p-5 rounded-2xl border border-emerald-100/80 shadow-xs">
          <span className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider block">Awarded to us</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-emerald-600">
              {registry.filter(r => r.awarded === 'Yes').length}
            </span>
            <span className="text-xs text-emerald-500 font-medium flex items-center gap-1">
              <CheckCircle className="h-3 w-3" /> Yes
            </span>
          </div>
          <p className="text-[10px] text-emerald-600/80 mt-2 font-mono">
            Success rate: {registry.length > 0 
              ? Math.round((registry.filter(r => r.awarded === 'Yes').length / registry.length) * 100) 
              : 0}%
          </p>
        </div>

        {/* Lost Bids count */}
        <div className="bg-rose-50/20 p-5 rounded-2xl border border-rose-100/80 shadow-xs">
          <span className="text-[10px] text-rose-600 font-bold uppercase tracking-wider block">Lost / Rejected Bids</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-rose-600">
              {registry.filter(r => r.awarded === 'No').length}
            </span>
            <span className="text-xs text-rose-500 font-medium flex items-center gap-1">
              <XCircle className="h-3 w-3" /> No
            </span>
          </div>
          <p className="text-[10px] text-rose-600/80 mt-2 font-mono">
            {registry.filter(r => r.awarded === 'No').length} lost opportunities
          </p>
        </div>

        {/* Pending Decision Bids count */}
        <div className="bg-amber-50/20 p-5 rounded-2xl border border-amber-100/80 shadow-xs">
          <span className="text-[10px] text-amber-650 font-bold uppercase tracking-wider block">Pending Decision</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-amber-600">
              {registry.filter(r => r.awarded === 'Pending').length}
            </span>
            <span className="text-xs text-amber-500 font-medium flex items-center gap-1">
              <Clock className="h-3 w-3" /> Under evaluation
            </span>
          </div>
          <p className="text-[10px] text-amber-600/80 mt-2 font-mono">Active tracking in progress</p>
        </div>

      </div>

      {/* Main Layout Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        
        {/* Table Header Controls */}
        <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-indigo-50 border border-indigo-100 rounded-lg flex items-center justify-center text-indigo-650">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-800">Tender Status Matrix Index</h2>
              <p className="text-xs text-slate-500 mt-0.5">Track which submissions were awarded to us or lost with clients.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            
            {/* Save current state in registry */}
            <button
              onClick={handleSyncCurrent}
              className="flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-750 text-xs font-bold px-3 py-2 rounded-xl border border-indigo-150 transition cursor-pointer"
              title="Add or update active bid parameters into this index"
            >
              <Save className="h-3.5 w-3.5" />
              Register Workspace Bid
            </button>

            {/* Manually Add Entry */}
            <button
              onClick={() => setIsAdding(!isAdding)}
              className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition cursor-pointer shadow-xs"
            >
              <Plus className="h-4 w-4" />
              Add Row Index
            </button>
          </div>

        </div>

        {/* Add Tender Form Drawer */}
        {isAdding && (
          <form onSubmit={handleCreate} className="p-5 border-b border-light-200 bg-slate-50/70 grid grid-cols-1 md:grid-cols-4 gap-4 animate-in slide-in-from-top-3 duration-200">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Tender Number</label>
              <input
                type="text"
                required
                placeholder="e.g. KWD-TND-752"
                value={newEntry.tenderNumber}
                onChange={e => setNewEntry(prev => ({ ...prev, tenderNumber: e.target.value }))}
                className="w-full bg-white text-xs py-2 px-3 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Project / Tender Title</label>
              <input
                type="text"
                required
                placeholder="e.g. Kuwait Airport Server Hardware"
                value={newEntry.title}
                onChange={e => setNewEntry(prev => ({ ...prev, title: e.target.value }))}
                className="w-full bg-white text-xs py-2 px-3 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Authority / Client</label>
              <input
                type="text"
                placeholder="e.g. Directorate of Civil Aviation"
                value={newEntry.authority}
                onChange={e => setNewEntry(prev => ({ ...prev, authority: e.target.value }))}
                className="w-full bg-white text-xs py-2 px-3 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Base Currency</label>
              <select
                value={newEntry.baseCurrency}
                onChange={e => setNewEntry(prev => ({ ...prev, baseCurrency: e.target.value }))}
                className="w-full bg-white text-xs py-2 px-3 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
              >
                <option value="KWD">KWD (Kuwait Dinar)</option>
                <option value="USD">USD (US Dollar)</option>
                <option value="EUR">EUR (Euro)</option>
                <option value="GBP">GBP (British Pound)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Awarded To Us?</label>
              <select
                value={newEntry.awarded}
                onChange={e => setNewEntry(prev => ({ ...prev, awarded: e.target.value as any }))}
                className="w-full bg-white text-xs py-2 px-3 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500 font-bold text-indigo-750"
              >
                <option value="Pending">🕒 Pending Evaluation</option>
                <option value="Yes">🎉 Yes (Awarded)</option>
                <option value="No">❌ No (Lost Bill)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Status</label>
              <select
                value={newEntry.status}
                onChange={e => setNewEntry(prev => ({ ...prev, status: e.target.value }))}
                className="w-full bg-white text-xs py-2 px-3 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
              >
                <option value="Open">Open</option>
                <option value="Submitted">Submitted</option>
                <option value="Under Review">Under Review</option>
                <option value="Closed">Closed</option>
                <option value="Draft">Draft</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Estimated Budget Value</label>
              <input
                type="number"
                placeholder="e.g. 15000"
                value={newEntry.estimatedValue}
                onChange={e => setNewEntry(prev => ({ ...prev, estimatedValue: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-white text-xs py-2 px-3 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500 font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Registered Rows</label>
              <input
                type="number"
                placeholder="0"
                value={newEntry.itemsCount}
                onChange={e => setNewEntry(prev => ({ ...prev, itemsCount: parseInt(e.target.value) || 0 }))}
                className="w-full bg-white text-xs py-2 px-3 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500 font-mono"
              />
            </div>
            <div className="md:col-span-4 space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Index Audit Logistics Notes</label>
              <input
                type="text"
                placeholder="Add secondary pricing audit or evaluation reasons here..."
                value={newEntry.notes}
                onChange={e => setNewEntry(prev => ({ ...prev, notes: e.target.value }))}
                className="w-full bg-white text-xs py-2 px-3 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
              />
            </div>
            <div className="md:col-span-4 flex justify-end gap-2 mt-2">
              <button
                type="button"
                onClick={() => setIsAdding(false)}
                className="bg-transparent hover:bg-slate-200 text-slate-600 text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-5 py-2 rounded-xl shadow-xs transition cursor-pointer"
              >
                Insert Index Record
              </button>
            </div>
          </form>
        )}

        {/* Search & Filter Header */}
        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/20 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search index by tender number, authority, or title..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-white text-xs pl-9 pr-4 py-2 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:ring-1 focus:ring-indigo-200"
            />
          </div>
          <div className="flex gap-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase">Status:</span>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="bg-white border border-slate-200 rounded-lg text-xs py-1.5 px-2.5 focus:outline-hidden"
              >
                <option value="All">All statuses</option>
                <option value="Open">Open</option>
                <option value="Submitted">Submitted</option>
                <option value="Under Review">Under Review</option>
                <option value="Closed">Closed</option>
                <option value="Draft">Draft</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase">Awarded:</span>
              <select
                value={awardedFilter}
                onChange={e => setAwardedFilter(e.target.value)}
                className="bg-white border border-slate-200 rounded-lg text-xs py-1.5 px-2.5 focus:outline-hidden"
              >
                <option value="All">All results</option>
                <option value="Pending">Pending Decision</option>
                <option value="Yes">Yes (Awarded)</option>
                <option value="No">No (Lost)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Spreadsheet main list view */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1000px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/50 text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                <th className="py-3 px-5 w-32">Tender Code</th>
                <th className="py-3 px-4 min-w-[200px]">Bidding RFP/Tender Title</th>
                <th className="py-3 px-4 w-44">Authority / Client</th>
                <th className="py-3 px-4 w-32 text-right">Estimated Value</th>
                <th className="py-3 px-4 w-40 text-center">Tender Status</th>
                <th className="py-3 px-4 w-44 text-center">Awarded to us?</th>
                <th className="py-3 px-4 w-24 text-center">Rows</th>
                <th className="py-3 px-4 w-36">Notes</th>
                <th className="py-3 px-5 w-24 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTenders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-sm text-slate-400 font-sans font-medium">
                    No matching Tenders indexed. Click "Register Workspace Bid" or "Add Row Index" to create one!
                  </td>
                </tr>
              ) : (
                filteredTenders.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/40 transition group">
                    
                    {/* Tender Code */}
                    <td className="py-3 px-5">
                      <div className="font-mono text-xs font-bold text-indigo-700">
                        {item.tenderNumber}
                      </div>
                      <div className="text-[9px] text-slate-400 mt-0.5">
                        Updated {item.lastUpdated}
                      </div>
                    </td>

                    {/* Title */}
                    <td className="py-3 px-4">
                      <div className="text-xs font-bold text-slate-750 line-clamp-1">
                        {item.title}
                      </div>
                      {item.tenderNumber === currentTender.tenderNumber && (
                        <span className="inline-flex mt-1 items-center px-1.5 py-0.5 rounded text-[8px] font-extrabold bg-indigo-100 text-indigo-805 uppercase tracking-wide">
                          ⭐ Active Workspace
                        </span>
                      )}
                    </td>

                    {/* Authority */}
                    <td className="py-3 px-4 text-xs font-semibold text-slate-500">
                      {item.authority}
                    </td>

                    {/* Estimated Value */}
                    <td className="py-3 px-4 text-right">
                      <span className="font-mono text-xs font-black text-slate-800">
                        {formatCurrency(item.estimatedValue, item.baseCurrency)}
                      </span>
                    </td>

                    {/* Tender Status dropdown editable */}
                    <td className="py-3 px-4 text-center">
                      <select
                        value={item.status}
                        onChange={e => handleUpdateStatus(item.id, 'status', e.target.value)}
                        className={`text-[11px] font-bold px-2 py-1 rounded-lg border-none focus:ring-1 focus:ring-indigo-300 cursor-pointer ${
                          item.status === 'Closed' ? 'bg-slate-100 text-slate-600' :
                          item.status === 'Submitted' ? 'bg-indigo-50 text-indigo-700' :
                          item.status === 'Under Review' ? 'bg-amber-50 text-amber-700' :
                          'bg-sky-50 text-sky-700'
                        }`}
                      >
                        <option value="Open">Open</option>
                        <option value="Submitted">Submitted</option>
                        <option value="Under Review">Under Review</option>
                        <option value="Closed">Closed</option>
                        <option value="Draft">Draft</option>
                      </select>
                    </td>

                    {/* Awarded value selector ("awarded to us or no") */}
                    <td className="py-3 px-4 text-center">
                      <select
                        value={item.awarded}
                        onChange={e => handleUpdateStatus(item.id, 'awarded', e.target.value as any)}
                        className={`text-[11px] font-black px-2.5 py-1 rounded-xl cursor-pointer ${
                          item.awarded === 'Yes' 
                            ? 'bg-emerald-100/85 text-emerald-805 border border-emerald-250' 
                            : item.awarded === 'No' 
                            ? 'bg-rose-100/85 text-rose-805 border border-rose-250'
                            : 'bg-amber-100/80 text-amber-805 border border-amber-250'
                        }`}
                      >
                        <option value="Pending">🕒 Pending Decision</option>
                        <option value="Yes">🎉 Awarded to us (Yes)</option>
                        <option value="No">❌ Lost Bid (No)</option>
                      </select>
                    </td>

                    {/* Quantity of line items */}
                    <td className="py-3 px-4 text-center font-mono text-xs text-slate-500 font-bold">
                      {item.itemsCount}
                    </td>

                    {/* Logistic Notes */}
                    <td className="py-3 px-4">
                      <input
                        type="text"
                        value={item.notes || ''}
                        onChange={e => handleUpdateNotes(item.id, e.target.value)}
                        placeholder="Click to add feedback..."
                        className="w-full bg-transparent hover:bg-slate-50 text-[11px] font-medium text-slate-500 hover:text-slate-800 border-b border-transparent focus:border-indigo-400 focus:bg-white rounded px-1"
                      />
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLoadTender(item.tenderNumber, item.title, item.authority, new Date().toISOString().split('T')[0])}
                          className="p-1 text-slate-400 hover:text-indigo-650 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                          title="Load Tender Info to active Workspace"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="p-1 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                          title="Delete index row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>

                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Tip banner */}
        <div className="bg-amber-50/40 p-4 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-650">
          <AlertCircle className="h-4.5 w-4.5 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Pro-Tip for Bid Management:</span> Dynamic costing entries inside your main grid sheet can be registered and saved to this listing at any point by hitting <span className="font-bold">"Register Workspace Bid"</span>. You can then toggle if it was awarded or not to keep your enterprise portfolio accurate!
          </div>
        </div>

      </div>

    </div>
  );
};
