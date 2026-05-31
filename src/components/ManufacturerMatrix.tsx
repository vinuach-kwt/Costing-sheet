import React, { useState, useMemo } from 'react';
import { 
  ManufacturerMatrixRecord, 
  getManufacturerMatrix, 
  saveManufacturerMatrix, 
  parsePastedMatrixText 
} from '../data/manufacturerMatrix';
import { 
  Database, 
  Upload, 
  Plus, 
  Trash2, 
  Edit2, 
  Save, 
  FileSpreadsheet, 
  Sparkles, 
  Search, 
  X, 
  CheckCircle,
  HelpCircle
} from 'lucide-react';
import { formatCurrency, CATEGORIES } from '../data/currencies';

interface ManufacturerMatrixProps {
  onMatrixChanged?: () => void;
}

export const ManufacturerMatrix: React.FC<ManufacturerMatrixProps> = ({ onMatrixChanged }) => {
  const [records, setRecords] = useState<ManufacturerMatrixRecord[]>(() => getManufacturerMatrix());
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  
  // Bulking / pasted data state
  const [pasteText, setPasteText] = useState('');
  const [bulkMessage, setBulkMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  
  // Single record form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formPartNumber, setFormPartNumber] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formManufacturer, setFormManufacturer] = useState('');
  const [formPrice, setFormPrice] = useState('0');
  const [formCurrency, setFormCurrency] = useState('USD');
  const [formCategory, setFormCategory] = useState('Equipment');

  const handleSaveMatrix = (newRecords: ManufacturerMatrixRecord[]) => {
    setRecords(newRecords);
    saveManufacturerMatrix(newRecords);
    if (onMatrixChanged) onMatrixChanged();
  };

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formPartNumber.trim()) return;

    const newRec: ManufacturerMatrixRecord = {
      id: `mfr-${Date.now()}`,
      partNumber: formPartNumber.toUpperCase().trim(),
      description: formDescription.trim() || `${formPartNumber} Raw Item`,
      manufacturerName: formManufacturer.trim() || "Generic",
      price: parseFloat(formPrice) || 0,
      currency: formCurrency.toUpperCase(),
      category: formCategory as any
    };

    const updated = [newRec, ...records];
    handleSaveMatrix(updated);
    
    // Reset
    setFormPartNumber('');
    setFormDescription('');
    setFormManufacturer('');
    setFormPrice('0');
    setShowAddForm(false);
    
    setBulkMessage({
      text: `Item "${newRec.partNumber}" added successfully to lookup matrix.`,
      type: 'success'
    });
  };

  const handleDeleteRecord = (id: string) => {
    const updated = records.filter(r => r.id !== id);
    handleSaveMatrix(updated);
  };

  const handleStartEdit = (rec: ManufacturerMatrixRecord) => {
    setEditingId(rec.id);
    setFormPartNumber(rec.partNumber);
    setFormDescription(rec.description);
    setFormManufacturer(rec.manufacturerName);
    setFormPrice(rec.price.toString());
    setFormCurrency(rec.currency);
    setFormCategory(rec.category || 'Equipment');
  };

  const handleSaveEdit = (id: string) => {
    const updated = records.map(r => {
      if (r.id === id) {
        return {
          ...r,
          partNumber: formPartNumber.toUpperCase().trim(),
          description: formDescription.trim(),
          manufacturerName: formManufacturer.trim(),
          price: parseFloat(formPrice) || 0,
          currency: formCurrency.toUpperCase(),
          category: formCategory as any
        };
      }
      return r;
    });
    handleSaveMatrix(updated);
    setEditingId(null);
  };

  // Bulk Excel pasting processor
  const handleBulkPasteImport = () => {
    if (!pasteText.trim()) {
      setBulkMessage({ text: 'Please paste Excel/Spreadsheet data into the workspace first.', type: 'error' });
      return;
    }

    try {
      const parsed = parsePastedMatrixText(pasteText);
      if (parsed.length === 0) {
        setBulkMessage({ text: 'No rows parsed. Try copying and pasting plain Excel columns.', type: 'error' });
        return;
      }

      // Convert to full ManufacturerMatrixRecords
      const newRecords: ManufacturerMatrixRecord[] = parsed.map((item, index) => ({
        id: `mfr-bulk-${Date.now()}-${index}`,
        ...item
      }));

      // Combine by overriding duplicate part numbers if necessary, or just prepend
      const combined = [...newRecords, ...records];
      
      // De-duplicate in place prioritizing newer pasted records
      const uniqueMap = new Map<string, ManufacturerMatrixRecord>();
      combined.forEach(rec => {
        const key = rec.partNumber.toUpperCase().trim();
        if (!uniqueMap.has(key)) {
          uniqueMap.set(key, rec);
        }
      });
      
      const uniqueRecords = Array.from(uniqueMap.values());
      handleSaveMatrix(uniqueRecords);
      setPasteText('');
      
      setBulkMessage({
        text: `Excel Spreadsheet Paste Success! Sucessfully processed and saved ${newRecords.length} unit pricing records.`,
        type: 'success'
      });
    } catch (err: any) {
      setBulkMessage({ text: `Failed to parse pasted data: ${err.message || err}`, type: 'error' });
    }
  };

  const handleResetMatrix = () => {
    if (confirm("Are you sure you want to restore the default standard manufacturer lookup entries?")) {
      localStorage.removeItem('tender_manufacturer_matrix');
      const defaults = getManufacturerMatrix();
      setRecords(defaults);
      if (onMatrixChanged) onMatrixChanged();
      setBulkMessage({ text: "Restored lookup matrix to standard catalog presets.", type: 'success' });
    }
  };

  const filteredRecords = useMemo(() => {
    return records.filter(r => {
      const query = searchTerm.toLowerCase().trim();
      const matchesSearch = 
        r.partNumber.toLowerCase().includes(query) || 
        r.description.toLowerCase().includes(query) || 
        r.manufacturerName.toLowerCase().includes(query);
      const matchesCat = categoryFilter === 'All' || r.category === categoryFilter;
      return matchesSearch && matchesCat;
    });
  }, [records, searchTerm, categoryFilter]);

  return (
    <div id="mfr-matrix-page" className="space-y-6">
      
      {/* Visual Hub Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Database className="h-44 w-44" />
        </div>
        
        <div className="max-w-xl space-y-2">
          <span className="text-[10px] bg-indigo-500 text-white font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider">
            Enterprise Feature
          </span>
          <h2 className="text-xl md:text-2xl font-black tracking-tight mt-1">Manufacturer Pricing Directory Matrix</h2>
          <p className="text-xs text-slate-300 leading-relaxed font-normal">
            Paste hardware listings, parts databases, or manufacturer price guidelines directly from Microsoft Excel or Google Sheets. The main spreadsheet will live-lookup and auto-fill pricing, description, and manufacturer metadata instantly as you type!
          </p>
        </div>
      </div>

      {/* Action Messages */}
      {bulkMessage && (
        <div className={`p-4 rounded-xl border flex items-center justify-between text-xs animate-in fade-in duration-200 ${
          bulkMessage.type === 'success' 
            ? 'bg-emerald-50 border-emerald-200 text-emerald-850' 
            : 'bg-red-50 border-red-200 text-red-800'
        }`}>
          <div className="flex items-center gap-2">
            <CheckCircle className={`h-4 w-4 shrink-0 ${bulkMessage.type === 'success' ? 'text-emerald-600' : 'text-red-500'}`} />
            <span>{bulkMessage.text}</span>
          </div>
          <button 
            onClick={() => setBulkMessage(null)} 
            className="text-slate-500 hover:text-slate-700 font-bold px-1.5"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main double column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        
        {/* Left Hand: Paste Excel Area */}
        <div className="xl:col-span-5 bg-white p-5 rounded-2xl border border-slate-150 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Upload className="h-4.5 w-4.5 text-indigo-500" />
              <h3 className="font-bold text-xs text-slate-800 tracking-tight">Paste Excel Sheet Data</h3>
            </div>
            <span className="text-[10px] bg-slate-100 text-slate-600 font-bold px-2 py-0.5 rounded">
              Tab / Comma Delimited
            </span>
          </div>

          <div className="space-y-3">
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Copy rows from Excel or Sheets (No header row is needed, but we ignore columns called "Part Number"). Ensure they follow standard layout patterns:
              <br />
              <strong className="text-slate-700">Format Order:</strong> [Part/Serial Number] ➔ [Description] ➔ [Manufacturer] ➔ [Unit Price] ➔ [Original Currency] ➔ [Optional Category]
            </p>

            <textarea
              placeholder={`CIS-9300-48\tCisco Catalyst 48 Switch\tCisco Systems\t4500\tUSD\tEquipment\nSCHN-LV4-250\tSchneider Power unit\tSchneider\t3800\tEUR\tEquipment`}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              className="w-full h-48 bg-slate-50 hover:bg-slate-50/80 focus:bg-white text-xs font-mono p-3 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-300 transition resize-y"
            />

            <div className="flex items-center justify-between pointer-events-auto">
              <button
                onClick={() => setPasteText(
                  "CIS-N9K-C93\tCisco Nexus 9000 Core Backbone Switch\tCisco Systems\t12500\tUSD\tEquipment\n" +
                  "SIEM-S7-1200\tSiemens Compact PLC Module Controller\tSiemens AG\t650\tEUR\tEquipment\n" +
                  "AP-APC-750\tAPC Smart-UPS 750VA backup power rackmount\tSchneider APC\t280\tUSD\tMaterials"
                )}
                className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold hover:underline"
              >
                Insert Sample Spreadsheet Rows
              </button>

              <button
                onClick={handleBulkPasteImport}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold px-4 py-2 rounded-lg transition shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Analyze and Import
              </button>
            </div>
          </div>
        </div>

        {/* Right Hand: Searchable Direct Editable Directory Table */}
        <div className="xl:col-span-12 xl:order-last bg-white p-5 rounded-2xl border border-slate-150 shadow-xs space-y-4">
          
          {/* Header Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Database className="h-4.5 w-4.5 text-indigo-500" />
              <h3 className="font-bold text-xs text-slate-800 tracking-tight">Active Price List Catalog ({filteredRecords.length} items)</h3>
            </div>
            
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setShowAddForm(!showAddForm)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg transition shadow-xs flex items-center gap-1 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {showAddForm ? "Hide Form" : "Add Direct Item"}
              </button>
              
              <button
                onClick={handleResetMatrix}
                className="text-slate-655 hover:text-red-650 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-bold px-3 py-1.5 rounded-lg transition cursor-pointer"
              >
                Reset presets
              </button>
            </div>
          </div>

          {/* Inline Add Form */}
          {showAddForm && (
            <form onSubmit={handleAddSingle} className="p-4 bg-slate-50 rounded-xl border border-slate-250 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3.5 animate-in slide-in-from-top duration-200">
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Part / Serial Number</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CIS-9200-24"
                  value={formPartNumber}
                  onChange={(e) => setFormPartNumber(e.target.value)}
                  className="w-full bg-white text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Item Description</label>
                <input
                  type="text"
                  placeholder="e.g. Catalyst Switch Unit"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full bg-white text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Manufacturer Name</label>
                <input
                  type="text"
                  placeholder="e.g. Cisco Systems"
                  value={formManufacturer}
                  onChange={(e) => setFormManufacturer(e.target.value)}
                  className="w-full bg-white text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Unit List Price (Mfr price)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                  className="w-full bg-white text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Orig Currency</label>
                <select
                  value={formCurrency}
                  onChange={(e) => setFormCurrency(e.target.value)}
                  className="w-full bg-white text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-400 cursor-pointer"
                >
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="JPY">JPY (¥)</option>
                  <option value="KWD">KWD (KD)</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-2 rounded-lg transition shadow-xs cursor-pointer"
                >
                  Save Entry
                </button>
              </div>
            </form>
          )}

          {/* Filters Bar */}
          <div className="flex flex-wrap items-center gap-3.5 bg-slate-50 p-3 rounded-xl border border-slate-100">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search matrix by part number, description, manufacturer..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-white text-xs pl-8 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-400 transition"
              />
            </div>

            <div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-white text-xs px-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-400 cursor-pointer text-slate-705 font-medium"
              >
                <option value="All">All Categories</option>
                {CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Spreadsheet Table grid */}
          <div className="border border-slate-150 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-150 text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                    <th className="py-2.5 px-3 w-40">Part / Serial Number</th>
                    <th className="py-2.5 px-3 min-w-[200px]">Description</th>
                    <th className="py-2.5 px-3 w-40">Manufacturer Name</th>
                    <th className="py-2.5 px-3 w-28 text-right">Mfr List Price</th>
                    <th className="py-2.5 px-3 w-24">Currency</th>
                    <th className="py-2.5 px-3 w-32">Category</th>
                    <th className="py-2.5 px-3 w-24 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400 italic">
                        No pricing matrix lines match search filter standards.
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map(rec => {
                      const isEditing = editingId === rec.id;
                      return (
                        <tr key={rec.id} className="hover:bg-slate-50/50 transition">
                          
                          {/* Part number */}
                          <td className="py-2.5 px-3 font-mono font-bold text-indigo-750">
                            {isEditing ? (
                              <input
                                type="text"
                                value={formPartNumber}
                                onChange={(e) => setFormPartNumber(e.target.value)}
                                className="w-full bg-white border border-slate-200 text-xs rounded px-1.5 py-0.5 font-bold font-mono focus:outline-hidden focus:border-indigo-400"
                              />
                            ) : (
                              rec.partNumber
                            )}
                          </td>

                          {/* Description */}
                          <td className="py-2.5 px-3 font-medium">
                            {isEditing ? (
                              <input
                                type="text"
                                value={formDescription}
                                onChange={(e) => setFormDescription(e.target.value)}
                                className="w-full bg-white border border-slate-200 text-xs rounded px-1.5 py-0.5 focus:outline-hidden focus:border-indigo-400"
                              />
                            ) : (
                              rec.description
                            )}
                          </td>

                          {/* Manufacturer */}
                          <td className="py-2.5 px-3 text-slate-700 font-semibold">
                            {isEditing ? (
                              <input
                                type="text"
                                value={formManufacturer}
                                onChange={(e) => setFormManufacturer(e.target.value)}
                                className="w-full bg-white border border-slate-200 text-xs rounded px-1.5 py-0.5 focus:outline-hidden focus:border-indigo-400"
                              />
                            ) : (
                              rec.manufacturerName
                            )}
                          </td>

                          {/* Price */}
                          <td className="py-2.5 px-3 text-right font-mono font-bold">
                            {isEditing ? (
                              <input
                                type="number"
                                value={formPrice}
                                onChange={(e) => setFormPrice(e.target.value)}
                                className="w-20 text-right bg-white border border-slate-200 text-xs rounded px-1.5 py-0.5 focus:outline-hidden focus:border-indigo-400"
                              />
                            ) : (
                              formatCurrency(rec.price, rec.currency)
                            )}
                          </td>

                          {/* Currency dropdown */}
                          <td className="py-2.5 px-3">
                            {isEditing ? (
                              <select
                                value={formCurrency}
                                onChange={(e) => setFormCurrency(e.target.value)}
                                className="bg-white border border-slate-200 text-xs rounded px-1.5 py-0.5 focus:outline-hidden"
                              >
                                <option value="USD">USD</option>
                                <option value="EUR">EUR</option>
                                <option value="GBP">GBP</option>
                                <option value="JPY">JPY</option>
                                <option value="KWD">KWD</option>
                              </select>
                            ) : (
                              rec.currency
                            )}
                          </td>

                          {/* Category dropdown */}
                          <td className="py-2.5 px-3">
                            {isEditing ? (
                              <select
                                value={formCategory}
                                onChange={(e) => setFormCategory(e.target.value)}
                                className="bg-white border border-slate-200 text-xs rounded px-1.5 py-0.5 focus:outline-hidden"
                              >
                                {CATEGORIES.map(cat => (
                                  <option key={cat} value={cat}>{cat}</option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-[10px] bg-slate-100 text-slate-650 font-bold px-2 py-0.5 rounded uppercase">
                                {rec.category || "Equipment"}
                              </span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="py-2.5 px-3 text-center">
                            {isEditing ? (
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  onClick={() => handleSaveEdit(rec.id)}
                                  className="text-emerald-600 hover:text-emerald-800 p-1 bg-emerald-50 hover:bg-emerald-100 rounded-md transition"
                                  title="Save matrix changes"
                                >
                                  <Save className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => setEditingId(null)}
                                  className="text-slate-500 hover:text-slate-800 p-1 bg-slate-100 rounded-md transition"
                                  title="Cancel editing"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  onClick={() => handleStartEdit(rec)}
                                  className="text-slate-400 hover:text-indigo-600 p-1.5 rounded-lg hover:bg-slate-100 transition"
                                  title="Edit pricing row"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteRecord(rec.id)}
                                  className="text-slate-400 hover:text-red-650 p-1.5 rounded-lg hover:bg-red-50 transition"
                                  title="Delete pricing row"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </td>

                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};
