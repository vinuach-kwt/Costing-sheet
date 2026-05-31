import React, { useState, useEffect } from 'react';
import { 
  LineItem, 
  LineItemCalculated, 
  TenderInfo, 
  CostCategory 
} from '../types';
import { 
  CURRENCIES, 
  CATEGORIES, 
  getCurrencyRatesForBase, 
  formatCurrency,
  getDefaultRatesMap,
  SavedCurrency,
  PRESET_CURRENCY_OPTIONS,
  getSavedCurrencies,
  saveCurrencies
} from '../data/currencies';
import { 
  getHistoricalQuotes, 
  saveUserHistoricalQuote, 
  HistoricalQuote 
} from '../data/historicalQuotes';
import { getManufacturerMatrix, ManufacturerMatrixRecord } from '../data/manufacturerMatrix';
import { 
  Plus, 
  Trash2, 
  Download, 
  Upload, 
  RotateCcw, 
  HelpCircle, 
  Coins, 
  Save, 
  Settings,
  Search,
  Database,
  History,
  Check,
  Sparkles,
  AlertCircle,
  Bookmark,
  Printer,
  Eye,
  ArrowUpDown,
  SlidersHorizontal,
  Undo2,
  Redo2,
  FileSpreadsheet,
  LayoutGrid,
  EyeOff,
  Pin,
  Scissors,
  Copy,
  Clipboard
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface CostingGridProps {
  items: LineItem[];
  calculatedItems: LineItemCalculated[];
  tenderInfo: TenderInfo;
  customRates: { [code: string]: number };
  onUpdateRates: (rates: { [code: string]: number }) => void;
  onUpdateItems: (items: LineItem[]) => void;
}

export const CostingGrid: React.FC<CostingGridProps> = ({
  items,
  calculatedItems,
  tenderInfo,
  customRates,
  onUpdateRates,
  onUpdateItems,
}) => {
  const [showRateModal, setShowRateModal] = useState(false);
  const [rateEdits, setRateEdits] = useState<{ [code: string]: string }>({});
  
  const [previousFixedRates, setPreviousFixedRates] = useState<{ [code: string]: number }>(() => {
    const saved = localStorage.getItem('tender_previous_fixed_rates');
    return saved ? JSON.parse(saved) : {};
  });

  const saveFixedRateToMemory = (code: string, rate: number) => {
    const defaultRates = getDefaultRatesMap(tenderInfo.baseCurrency);
    const predefinedVal = defaultRates[code]?.rate;
    if (predefinedVal !== undefined && rate !== predefinedVal && rate > 0) {
      const updated = { ...previousFixedRates, [code]: rate };
      setPreviousFixedRates(updated);
      localStorage.setItem('tender_previous_fixed_rates', JSON.stringify(updated));
    }
  };

  const [rememberedCategories, setRememberedCategories] = useState<string[]>(() => {
    const saved = localStorage.getItem('tender_custom_categories');
    return saved ? JSON.parse(saved) : [];
  });

  const registerRememberedCategory = (cat: string) => {
    const trimmed = cat.trim();
    if (!trimmed) return;
    const isStandard = CATEGORIES.some(c => c.toLowerCase() === trimmed.toLowerCase());
    const isRemembered = rememberedCategories.some(c => c.toLowerCase() === trimmed.toLowerCase());
    if (!isStandard && !isRemembered) {
      const formatted = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
      const updated = [...rememberedCategories, formatted];
      setRememberedCategories(updated);
      localStorage.setItem('tender_custom_categories', JSON.stringify(updated));
    }
  };

  const [showLogisticsCustoms, setShowLogisticsCustoms] = useState<boolean>(false);

  // Searching, filtering, and sorting pipeline
  const [gridSearch, setGridSearch] = useState('');
  const [gridCategoryFilter, setGridCategoryFilter] = useState('ALL');
  const [gridSortField, setGridSortField] = useState<'NONE' | 'PART_NUMBER' | 'PRICE' | 'TOTAL'>('NONE');
  const [gridSortOrder, setGridSortOrder] = useState<'ASC' | 'DESC'>('ASC');

  // Templates Persistence
  const [savedTemplates, setSavedTemplates] = useState<{ id: string; name: string; date: string; items: LineItem[] }[]>(() => {
    const saved = localStorage.getItem('tender_saved_templates');
    return saved ? JSON.parse(saved) : [];
  });
  const [newTemplateName, setNewTemplateName] = useState('');
  const [showTemplatePanel, setShowTemplatePanel] = useState(false);

  // PDF Preview & Print Portal Overlay control
  const [showPrintModal, setShowPrintModal] = useState(false);

  // Print Portal Custom configuration choices
  const [printDocTitle, setPrintDocTitle] = useState('OFFICIAL TENDER QUOTATION / COMMERCIAL BID');
  const [printClientCompany, setPrintClientCompany] = useState('The Honorable Client Procurement Committee');
  const [printValidity, setPrintValidity] = useState('Valid for 60 working days from date of tender registration');
  const [printDeliverySettings, setPrintDeliverySettings] = useState('Exworks Global Warehouse Logistics Hub Delivery');
  const [printColorTheme, setPrintColorTheme] = useState<'DARK_BLUE' | 'SLATE' | 'EMERALD'>('DARK_BLUE');

  // Live states for dynamic currencies list management (add, delete, reorder)
  const [activeCurrenciesList, setActiveCurrenciesList] = useState<SavedCurrency[]>(() => getSavedCurrencies());
  const [currAdminTab, setCurrAdminTab] = useState<'RATES' | 'MANAGE'>('RATES');
  const [selectedPresetCode, setSelectedPresetCode] = useState<string>('CUSTOM');
  const [newCurrCode, setNewCurrCode] = useState('');
  const [newCurrName, setNewCurrName] = useState('');
  const [newCurrSymbol, setNewCurrSymbol] = useState('');
  const [newCurrRate, setNewCurrRate] = useState('');

  // --- EXCEL SPREADSHEET STATE VARIABLES ---
  const [selectionType, setSelectionType] = useState<'cell' | 'row' | 'col' | 'none'>('none');
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [selectedCols, setSelectedCols] = useState<Set<string>>(new Set());
  const [selectionStart, setSelectionStart] = useState<{ rowIdx: number; colIdx: number } | null>(null);
  const [selectionEnd, setSelectionEnd] = useState<{ rowIdx: number; colIdx: number } | null>(null);
  const [isDraggingSelection, setIsDraggingSelection] = useState<boolean>(false);
  const [dragFillStart, setDragFillStart] = useState<{ rowIdx: number; colIdx: number } | null>(null);
  const [dragFillEnd, setDragFillEnd] = useState<{ rowIdx: number; colIdx: number } | null>(null);
  const [isDraggingFill, setIsDraggingFill] = useState<boolean>(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; rowIdx: number; colKey: string } | null>(null);
  const [customCols, setCustomCols] = useState<{ key: string; label: string }[]>(() => {
    const saved = localStorage.getItem('tender_custom_spreadsheet_columns');
    return saved ? JSON.parse(saved) : [];
  });
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(new Set());
  const [frozenCols, setFrozenCols] = useState<string[]>(['code']); // Part number is frozen/sticky by default
  const [columnOrder, setColumnOrder] = useState<string[]>([]);

  // Page-level undo/redo stacks
  const [historyStack, setHistoryStack] = useState<LineItem[][]>([]);
  const [redoStack, setRedoStack] = useState<LineItem[][]>([]);

  // Smart Importer interface state
  const [showSmartImporter, setShowSmartImporter] = useState<boolean>(false);
  const [importerRawText, setImporterRawText] = useState<string>('');
  const [importerDelimiter, setImporterDelimiter] = useState<string>('auto');
  const [importerHasHeader, setImporterHasHeader] = useState<boolean>(true);
  const [importerMappings, setImporterMappings] = useState<string[]>([]);
  const [importerOverwrite, setImporterOverwrite] = useState<boolean>(false);

  // Bulk edit controller floating bar
  const [showBulkEditPanel, setShowBulkEditPanel] = useState<boolean>(false);
  const [bulkEditVal, setBulkEditVal] = useState<string>('');
  const [bulkEditAction, setBulkEditAction] = useState<string>('replace');

  // Multi-column resizer lookup widths state Map
  const [colWidths, setColWidths] = useState<{ [key: string]: number }>({
    code: 180,
    description: 280,
    manufacturer: 150,
    category: 140,
    currency: 110,
    packingType: 120,
    packSize: 80,
    quantity: 90,
    manufacturerQty: 100,
    localUnitCost: 120,
    unitExworkLocal: 120,
    localTotalCost: 130,
    exchangeRate: 100,
    shippingFee: 110,
    clearanceFee: 110,
    unitLandedBase: 125,
    baseTotalCost: 140,
    markupPercent: 90,
    unitSellingPrice: 130,
    totalSellingPrice: 140,
  });

  // --- SHEET COMPLIANT GRID ACTIONS ---

  // Save historical snapshot
  const pushToHistory = (currentItems: LineItem[]) => {
    setHistoryStack(prev => [...prev, JSON.parse(JSON.stringify(currentItems))].slice(-50));
    setRedoStack([]); // reset redo on write
  };

  const handleUndo = () => {
    if (historyStack.length === 0) return;
    const previous = historyStack[historyStack.length - 1];
    setRedoStack(prev => [...prev, JSON.parse(JSON.stringify(items))]);
    setHistoryStack(prev => prev.slice(0, -1));
    onUpdateItems(previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistoryStack(prev => [...prev, JSON.parse(JSON.stringify(items))]);
    setRedoStack(prev => prev.slice(0, -1));
    onUpdateItems(next);
  };

  // Safe dynamic columns builder
  const GRID_COLUMNS = React.useMemo(() => {
    const baseCols = [
      { key: 'code', label: 'Part Number', editable: true, defaultWidth: 180 },
      { key: 'description', label: 'Item Description', editable: true, defaultWidth: 280 },
      { key: 'manufacturer', label: 'Manufacturer Name', editable: true, defaultWidth: 150 },
      { key: 'category', label: 'Cost Category', editable: true, defaultWidth: 140 },
      { key: 'currency', label: 'Original Currency', editable: true, defaultWidth: 110 },
      { key: 'packingType', label: 'Packing Option / UOM', editable: true, defaultWidth: 120 },
      { key: 'packSize', label: 'Pack Size', editable: true, type: 'number', defaultWidth: 80 },
      { key: 'quantity', label: 'Tender Qty', editable: true, type: 'number', defaultWidth: 90 },
      { key: 'manufacturerQty', label: 'Mfr Qty', editable: true, type: 'number', defaultWidth: 100 },
      { key: 'localUnitCost', label: 'Pack Cost (Local)', editable: true, type: 'number', defaultWidth: 120 },
      { key: 'unitExworkLocal', label: 'Unit Exwork (Local)', editable: true, type: 'number', defaultWidth: 120 },
      { key: 'localTotalCost', label: 'Exwork Cost (Local)', readOnly: true, defaultWidth: 130 },
      { key: 'exchangeRate', label: 'Rate Override', editable: true, type: 'number', defaultWidth: 100 },
    ];

    if (showLogisticsCustoms) {
      baseCols.push(
        { key: 'shippingFee', label: 'Logistics', editable: true, type: 'number', defaultWidth: 110 },
        { key: 'clearanceFee', label: 'Customs', editable: true, type: 'number', defaultWidth: 110 }
      );
    }

    baseCols.push(
      { key: 'unitLandedBase', label: 'Landed Cost', readOnly: true, defaultWidth: 125 },
      { key: 'baseTotalCost', label: 'Total Landed Cost', readOnly: true, defaultWidth: 140 },
      { key: 'markupPercent', label: 'Markup %', editable: true, type: 'number', defaultWidth: 90 },
      { key: 'unitSellingPrice', label: 'Unit Selling Price', editable: true, type: 'number', defaultWidth: 130 },
      { key: 'totalSellingPrice', label: 'Total Selling Price', editable: true, type: 'number', defaultWidth: 140 }
    );

    // Dynamic metadata column injections
    customCols.forEach(col => {
      // Splice after Cost Category
      baseCols.splice(4, 0, { key: col.key, label: col.label, editable: true, defaultWidth: 130 } as any);
    });

    return baseCols.filter(c => !hiddenCols.has(c.key));
  }, [showLogisticsCustoms, customCols, hiddenCols]);

  // Column order mapper
  const sortedColumns = React.useMemo(() => {
    const list = [...GRID_COLUMNS];
    if (columnOrder.length > 0) {
      list.sort((a, b) => {
        const idxA = columnOrder.indexOf(a.key);
        const idxB = columnOrder.indexOf(b.key);
        if (idxA === -1 && idxB === -1) return 0;
        if (idxA === -1) return 1;
        if (idxB === -1) return -1;
        return idxA - idxB;
      });
    }
    return list;
  }, [GRID_COLUMNS, columnOrder]);

  // Sticky pinning dynamic calculations
  const calculateStickyLeft = (colKey: string) => {
    if (!frozenCols.includes(colKey)) return undefined;
    let left = 48; // S.No cell takes exactly 48px
    const idx = sortedColumns.findIndex(c => c.key === colKey);
    for (let i = 0; i < idx; i++) {
      const prevCol = sortedColumns[i];
      if (frozenCols.includes(prevCol.key)) {
        left += colWidths[prevCol.key] || prevCol.defaultWidth || 120;
      }
    }
    return left;
  };

  const calculateTableMinWidth = () => {
    let total = 48 + 80; // S.No + Row float actions
    sortedColumns.forEach(col => {
      total += colWidths[col.key] || col.defaultWidth || 120;
    });
    return `${Math.max(1950, total)}px`;
  };

  const getCellValue = (item: LineItemCalculated, key: string): string => {
    if (key === 'unitLandedBase') {
      return String(parseFloat((item.baseTotalCost / (item.quantity || 1)).toFixed(4)));
    }
    if (key === 'unitExworkLocal') {
      return String(parseFloat((item.localUnitCost / (item.packSize || 1)).toFixed(4)));
    }
    if (key === 'manufacturerQty') {
      return String(Math.ceil(item.quantity / (item.packSize || 1)));
    }
    return String((item as any)[key] ?? '');
  };

  const updateItemFieldValue = (item: any, key: string, val: string) => {
    if (key === 'quantity') {
      item.quantity = Math.max(1, parseInt(val) || 1);
    } else if (key === 'localUnitCost') {
      item.localUnitCost = Math.max(0, parseFloat(val) || 0);
    } else if (key === 'packSize') {
      item.packSize = Math.max(1, parseInt(val) || 1);
    } else if (key === 'markupPercent') {
      item.markupPercent = parseFloat(val) || 0;
    } else if (key === 'exchangeRate') {
      item.exchangeRate = Math.max(0, parseFloat(val) || 1);
    } else if (key === 'shippingFee') {
      item.shippingFee = Math.max(0, parseFloat(val) || 0);
    } else if (key === 'clearanceFee') {
      item.clearanceFee = Math.max(0, parseFloat(val) || 0);
    } else if (key === 'unitExworkLocal') {
      const uExwork = Math.max(0, parseFloat(val) || 0);
      item.localUnitCost = uExwork * (item.packSize || 1);
    } else if (key === 'manufacturerQty') {
      const mQty = Math.max(1, parseInt(val) || 1);
      item.quantity = Math.round(mQty * (item.packSize || 1));
    } else if (key === 'unitSellingPrice') {
      // Recalculates approximate markup based on change
      const targetS = Math.max(0, parseFloat(val) || 0);
      const isCalculated = calculatedItems?.find(c => c.id === item.id);
      if (isCalculated && isCalculated.baseTotalCost > 0) {
        const totalEstimatedS = targetS * isCalculated.quantity;
        item.markupPercent = parseFloat((((totalEstimatedS / isCalculated.baseTotalCost) - 1) * 100).toFixed(4));
      }
    } else if (key === 'totalSellingPrice') {
      const targetT = Math.max(0, parseFloat(val) || 0);
      const isCalculated = calculatedItems?.find(c => c.id === item.id);
      if (isCalculated && isCalculated.baseTotalCost > 0) {
        item.markupPercent = parseFloat((((targetT / isCalculated.baseTotalCost) - 1) * 100).toFixed(4));
      }
    } else {
      item[key] = val;
    }
  };

  // Clipboard Copiers
  const handleCopySelectedCells = () => {
    let tsvLines: string[] = [];
    if (selectionType === 'row') {
      const sortedRowIdxs = Array.from(selectedRows).map(Number).sort((a, b) => a - b);
      sortedRowIdxs.forEach(rIdx => {
        const item = displayedItems[rIdx];
        if (item) {
          const line = sortedColumns.map(col => getCellValue(item, col.key)).join('\t');
          tsvLines.push(line);
        }
      });
    } else if (selectionType === 'col') {
      const colKeys = Array.from(selectedCols).map(String);
      displayedItems.forEach(item => {
        const line = colKeys.map(k => getCellValue(item, k)).join('\t');
        tsvLines.push(line);
      });
    } else if (selectionStart && selectionEnd) {
      const minRow = Math.min(selectionStart.rowIdx, selectionEnd.rowIdx);
      const maxRow = Math.max(selectionStart.rowIdx, selectionEnd.rowIdx);
      const minColIdx = Math.min(selectionStart.colIdx, selectionEnd.colIdx);
      const maxColIdx = Math.max(selectionStart.colIdx, selectionEnd.colIdx);

      for (let r = minRow; r <= maxRow; r++) {
        const item = displayedItems[r];
        if (item) {
          let linePart: string[] = [];
          for (let c = minColIdx; c <= maxColIdx; c++) {
            linePart.push(getCellValue(item, sortedColumns[c].key));
          }
          tsvLines.push(linePart.join('\t'));
        }
      }
    }

    const clipboardStr = tsvLines.join('\n');
    if (clipboardStr) {
      navigator.clipboard.writeText(clipboardStr);
    }
  };

  const handleCutSelectedCells = () => {
    handleCopySelectedCells();
    handleClearSelectedCells();
  };

  const handleClearSelectedCells = () => {
    pushToHistory(items);
    const updated = [...items];

    if (selectionType === 'row') {
      selectedRows.forEach(rIdx => {
        const displayedTarget = displayedItems[rIdx];
        if (displayedTarget) {
          const origIdx = items.findIndex(it => it.id === displayedTarget.id);
          if (origIdx !== -1) {
            updated[origIdx] = {
              ...updated[origIdx],
              code: '',
              description: '',
              localUnitCost: 0,
              manufacturer: '',
            };
          }
        }
      });
    } else if (selectionType === 'col') {
      const colKeys = Array.from(selectedCols).map(String);
      displayedItems.forEach(disp => {
        const origIdx = items.findIndex(it => it.id === disp.id);
        if (origIdx !== -1) {
          const item = { ...updated[origIdx] };
          colKeys.forEach(k => {
            const colObj = sortedColumns.find(c => c.key === k);
            if (colObj && colObj.editable && !colObj.readOnly) {
              updateItemFieldValue(item, k, '');
            }
          });
          updated[origIdx] = item;
        }
      });
    } else if (selectionStart && selectionEnd) {
      const minRow = Math.min(selectionStart.rowIdx, selectionEnd.rowIdx);
      const maxRow = Math.max(selectionStart.rowIdx, selectionEnd.rowIdx);
      const minColIdx = Math.min(selectionStart.colIdx, selectionEnd.colIdx);
      const maxColIdx = Math.max(selectionStart.colIdx, selectionEnd.colIdx);

      const colKeys = sortedColumns.slice(minColIdx, maxColIdx + 1).map(c => c.key);

      for (let r = minRow; r <= maxRow; r++) {
        const disp = displayedItems[r];
        if (disp) {
          const origIdx = items.findIndex(it => it.id === disp.id);
          if (origIdx !== -1) {
            const item = { ...updated[origIdx] };
            colKeys.forEach(k => {
              const colObj = sortedColumns.find(c => c.key === k);
              if (colObj && colObj.editable && !colObj.readOnly) {
                if (k === 'quantity' || k === 'packSize' || k === 'exchangeRate') {
                  updateItemFieldValue(item, k, '1');
                } else if (k === 'localUnitCost' || k === 'shippingFee' || k === 'clearanceFee') {
                  updateItemFieldValue(item, k, '0');
                } else {
                  updateItemFieldValue(item, k, '');
                }
              }
            });
            updated[origIdx] = item;
          }
        }
      }
    }

    onUpdateItems(updated);
  };

  const pasteTSVData = (text: string) => {
    const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0 || l !== '');
    if (lines.length === 0) return;

    const startRowIdx = selectionStart ? selectionStart.rowIdx : 0;
    const startColIdx = selectionStart ? selectionStart.colIdx : 0;

    const updated = [...items];

    lines.forEach((line, rOffset) => {
      const cells = line.split('\t');
      const targetRowIdx = startRowIdx + rOffset;

      if (targetRowIdx >= updated.length) {
        // Auto append new rows!
        const newItem: LineItem = {
          id: Math.random().toString(36).substring(2, 9),
          code: `ITEM-${String(updated.length + 1).padStart(3, '0')}`,
          description: 'New Costing Line Item',
          category: 'Equipment',
          currency: tenderInfo.baseCurrency,
          quantity: 1,
          localUnitCost: 0,
          exchangeRate: customRates[tenderInfo.baseCurrency] || 1,
          shippingFee: 0,
          clearanceFee: 0,
          markupPercent: 15,
          manufacturer: '',
        };
        updated.push(newItem);
      }

      // Check if this looks like manufacturer smart data (Part Number | Description | Price)
      // to trigger fields auto mapping!
      const isMfrData = cells.length === 3 && 
                         /^[a-zA-Z0-9\-_./]+$/.test(cells[0].trim()) && 
                         !isNaN(parseFloat(cells[2].trim().replace(/[^0-9.]/g, '')));

      const item = { ...updated[targetRowIdx] };

      if (isMfrData) {
        // Autofill matching elements
        item.code = cells[0].trim().toUpperCase();
        item.description = cells[1].trim();
        item.localUnitCost = parseFloat(cells[2].trim().replace(/[^0-9.]/g, '')) || 0;
      } else {
        cells.forEach((cellVal, cOffset) => {
          const targetColIdx = startColIdx + cOffset;
          if (targetColIdx < sortedColumns.length) {
            const col = sortedColumns[targetColIdx];
            if (col.editable && !col.readOnly) {
              updateItemFieldValue(item, col.key, cellVal.trim());
            }
          }
        });
      }

      updated[targetRowIdx] = item;
    });

    onUpdateItems(updated);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText) return;
      pushToHistory(items);
      pasteTSVData(clipText);
    } catch (err) {
      console.error("Failed to read clipboard text async", err);
    }
  };

  // Keyboard shortcut actions for spreadsheet
  const handleFillDown = () => {
    if (!selectionStart || !selectionEnd) return;
    pushToHistory(items);

    const minRow = Math.min(selectionStart.rowIdx, selectionEnd.rowIdx);
    const maxRow = Math.max(selectionStart.rowIdx, selectionEnd.rowIdx);
    const minColIdx = Math.min(selectionStart.colIdx, selectionEnd.colIdx);
    const maxColIdx = Math.max(selectionStart.colIdx, selectionEnd.colIdx);

    if (minRow === maxRow) return;

    const updated = [...items];
    const sourceDisp = displayedItems[minRow];
    if (!sourceDisp) return;

    const colKeys = sortedColumns.slice(minColIdx, maxColIdx + 1).map(c => c.key);

    for (let r = minRow + 1; r <= maxRow; r++) {
      const targetDisp = displayedItems[r];
      if (targetDisp) {
        const origIdx = items.findIndex(it => it.id === targetDisp.id);
        if (origIdx !== -1) {
          const item = { ...updated[origIdx] };
          colKeys.forEach((k) => {
            const colObj = sortedColumns.find(c => c.key === k);
            if (colObj && colObj.editable && !colObj.readOnly) {
              const valStr = getCellValue(sourceDisp, k);
              updateItemFieldValue(item, k, valStr);
            }
          });
          updated[origIdx] = item;
        }
      }
    }
    onUpdateItems(updated);
  };

  // Grid interactive range selection click-dragging
  const handleCellMouseDown = (rowIdx: number, colIdx: number, e: React.MouseEvent) => {
    if (e.shiftKey && selectionStart) {
      setSelectionType('cell');
      setSelectionEnd({ rowIdx, colIdx });
      setSelectedRows(new Set());
      setSelectedCols(new Set());
    } else {
      setSelectionType('cell');
      setSelectionStart({ rowIdx, colIdx });
      setSelectionEnd({ rowIdx, colIdx });
      setSelectedRows(new Set());
      setSelectedCols(new Set());
      setIsDraggingSelection(true);
    }
  };

  const handleCellMouseEnter = (rowIdx: number, colIdx: number) => {
    if (isDraggingSelection) {
      setSelectionEnd({ rowIdx, colIdx });
    } else if (isDraggingFill && dragFillStart) {
      setDragFillEnd({ rowIdx, colIdx });
    }
  };

  // Drag visual-box border highlighting
  const isCellSelected = (rowIdx: number, colKey: string) => {
    if (selectionType === 'row') {
      return selectedRows.has(rowIdx);
    }
    if (selectionType === 'col') {
      return selectedCols.has(colKey);
    }
    if (selectionType === 'cell' && selectionStart && selectionEnd) {
      const colIdx = sortedColumns.findIndex(c => c.key === colKey);
      const minRow = Math.min(selectionStart.rowIdx, selectionEnd.rowIdx);
      const maxRow = Math.max(selectionStart.rowIdx, selectionEnd.rowIdx);
      const minColIdx = Math.min(selectionStart.colIdx, selectionEnd.colIdx);
      const maxColIdx = Math.max(selectionStart.colIdx, selectionEnd.colIdx);

      return rowIdx >= minRow && rowIdx <= maxRow && colIdx >= minColIdx && colIdx <= maxColIdx;
    }
    return false;
  };

  // Auto-fill Drag Handle Corner actions
  const handleDragFillStart = (rowIdx: number, colIdx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setIsDraggingFill(true);
    setDragFillStart({ rowIdx, colIdx });
    setDragFillEnd({ rowIdx, colIdx });
  };

  const handleApplyDragFill = () => {
    if (!selectionStart || !selectionEnd || !dragFillEnd) return;
    pushToHistory(items);

    const minRow = Math.min(selectionStart.rowIdx, selectionEnd.rowIdx);
    const maxRow = Math.max(selectionStart.rowIdx, selectionEnd.rowIdx);
    const minColIdx = Math.min(selectionStart.colIdx, selectionEnd.colIdx);
    const maxColIdx = Math.max(selectionStart.colIdx, selectionEnd.colIdx);

    const targetEndRow = dragFillEnd.rowIdx;
    if (targetEndRow <= maxRow) return;

    const updated = [...items];
    const sourceRowCount = maxRow - minRow + 1;

    for (let r = maxRow + 1; r <= targetEndRow; r++) {
      const sourceOffset = (r - (maxRow + 1)) % sourceRowCount;
      const sourceRowIdx = minRow + sourceOffset;
      const srcDisp = displayedItems[sourceRowIdx];
      const targetDisp = displayedItems[r];

      if (srcDisp && targetDisp) {
        const srcOrigIdx = items.findIndex(it => it.id === srcDisp.id);
        const tgtOrigIdx = items.findIndex(it => it.id === targetDisp.id);

        if (srcOrigIdx !== -1 && tgtOrigIdx !== -1) {
          const srcItem = updated[srcOrigIdx];
          const tgtItem = { ...updated[tgtOrigIdx] };

          for (let c = minColIdx; c <= maxColIdx; c++) {
            const col = sortedColumns[c];
            if (col.editable && !col.readOnly) {
              const k = col.key;
              const srcValStr = getCellValue(srcDisp, k);

              // Auto-increment series if serial format code (ITEM-001 -> ITEM-002 -> ITEM-003)
              if (k === 'code' && /^(.*?)(\d+)$/.test(srcValStr)) {
                const match = srcValStr.match(/^(.*?)(\d+)$/);
                if (match) {
                  const prefix = match[1];
                  const numStr = match[2];
                  const step = Math.floor((r - minRow) / sourceRowCount);
                  const nextNum = parseInt(numStr) + step;
                  const paddedNextNum = String(nextNum).padStart(numStr.length, '0');
                  tgtItem.code = prefix + paddedNextNum;
                }
              } else {
                updateItemFieldValue(tgtItem, k, srcValStr);
              }
            }
          }
          updated[tgtOrigIdx] = tgtItem;
        }
      }
    }

    onUpdateItems(updated);
  };

  const handleSelectAllCells = () => {
    setSelectionType('cell');
    setSelectionStart({ rowIdx: 0, colIdx: 0 });
    setSelectionEnd({ rowIdx: displayedItems.length - 1, colIdx: sortedColumns.length - 1 });
    setSelectedRows(new Set());
    setSelectedCols(new Set());
  };

  // Row operations
  const handleInsertRow = (rowIdx: number, placement: 'ABOVE' | 'BELOW') => {
    pushToHistory(items);
    const targetIdx = placement === 'ABOVE' ? rowIdx : rowIdx + 1;
    const newItem: LineItem = {
      id: Math.random().toString(36).substring(2, 9),
      code: `ITEM-${String(items.length + 1).padStart(3, '0')}`,
      description: 'New Costing Line Item',
      category: 'Equipment',
      currency: tenderInfo.baseCurrency,
      quantity: 1,
      localUnitCost: 0,
      exchangeRate: customRates[tenderInfo.baseCurrency] || 1,
      shippingFee: 0,
      clearanceFee: 0,
      markupPercent: 15,
      manufacturer: '',
    };

    const updated = [...items];
    updated.splice(targetIdx, 0, newItem);
    onUpdateItems(updated);
  };

  const handleDuplicateRow = (rowIdx: number) => {
    pushToHistory(items);
    const sourceDisp = displayedItems[rowIdx];
    if (!sourceDisp) return;
    const origIdx = items.findIndex(it => it.id === sourceDisp.id);
    if (origIdx === -1) return;

    const source = items[origIdx];
    const duplicated: LineItem = {
      ...JSON.parse(JSON.stringify(source)),
      id: Math.random().toString(36).substring(2, 9),
      code: source.code ? `${source.code}-DUP` : 'DUP-ITEM'
    };

    const updated = [...items];
    updated.splice(origIdx + 1, 0, duplicated);
    onUpdateItems(updated);
  };

  const handleDeleteRowIdx = (rowIdx: number) => {
    pushToHistory(items);
    const sourceDisp = displayedItems[rowIdx];
    if (!sourceDisp) return;
    const updated = items.filter(it => it.id !== sourceDisp.id);
    onUpdateItems(updated);
  };

  const handleMoveRow = (rowIdx: number, direction: 'UP' | 'DOWN') => {
    const sourceDisp = displayedItems[rowIdx];
    const targetDisp = displayedItems[direction === 'UP' ? rowIdx - 1 : rowIdx + 1];
    if (!sourceDisp || !targetDisp) return;

    const idxA = items.findIndex(it => it.id === sourceDisp.id);
    const idxB = items.findIndex(it => it.id === targetDisp.id);
    if (idxA === -1 || idxB === -1) return;

    pushToHistory(items);
    const updated = [...items];
    const temp = updated[idxA];
    updated[idxA] = updated[idxB];
    updated[idxB] = temp;
    onUpdateItems(updated);
  };

  const handleColumnResize = (colKey: string, startX: number, e: React.MouseEvent) => {
    e.preventDefault();
    const startWidth = colWidths[colKey] || 120;
    const handleMouseMove = (mvEvent: MouseEvent) => {
      const delta = mvEvent.clientX - startX;
      setColWidths(prev => ({
        ...prev,
        [colKey]: Math.max(50, startWidth + delta)
      }));
    };
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleMoveColumn = (colKey: string, direction: 'LEFT' | 'RIGHT') => {
    const currentOrder = columnOrder.length > 0 ? [...columnOrder] : sortedColumns.map(c => c.key);
    const idx = currentOrder.indexOf(colKey);
    if (idx === -1) return;
    const targetIdx = direction === 'LEFT' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= currentOrder.length) return;

    const temp = currentOrder[idx];
    currentOrder[idx] = currentOrder[targetIdx];
    currentOrder[targetIdx] = temp;
    setColumnOrder(currentOrder);
  };

  // Right-click custom context menu trigger
  const handleCellContextMenu = (e: React.MouseEvent, rowIdx: number, colKey: string) => {
    e.preventDefault();
    const x = e.clientX;
    const y = e.clientY;
    setContextMenu({ x, y, rowIdx, colKey });
  };

  const handleHeaderContextMenu = (e: React.MouseEvent, colKey: string) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, rowIdx: -1, colKey });
  };

  const handleRowHeaderContextMenu = (e: React.MouseEvent, rowIdx: number, originalIndex: number) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, rowIdx, colKey: '__ROW_HEADER__' });
  };

  // Context Menu operations
  const handleContextAction = (action: string) => {
    if (!contextMenu) return;
    const { rowIdx, colKey } = contextMenu;
    setContextMenu(null);

    // Push state to undo/redo history before executing modification
    pushToHistory(items);

    if (colKey === '__ROW_HEADER__') {
      const displayedItem = displayedItems[rowIdx];
      if (!displayedItem) return;
      const origIdx = items.findIndex(it => it.id === displayedItem.id);
      if (origIdx === -1) return;

      if (action === 'insert') {
        const newItem: LineItem = {
          id: Math.random().toString(36).substr(2, 9),
          code: '',
          description: '',
          category: '',
          quantity: 1,
          localUnitCost: 0,
          currency: tenderInfo.baseCurrency,
          exchangeRate: 1,
          shippingFee: 0,
          clearanceFee: 0,
          markupPercent: 15,
        };
        const updated = [...items];
        updated.splice(origIdx, 0, newItem);
        onUpdateItems(updated);
      } else if (action === 'duplicate') {
        const newItem: LineItem = {
          ...items[origIdx],
          id: Math.random().toString(36).substr(2, 9),
        };
        const updated = [...items];
        updated.splice(origIdx + 1, 0, newItem);
        onUpdateItems(updated);
      } else if (action === 'delete') {
        onUpdateItems(items.filter((_, i) => i !== origIdx));
      } else if (action === 'copy') {
        setSelectionType('row');
        setSelectedRows(new Set([origIdx]));
        handleCopySelectedCells();
      } else if (action === 'paste') {
        handlePasteFromClipboard();
      }
    } else if (rowIdx === -1) {
      if (action === 'freeze') {
        if (!frozenCols.includes(colKey)) {
          setFrozenCols([...frozenCols, colKey]);
        }
      } else if (action === 'unfreeze') {
        setFrozenCols(frozenCols.filter(k => k !== colKey));
      } else if (action === 'hide') {
        setHiddenCols([...hiddenCols, colKey]);
      } else if (action === 'sort_asc') {
        setGridSortField(colKey === 'code' ? 'PART_NUMBER' : colKey === 'localUnitCost' ? 'PRICE' : 'NONE');
        setGridSortOrder('ASC');
      } else if (action === 'sort_desc') {
        setGridSortField(colKey === 'code' ? 'PART_NUMBER' : colKey === 'localUnitCost' ? 'PRICE' : 'NONE');
        setGridSortOrder('DESC');
      }
    } else {
      if (action === 'clear') {
        handleClearSelectedCells();
      } else if (action === 'copy') {
        handleCopySelectedCells();
      } else if (action === 'cut') {
        handleCutSelectedCells();
      } else if (action === 'paste') {
        handlePasteFromClipboard();
      }
    }
  };

  // Apply quick bulk edit fields to highlights
  const handleApplyBulkAction = () => {
    pushToHistory(items);
    const updated = [...items];

    let rowIndices: number[] = [];
    let colKeys: string[] = [];

    if (selectionType === 'row') {
      rowIndices = Array.from(selectedRows);
      colKeys = sortedColumns.map(c => c.key);
    } else if (selectionType === 'col') {
      rowIndices = displayedItems.map((_, idx) => idx);
      colKeys = Array.from(selectedCols);
    } else if (selectionStart && selectionEnd) {
      const minRow = Math.min(selectionStart.rowIdx, selectionEnd.rowIdx);
      const maxRow = Math.max(selectionStart.rowIdx, selectionEnd.rowIdx);
      const minColIdx = Math.min(selectionStart.colIdx, selectionEnd.colIdx);
      const maxColIdx = Math.max(selectionStart.colIdx, selectionEnd.colIdx);

      for (let r = minRow; r <= maxRow; r++) rowIndices.push(r);
      colKeys = sortedColumns.slice(minColIdx, maxColIdx + 1).map(c => c.key);
    }

    rowIndices.forEach(rIdx => {
      const disp = displayedItems[rIdx];
      if (disp) {
        const origIdx = items.findIndex(it => it.id === disp.id);
        if (origIdx !== -1) {
          const item = { ...updated[origIdx] };
          
          if (bulkEditAction === 'replace') {
            colKeys.forEach(k => {
              const colObj = sortedColumns.find(c => c.key === k);
              if (colObj && colObj.editable && !colObj.readOnly) {
                updateItemFieldValue(item, k, bulkEditVal);
              }
            });
          } else if (bulkEditAction === 'prefix') {
            colKeys.forEach(k => {
              if (k === 'code' || k === 'description') {
                item[k] = bulkEditVal + String(item[k] ?? '');
              }
            });
          } else if (bulkEditAction === 'suffix') {
            colKeys.forEach(k => {
              if (k === 'code' || k === 'description') {
                item[k] = String(item[k] ?? '') + bulkEditVal;
              }
            });
          } else if (bulkEditAction === 'discount') {
            const discPercent = parseFloat(bulkEditVal) || 0;
            const factor = 1 - (discPercent / 100);
            item.localUnitCost = parseFloat((item.localUnitCost * factor).toFixed(5));
          } else if (bulkEditAction === 'markup') {
            const markupVal = parseFloat(bulkEditVal) || 0;
            item.markupPercent = markupVal;
          } else if (bulkEditAction === 'currency') {
            item.currency = bulkEditVal;
            item.exchangeRate = customRates[bulkEditVal] || 1;
          } else if (bulkEditAction === 'manufacturer') {
            item.manufacturer = bulkEditVal;
          } else if (bulkEditAction === 'category') {
            item.category = bulkEditVal;
          }

          updated[origIdx] = item;
        }
      }
    });

    onUpdateItems(updated);
    setShowBulkEditPanel(false);
    setBulkEditVal('');
    alert(`Successfully applied bulk edit across highlighted spreadsheet range!`);
  };

  // Smart Past Importer Parsing Engine
  const handleBulkSmartImport = () => {
    if (!importerRawText.trim()) {
      alert("Please paste some data to import first.");
      return;
    }

    pushToHistory(items);
    const rawLines = importerRawText.split(/\r?\n/).filter(l => l.trim().length > 0);
    const startLineIdx = importerHasHeader ? 1 : 0;
    
    let delimiter = '\t';
    if (importerDelimiter === 'auto') {
      const firstLine = rawLines[0] || '';
      if (firstLine.includes('\t')) delimiter = '\t';
      else if (firstLine.includes(',')) delimiter = ',';
      else if (firstLine.includes(';')) delimiter = ';';
    } else if (importerDelimiter === 'comma') {
      delimiter = ',';
    } else if (importerDelimiter === 'semicolon') {
      delimiter = ';';
    }

    const newItems: LineItem[] = [];

    for (let i = startLineIdx; i < rawLines.length; i++) {
      const line = rawLines[i];
      const cells = line.split(delimiter).map(c => c.trim().replace(/^["']|["']$/g, '')); // Strip quotes
      if (cells.length === 0 || !cells[0]) continue;

      const newItem: LineItem = {
        id: Math.random().toString(36).substring(2, 9),
        code: '',
        description: '',
        category: 'Equipment',
        currency: tenderInfo.baseCurrency,
        quantity: 1,
        localUnitCost: 0,
        exchangeRate: customRates[tenderInfo.baseCurrency] || 1,
        shippingFee: 0,
        clearanceFee: 0,
        markupPercent: 15,
        manufacturer: '',
        packSize: 1,
        packingType: 'each'
      };

      cells.forEach((val, cIdx) => {
        const mappingKey = importerMappings[cIdx];
        if (mappingKey && mappingKey !== 'ignore') {
          updateItemFieldValue(newItem, mappingKey, val);
        }
      });

      if (!newItem.code) {
        newItem.code = `IMPORT-${String(newItems.length + 1).padStart(3, '0')}`;
      }
      newItems.push(newItem);
    }

    if (newItems.length > 0) {
      if (importerOverwrite) {
        onUpdateItems(newItems);
      } else {
        onUpdateItems([...items, ...newItems]);
      }
      setShowSmartImporter(false);
      setImporterRawText('');
      alert(`Imported ${newItems.length} rows successfully using dynamic headers mapping!`);
    } else {
      alert("No rows could be parsed. Check your paste data shape.");
    }
  };

  // Auto-detect dynamic headers mappings on raw paste text change
  useEffect(() => {
    if (!importerRawText) return;
    const firstLine = importerRawText.split(/\r?\n/)[0] || '';
    let delimiter = '\t';
    if (firstLine.includes('\t')) delimiter = '\t';
    else if (firstLine.includes(',')) delimiter = ',';
    else if (firstLine.includes(';')) delimiter = ';';

    const columns = firstLine.split(delimiter).map(c => c.trim().toLowerCase());
    const guesses = columns.map(col => {
      if (col.includes('part') || col.includes('code') || col.includes('sku') || col.includes('serial') || col.includes('id') || col.includes('ref')) {
        return 'code';
      }
      if (col.includes('desc') || col.includes('name') || col.includes('title') || col.includes('spec')) {
        return 'description';
      }
      if (col.includes('price') || col.includes('cost') || col.includes('exwork') || col.includes('rate') || col.includes('amount')) {
        return 'localUnitCost';
      }
      if (col.includes('qty') || col.includes('quantity') || col.includes('count')) {
        return 'quantity';
      }
      if (col.includes('mfr') || col.includes('manufacturer') || col.includes('brand')) {
        return 'manufacturer';
      }
      if (col.includes('cat') || col.includes('category') || col.includes('group')) {
        return 'category';
      }
      if (col.includes('curr') || col.includes('currency') || col.includes('money')) {
        return 'currency';
      }
      if (col.includes('pack') || col.includes('size')) {
        return 'packSize';
      }
      return 'ignore';
    });

    // Handle single-column paste guess fallback
    if (guesses.length === 1 && guesses[0] === 'ignore') {
      guesses[0] = 'code';
    }

    setImporterMappings(guesses);
  }, [importerRawText]);

  // Window mouseup listener to end cells-highlight drag selection
  useEffect(() => {
    const handleMouseUp = () => {
      setIsDraggingSelection(false);
      if (isDraggingFill) {
        setIsDraggingFill(false);
        handleApplyDragFill();
      }
    };
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, [isDraggingSelection, isDraggingFill, selectionStart, selectionEnd, dragFillEnd]);

  // Memoized search, filter, and sort result
  const displayedItems = React.useMemo(() => {
    let result = [...calculatedItems];

    // Search filter
    if (gridSearch.trim() !== '') {
      const q = gridSearch.toLowerCase();
      result = result.filter(item => 
        item.code.toLowerCase().includes(q) || 
        item.description.toLowerCase().includes(q) ||
        (item.manufacturer && item.manufacturer.toLowerCase().includes(q))
      );
    }

    // Category filter
    if (gridCategoryFilter !== 'ALL') {
      result = result.filter(item => item.category === gridCategoryFilter);
    }

    // Sorting
    if (gridSortField !== 'NONE') {
      result.sort((a, b) => {
        let valA: any = '';
        let valB: any = '';

        if (gridSortField === 'PART_NUMBER') {
          valA = a.code.toLowerCase();
          valB = b.code.toLowerCase();
        } else if (gridSortField === 'PRICE') {
          valA = a.unitSellingPrice;
          valB = b.unitSellingPrice;
        } else if (gridSortField === 'TOTAL') {
          valA = a.totalSellingPrice;
          valB = b.totalSellingPrice;
        }

        if (valA < valB) return gridSortOrder === 'ASC' ? -1 : 1;
        if (valA > valB) return gridSortOrder === 'ASC' ? 1 : -1;
        return 0;
      });
    }

    return result;
  }, [calculatedItems, gridSearch, gridCategoryFilter, gridSortField, gridSortOrder]);

  // Global window listeners for keys / native pastes
  useEffect(() => {
    const handleNativePaste = (e: ClipboardEvent) => {
      const activeEl = document.activeElement;
      // Do not block paste if focused in input or textareas
      const isSpreadsheetEl = activeEl?.closest('table') || activeEl === document.body;
      if (!isSpreadsheetEl) return;

      const text = e.clipboardData?.getData('text/plain');
      if (text) {
        e.preventDefault();
        pushToHistory(items);
        pasteTSVData(text);
      }
    };

    const handleGlobalKeys = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInput = activeEl?.tagName === 'INPUT' || activeEl?.tagName === 'SELECT' || activeEl?.tagName === 'TEXTAREA';

      if (e.key === 'Delete') {
        if (isInput && activeEl instanceof HTMLInputElement && activeEl.selectionStart !== null) {
          return;
        }
        e.preventDefault();
        handleClearSelectedCells();
      }

      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === 'c') {
          if (isInput && activeEl instanceof HTMLInputElement && activeEl.selectionStart !== activeEl.selectionEnd) {
            return;
          }
          e.preventDefault();
          handleCopySelectedCells();
        } else if (key === 'x') {
          if (isInput && activeEl instanceof HTMLInputElement && activeEl.selectionStart !== activeEl.selectionEnd) {
            return;
          }
          e.preventDefault();
          handleCutSelectedCells();
        } else if (key === 'v') {
          if (isInput && activeEl instanceof HTMLInputElement) {
            return;
          }
          e.preventDefault();
          handlePasteFromClipboard();
        } else if (key === 'd') {
          e.preventDefault();
          handleFillDown();
        } else if (key === 'z') {
          e.preventDefault();
          handleUndo();
        } else if (key === 'y') {
          e.preventDefault();
          handleRedo();
        }
      }
    };

    window.addEventListener('paste', handleNativePaste);
    window.addEventListener('keydown', handleGlobalKeys);
    return () => {
      window.removeEventListener('paste', handleNativePaste);
      window.removeEventListener('keydown', handleGlobalKeys);
    };
  }, [items, displayedItems, selectionStart, selectionEnd, selectedRows, selectedCols, selectionType]);

  // Match state
  const [lastAutoMatch, setLastAutoMatch] = useState<{
    rowId: string;
    code: string;
    tender: string;
    cost: number;
    currency: string;
  } | null>(null);

  // Collapsible Searchable Historical Quote sidebar pane
  const [showHistoryPanel, setShowHistoryPanel] = useState(true);
  const [historySearch, setHistorySearch] = useState('');
  const [historyCategory, setHistoryCategory] = useState('All');

  // Autocomplete suggestions state
  const [activeSuggestion, setActiveSuggestion] = useState<{
    rowIndex: number;
    field: 'code' | 'description';
    candidates: ManufacturerMatrixRecord[];
  } | null>(null);

  // Confidential Offline Pricelists
  interface MfrPriceSheet {
    id: string;
    fileName: string;
    manufacturerName: string;
    currency: string;
    items: {
      code: string;
      description: string;
      price: number;
      packSize: number;
      category?: string;
    }[];
  }

  const [mfrPriceSheets, setMfrPriceSheets] = useState<MfrPriceSheet[]>(() => {
    const saved = localStorage.getItem('tender_mfr_price_sheets');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('tender_mfr_price_sheets', JSON.stringify(mfrPriceSheets));
  }, [mfrPriceSheets]);

  const [showMfrPricePanel, setShowMfrPricePanel] = useState<boolean>(false);
  const [showMfrSuggestions, setShowMfrSuggestions] = useState<number | null>(null);
  const [showCategorySuggestions, setShowCategorySuggestions] = useState<number | null>(null);

  const handleApplyMatrixRecord = (rowIndex: number, record: ManufacturerMatrixRecord) => {
    const updated = [...items];
    const item = { ...updated[rowIndex] };
    
    item.code = record.partNumber;
    item.description = record.description;
    item.manufacturer = record.manufacturerName;
    item.localUnitCost = record.price;
    item.currency = record.currency;
    item.category = (record.category || item.category) as CostCategory;
    item.exchangeRate = customRates[record.currency] || 1;
    
    updated[rowIndex] = item;
    onUpdateItems(updated);
    setActiveSuggestion(null);
    
    setLastAutoMatch({
      rowId: item.id,
      code: record.partNumber,
      tender: `Manufacturer Matrix (${record.manufacturerName})`,
      cost: record.price,
      currency: record.currency
    });
  };

  const handleAddItem = () => {
    const newItem: LineItem = {
      id: Math.random().toString(36).substring(2, 9),
      code: `ITEM-${String(items.length + 1).padStart(3, '0')}`,
      description: 'New Costing Line Item',
      category: 'Equipment',
      currency: tenderInfo.baseCurrency,
      quantity: 1,
      localUnitCost: 0,
      exchangeRate: customRates[tenderInfo.baseCurrency] || 1,
      shippingFee: 0,
      clearanceFee: 0,
      markupPercent: 15,
      manufacturer: "",
    };
    onUpdateItems([...items, newItem]);
  };

  const handleTableKeyDown = (e: React.KeyboardEvent<HTMLTableSectionElement>) => {
    if (e.key === 'Tab') {
      const tbody = e.currentTarget;
      // Get all non-disabled input and select elements in the table body row-by-row
      const focusables = Array.from(
        tbody.querySelectorAll('input:not([disabled]), select:not([disabled])')
      ) as (HTMLInputElement | HTMLSelectElement)[];
      
      const activeEl = document.activeElement as any;
      if (!activeEl || !focusables.includes(activeEl)) return;

      const currentIndex = focusables.indexOf(activeEl);

      if (e.shiftKey) {
        // Shift + Tab: standard backward focus movement
        if (currentIndex > 0) {
          e.preventDefault();
          focusables[currentIndex - 1].focus();
        }
      } else {
        // Tab: standard forward focus movement
        if (currentIndex === focusables.length - 1) {
          // Reached the very last input of the very last row!
          // We prevent default tab-out, append a new blank item line, and focus it
          e.preventDefault();
          const uniqueId = Math.random().toString(36).substring(2, 9);
          const newItem: LineItem = {
            id: uniqueId,
            code: '',
            description: '',
            category: 'Equipment',
            currency: tenderInfo.baseCurrency,
            quantity: 1,
            localUnitCost: 0,
            exchangeRate: customRates[tenderInfo.baseCurrency] || 1,
            shippingFee: 0,
            clearanceFee: 0,
            markupPercent: 15,
            manufacturer: '',
            packingType: 'each',
            packSize: 1
          };
          
          onUpdateItems([...items, newItem]);

          setTimeout(() => {
            const reFetched = Array.from(
              tbody.querySelectorAll('input:not([disabled]), select:not([disabled])')
            ) as (HTMLInputElement | HTMLSelectElement)[];
            const nextFocusIndex = currentIndex + 1;
            if (reFetched[nextFocusIndex]) {
              reFetched[nextFocusIndex].focus();
            }
          }, 50);
        } else {
          // Normal next column movement, which automatically wraps to the next line at row ends!
          e.preventDefault();
          focusables[currentIndex + 1].focus();
        }
      }
    }
  };

  // Safe manual registration into the historical index!
  const handleArchiveToHistory = (item: LineItemCalculated) => {
    const entry: HistoricalQuote = {
      id: `user-hq-${Math.random().toString(36).substring(2, 7)}`,
      code: item.code,
      description: item.description,
      category: item.category,
      currency: item.currency,
      localUnitCost: item.localUnitCost,
      markupPercent: item.markupPercent,
      tenderNumber: tenderInfo.tenderNumber || "RFQ-MANUAL",
      clientName: tenderInfo.title || "Offline Bidding",
      quoteDate: new Date().toISOString().split('T')[0]
    };
    saveUserHistoricalQuote(entry);
    alert(`Successfully archived high-fidelity code [#${item.code}] into company historical database!`);
  };

  const handleInjectHistoricalQuote = (quote: HistoricalQuote) => {
    const defaultRate = customRates[quote.currency] || 1;
    const newItem: LineItem = {
      id: Math.random().toString(36).substring(2, 9),
      code: quote.code,
      description: quote.description,
      category: quote.category as CostCategory,
      currency: quote.currency,
      quantity: 1,
      localUnitCost: quote.localUnitCost,
      exchangeRate: defaultRate,
      shippingFee: 0,
      clearanceFee: 0,
      markupPercent: quote.markupPercent || 15,
      manufacturer: "",
    };
    onUpdateItems([...items, newItem]);
    
    setLastAutoMatch({
      rowId: newItem.id,
      code: quote.code,
      tender: quote.tenderNumber,
      cost: quote.localUnitCost,
      currency: quote.currency
    });
  };

  const handleRemoveItem = (id: string) => {
    onUpdateItems(items.filter(item => item.id !== id));
  };

  const handleSaveTemplate = () => {
    if (!newTemplateName.trim()) {
      alert("Please enter a name for your template.");
      return;
    }
    const newTemplate = {
      id: Math.random().toString(36).substring(2, 9),
      name: newTemplateName.trim(),
      date: new Date().toLocaleDateString(),
      items: [...items]
    };
    const updated = [...savedTemplates, newTemplate];
    setSavedTemplates(updated);
    localStorage.setItem('tender_saved_templates', JSON.stringify(updated));
    setNewTemplateName('');
    alert(`Active workspace layout saved under template "${newTemplate.name}"!`);
  };

  const handleLoadTemplate = (tpl: any) => {
    if (confirm(`Are you sure you want to load "${tpl.name}"? This will overwrite the current live Estimation workspace.`)) {
      onUpdateItems(tpl.items);
      setShowTemplatePanel(false);
    }
  };

  const handleDeleteTemplate = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Are you sure you want to delete this template draft?")) {
      const updated = savedTemplates.filter(t => t.id !== id);
      setSavedTemplates(updated);
      localStorage.setItem('tender_saved_templates', JSON.stringify(updated));
    }
  };

  const handleLocalRateToggle = (index: number, newCurrency: string) => {
    const updated = [...items];
    const defaultRate = customRates[newCurrency] || 1;
    updated[index] = {
      ...updated[index],
      currency: newCurrency,
      exchangeRate: defaultRate
    };
    onUpdateItems(updated);
  };

  const handleSellingPriceChange = (index: number, newPriceBase: number, type: 'unit' | 'total') => {
    const updated = [...items];
    const item = { ...updated[index] };
    const calculatedItem = calculatedItems[index];
    if (!calculatedItem) return;

    const baseTotalCost = calculatedItem.baseTotalCost;
    if (baseTotalCost > 0) {
      let targetTotalSelling = 0;
      if (type === 'unit') {
        targetTotalSelling = newPriceBase * calculatedItem.quantity;
      } else {
        targetTotalSelling = newPriceBase;
      }

      const targetMarkup = ((targetTotalSelling / baseTotalCost) - 1) * 100;
      item.markupPercent = parseFloat(Math.max(-99.9, targetMarkup).toFixed(4));
    }
    
    updated[index] = item;
    onUpdateItems(updated);
  };

  const handleAutoSyncAllExcelPrices = () => {
    let matchedCount = 0;
    const updated = items.map(item => {
      const codeUpper = item.code.trim().toUpperCase();
      if (!codeUpper) return item;

      for (const sheet of mfrPriceSheets) {
        const match = sheet.items.find(it => it.code.trim().toUpperCase() === codeUpper);
        if (match) {
          matchedCount++;
          return {
            ...item,
            description: match.description || item.description,
            localUnitCost: match.price,
            packSize: match.packSize || 1,
            currency: sheet.currency,
            manufacturer: sheet.manufacturerName,
            exchangeRate: customRates[sheet.currency] || 1,
            category: (match.category || item.category) as CostCategory
          };
        }
      }
      return item;
    });

    if (matchedCount > 0) {
      onUpdateItems(updated);
      alert(`Successfully synced ${matchedCount} items from your confidential price sheets!`);
    } else {
      alert("No code matches found between your costing lines and the uploaded price sheets.");
    }
  };

  const handleUploadMfrPriceList = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        
        const newSheets: MfrPriceSheet[] = [];

        workbook.SheetNames.forEach(sheetName => {
          const sheet = workbook.Sheets[sheetName];
          const rows: any[] = XLSX.utils.sheet_to_json(sheet);
          if (rows.length === 0) return;

          const firstRow = rows[0];
          let codeKey = '';
          let descKey = '';
          let priceKey = '';
          let packKey = '';

          Object.keys(firstRow).forEach(key => {
            const lowerKey = key.toLowerCase();
            if (!codeKey && (lowerKey.includes('code') || lowerKey.includes('part') || lowerKey.includes('sku') || lowerKey.includes('model') || lowerKey.includes('id') || lowerKey.includes('ref') || lowerKey.includes('serial'))) {
              codeKey = key;
            }
            if (!descKey && (lowerKey.includes('desc') || lowerKey.includes('name') || lowerKey.includes('title') || lowerKey.includes('spec') || lowerKey.includes('detail'))) {
              descKey = key;
            }
            if (!priceKey && (lowerKey.includes('price') || lowerKey.includes('cost') || lowerKey.includes('exwork') || lowerKey.includes('ex-work') || lowerKey.includes('unitprice') || lowerKey.includes('rate') || lowerKey.includes('amt') || lowerKey.includes('amount') || lowerKey.includes('val'))) {
              priceKey = key;
            }
            if (!packKey && (lowerKey.includes('pack') || lowerKey.includes('size') || lowerKey.includes('uom') || lowerKey.includes('unit'))) {
              packKey = key;
            }
          });

          if (!codeKey) codeKey = Object.keys(firstRow)[0] || '';
          if (!priceKey) {
            const numKey = Object.keys(firstRow).find(k => typeof firstRow[k] === 'number');
            priceKey = numKey || Object.keys(firstRow)[1] || '';
          }
          if (!descKey) descKey = Object.keys(firstRow).find(k => k !== codeKey && k !== priceKey) || '';

          const mfrItems = rows.map(row => {
            const code = String(row[codeKey] || '').trim();
            const description = String(row[descKey] || '').trim();
            const price = parseFloat(row[priceKey]) || 0;
            const packSize = parseInt(row[packKey]) || 1;
            const category = row['Category'] || row['category'] || undefined;

            return { code, description, price, packSize, category };
          }).filter(itm => itm.code);

          if (mfrItems.length > 0) {
            const cleanFileName = file.name.replace(/\.[^/.]+$/, "");
            const mfrName = workbook.SheetNames.length > 1 ? `${cleanFileName} (${sheetName})` : cleanFileName;
            
            newSheets.push({
              id: 'mfr-sheet-' + Math.random().toString(36).substring(2, 9),
              fileName: file.name,
              manufacturerName: mfrName,
              currency: tenderInfo.baseCurrency,
              items: mfrItems
            });
          }
        });

        if (newSheets.length > 0) {
          setMfrPriceSheets(prev => [...prev, ...newSheets]);
          alert(`Successfully imported ${newSheets.reduce((sum, s) => sum + s.items.length, 0)} items across ${newSheets.length} sheet(s) from "${file.name}"!`);
        } else {
          alert("Could not extract any valid price rows. Please ensure your Excel contains columns for Product Code and Price.");
        }
      } catch (err) {
        alert("Error parsing Excel file.");
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleFieldChange = (index: number, field: keyof LineItem, value: any) => {
    const updated = [...items];
    const item = { ...updated[index] };

    if (field === 'quantity') {
      item.quantity = Math.max(1, parseInt(value) || 1);
    } else if (field === 'localUnitCost') {
      item.localUnitCost = Math.max(0, parseFloat(value) || 0);
    } else if (field === 'exchangeRate') {
      const newRate = Math.max(0, parseFloat(value) || 0);
      item.exchangeRate = newRate;
      onUpdateRates({ ...customRates, [item.currency]: newRate });
      saveFixedRateToMemory(item.currency, newRate);
    } else if (field === 'shippingFee') {
      item.shippingFee = Math.max(0, parseFloat(value) || 0);
    } else if (field === 'clearanceFee') {
      item.clearanceFee = Math.max(0, parseFloat(value) || 0);
    } else if (field === 'markupPercent') {
      item.markupPercent = Math.max(0, parseFloat(value) || 0);
    } else if (field === 'code') {
      const typedCode = String(value).trim().toUpperCase();
      item.code = typedCode;
      
      let foundInExcel = false;
      // Search uploaded price lists first
      for (const sheet of mfrPriceSheets) {
        const match = sheet.items.find(it => it.code.toUpperCase() === typedCode);
        if (match) {
          item.description = match.description || item.description;
          item.localUnitCost = match.price;
          item.packSize = match.packSize || 1;
          item.currency = sheet.currency;
          item.manufacturer = sheet.manufacturerName;
          item.exchangeRate = customRates[sheet.currency] || 1;
          if (match.category) item.category = match.category as CostCategory;

          setLastAutoMatch({
            rowId: item.id,
            code: match.code,
            tender: `Secure Local Price Sheet: ${sheet.manufacturerName}`,
            cost: match.price,
            currency: sheet.currency
          });
          foundInExcel = true;
          break;
        }
      }

      if (!foundInExcel) {
        // Try Manufacturer Matrix second
        const mfrList = getManufacturerMatrix();
        const mfrMatch = mfrList.find(rec => rec.partNumber.toUpperCase() === typedCode);
        
        if (mfrMatch) {
          item.description = mfrMatch.description;
          item.manufacturer = mfrMatch.manufacturerName;
          item.localUnitCost = mfrMatch.price;
          item.currency = mfrMatch.currency;
          item.category = (mfrMatch.category || item.category) as CostCategory;
          item.exchangeRate = customRates[mfrMatch.currency] || 1;

          setLastAutoMatch({
            rowId: item.id,
            code: mfrMatch.partNumber,
            tender: `Manufacturer Matrix (${mfrMatch.manufacturerName})`,
            cost: mfrMatch.price,
            currency: mfrMatch.currency
          });
          foundInExcel = true;
        } else {
          // Fallback to historical quotes as third
          const historicalList = getHistoricalQuotes();
          const match = historicalList.find(hq => hq.code.toUpperCase() === typedCode);
          if (match) {
            item.description = match.description;
            item.category = match.category as CostCategory;
            item.currency = match.currency;
            item.localUnitCost = match.localUnitCost;
            item.markupPercent = match.markupPercent || item.markupPercent;
            item.exchangeRate = customRates[match.currency] || 1;

            setLastAutoMatch({
              rowId: item.id,
              code: match.code,
              tender: match.tenderNumber,
              cost: match.localUnitCost,
              currency: match.currency
            });
          }
        }
      }

      // Update Autocomplete Suggestions from Excel + Matrix
      if (typedCode.length > 0) {
        const excelMatches: any[] = [];
        mfrPriceSheets.forEach(sheet => {
          sheet.items.forEach(it => {
            if (it.code.toUpperCase().includes(typedCode)) {
              excelMatches.push({
                id: `excel-match-${sheet.id}-${it.code}`,
                partNumber: it.code,
                description: it.description,
                manufacturerName: sheet.manufacturerName,
                price: it.price,
                currency: sheet.currency,
                category: it.category
              });
            }
          });
        });

        const builtInMatches = getManufacturerMatrix().filter(rec => 
          rec.partNumber.toUpperCase().includes(typedCode)
        );

        const combined = [...excelMatches, ...builtInMatches].slice(0, 5);

        if (combined.length > 0) {
          setActiveSuggestion({
            rowIndex: index,
            field: 'code',
            candidates: combined
          });
        } else {
          setActiveSuggestion(null);
        }
      } else {
        setActiveSuggestion(null);
      }
    } else if (field === 'description') {
      const typedDesc = String(value);
      item.description = typedDesc;

      // Try exact string match against Manufacturer Matrix description
      const mfrList = getManufacturerMatrix();
      const mfrMatch = mfrList.find(rec => rec.description.toLowerCase() === typedDesc.trim().toLowerCase());
      
      if (mfrMatch) {
        item.code = mfrMatch.partNumber;
        item.manufacturer = mfrMatch.manufacturerName;
        item.localUnitCost = mfrMatch.price;
        item.currency = mfrMatch.currency;
        item.category = (mfrMatch.category || item.category) as CostCategory;
        item.exchangeRate = customRates[mfrMatch.currency] || 1;
        
        setLastAutoMatch({
          rowId: item.id,
          code: mfrMatch.partNumber,
          tender: `Manufacturer Matrix (${mfrMatch.manufacturerName})`,
          cost: mfrMatch.price,
          currency: mfrMatch.currency
        });
      }

      // Update Autocomplete Suggestions if user types > 1 character
      if (typedDesc.trim().length > 1) {
        const matches = mfrList.filter(rec => 
          rec.description.toLowerCase().includes(typedDesc.toLowerCase()) ||
          rec.partNumber.toLowerCase().includes(typedDesc.toLowerCase())
        );
        if (matches.length > 0) {
          setActiveSuggestion({
            rowIndex: index,
            field: 'description',
            candidates: matches.slice(0, 5)
          });
        } else {
          setActiveSuggestion(null);
        }
      } else {
        setActiveSuggestion(null);
      }
    } else if (field === 'category') {
      item.category = value;
      registerRememberedCategory(value);
    } else {
      (item as any)[field] = value;
    }

    updated[index] = item;
    onUpdateItems(updated);
  };

  // Global Rates Manager Modal Toggle
  const openRateModal = () => {
    const edits: { [code: string]: string } = {};
    Object.keys(customRates).forEach(code => {
      edits[code] = String(customRates[code]);
    });
    setRateEdits(edits);
    setShowRateModal(true);
  };

  const saveRateModal = () => {
    const updated: { [code: string]: number } = {};
    const defaultRates = getDefaultRatesMap(tenderInfo.baseCurrency);
    const updatedFixedRates = { ...previousFixedRates };

    Object.keys(rateEdits).forEach(code => {
      const val = Math.max(0, parseFloat(rateEdits[code]) || 0);
      updated[code] = val;

      const predefinedVal = defaultRates[code]?.rate;
      if (predefinedVal !== undefined && val !== predefinedVal && val > 0) {
        updatedFixedRates[code] = val;
      }
    });

    setPreviousFixedRates(updatedFixedRates);
    localStorage.setItem('tender_previous_fixed_rates', JSON.stringify(updatedFixedRates));
    onUpdateRates(updated);

    // Apply change retroactively to matching rows if standard
    const syncedItems = items.map(item => {
      const parentRate = updated[item.currency];
      if (parentRate !== undefined) {
        return { ...item, exchangeRate: parentRate };
      }
      return item;
    });
    onUpdateItems(syncedItems);
    setShowRateModal(false);
  };

  // Currency List Actions (Add / Remove / Reorder)
  const handleAddCurrency = () => {
    let code = newCurrCode.trim().toUpperCase();
    let name = newCurrName.trim();
    let symbol = newCurrSymbol.trim();
    let rateVal = parseFloat(newCurrRate) || 1.0;

    if (selectedPresetCode !== 'CUSTOM') {
      const preset = PRESET_CURRENCY_OPTIONS.find(p => p.code === selectedPresetCode);
      if (preset) {
        code = preset.code;
        name = preset.name;
        symbol = preset.symbol;
        rateVal = preset.rateToBaseUSD;
      }
    }

    if (!code || code.length !== 3) {
      alert("Please specify a valid 3-character ISO currency code!");
      return;
    }

    if (activeCurrenciesList.some(c => c.code === code)) {
      alert(`Currency ${code} is already configured in this session.`);
      return;
    }

    const newCurrObj: SavedCurrency = {
      code,
      name: name || `${code} currency`,
      symbol: symbol || code,
      rateToBaseUSD: rateVal
    };

    const updatedList = [...activeCurrenciesList, newCurrObj];
    saveCurrencies(updatedList);
    setActiveCurrenciesList(updatedList);

    // Sync state rates
    const nextEdits = { ...rateEdits };
    const baseObj = updatedList.find(c => c.code === tenderInfo.baseCurrency) || updatedList[0];
    const baseRateUsd = baseObj ? baseObj.rateToBaseUSD : 1;
    nextEdits[code] = String(rateVal / baseRateUsd);
    setRateEdits(nextEdits);

    // Reset inputs
    setNewCurrCode('');
    setNewCurrName('');
    setNewCurrSymbol('');
    setNewCurrRate('');
    setSelectedPresetCode('CUSTOM');
  };

  const handleDeleteCurrency = (code: string) => {
    if (code === tenderInfo.baseCurrency) {
      alert("You cannot delete the Tender Standard Base currency!");
      return;
    }
    const hasActiveItemsUsingIt = items.some(it => it.currency === code);
    if (hasActiveItemsUsingIt) {
      alert(`Cannot delete ${code} because there are cells in your active spreadsheet referencing it!`);
      return;
    }

    const updatedList = activeCurrenciesList.filter(c => c.code !== code);
    saveCurrencies(updatedList);
    setActiveCurrenciesList(updatedList);

    const nextEdits = { ...rateEdits };
    delete nextEdits[code];
    setRateEdits(nextEdits);
  };

  const handleReorderCurrency = (index: number, direction: 'UP' | 'DOWN') => {
    const updatedList = [...activeCurrenciesList];
    const targetIdx = direction === 'UP' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= updatedList.length) return;

    // Swap elements
    const temp = updatedList[index];
    updatedList[index] = updatedList[targetIdx];
    updatedList[targetIdx] = temp;

    saveCurrencies(updatedList);
    setActiveCurrenciesList(updatedList);
  };

  // 1. ONE-PAGE INTEGRATED EXCEL SPREADSHEET DOWNLOAD
  const handleExportExcel = () => {
    // Filter out blank placeholder items (blank Code and Description) so they don't clutter the exported file
    const activeItemsForExport = calculatedItems.filter(item => item.code.trim() !== '' || item.description.trim() !== '');
    const itemsToProcess = activeItemsForExport.length > 0 ? activeItemsForExport : calculatedItems;

    // Calculate summary figures
    let totalRawCostBase = 0;
    let totalShippingCostBase = 0;
    let totalClearanceCostBase = 0;
    let totalExpensesBase = 0;
    let totalProposalValueBase = 0;

    itemsToProcess.forEach(item => {
      totalRawCostBase += item.baseRawTotalCost;
      totalShippingCostBase += item.allocatedShipping;
      totalClearanceCostBase += item.allocatedClearance;
      totalExpensesBase += item.baseTotalCost;
      totalProposalValueBase += item.totalSellingPrice;
    });

    const expectedProfitBase = totalProposalValueBase - totalExpensesBase;

    // Build workbook
    const wb = XLSX.utils.book_new();

    // Setup Array-of-Arrays (AOA) for the unified sheet
    const aoa: any[][] = [
      ["CONSOLIDATED TENDER EXCEL ESTIMATION REPORT (SECURE OFFLINE)"],
      ["CONFIDENTIAL DOCUMENT — Approved for Client Proposal Share — Ready to Present"],
      [],
      ["Tender Identifier", tenderInfo.tenderNumber || "N/A", "", "TOTAL EX-WORKS COST (Base)", totalRawCostBase],
      ["Project Title", tenderInfo.title || "N/A", "", "TOTAL SHIPPING ALLOCATED (Base)", totalShippingCostBase],
      ["Issuing Authority", tenderInfo.authority || "N/A", "", "TOTAL CUSTOMS CLEARANCE (Base)", totalClearanceCostBase],
      ["Consolidated Currency", tenderInfo.baseCurrency || "USD", "", "ESTIMATED PROFIT MARGIN", expectedProfitBase],
      ["Submission Target Date", tenderInfo.expiryDate || "N/A", "", "TOTAL PROPOSAL SELLING PRICE", totalProposalValueBase],
      ["Selected Client Sector", tenderInfo.sector || "N/A", "", "PREPARED BY (AUTHOR)", tenderInfo.authorName || "N/A"],
      ["Private Site Location", tenderInfo.siteName || "N/A", "", "AUTHOR EMAIL", tenderInfo.authorEmail || "N/A"],
      ["Target Local Backup Directory", tenderInfo.localSavePath || "N/A", "", "SYSTEM SECURITY STATUS", "🔒 PASSWORD PROTECTED PORTAL"],
      [],
      [
        "Ref #",
        "Item Code / Part No.",
        "Description",
        "Manufacturer Name",
        "Cost Category",
        "Original Currency",
        "Packing Option / UOM",
        "Pack Size",
        "Tender Qty",
        "Manufacturer Qty (Packs)",
        "Pack Cost (Local)",
        "Unit Exwork (Local)",
        "Exwork (Local)",
        "Exchange Rate",
        `Exwork (${tenderInfo.baseCurrency})`,
        `Allocated Shipping (${tenderInfo.baseCurrency})`,
        `Allocated Clearance (${tenderInfo.baseCurrency})`,
        `Landed Cost (${tenderInfo.baseCurrency})`,
        `Total Landed Cost (${tenderInfo.baseCurrency})`,
        "Markup Target %",
        `Unit Selling Price (${tenderInfo.baseCurrency})`,
        `Total Selling Price (${tenderInfo.baseCurrency})`,
        `Net Profit Margin (${tenderInfo.baseCurrency})`
      ]
    ];

    // Populate data ledger rows
    itemsToProcess.forEach((item, idx) => {
      const pSize = item.packSize && item.packSize > 0 ? item.packSize : 1;
      aoa.push([
        idx + 1,
        item.code,
        item.description,
        item.manufacturer || "Generic",
        item.category,
        item.currency,
        item.packingType || "each",
        pSize,
        item.quantity,
        Math.ceil(item.quantity / pSize),
        item.localUnitCost,
        item.localUnitCost / pSize,
        item.localTotalCost,
        item.exchangeRate,
        item.baseRawTotalCost,
        item.allocatedShipping,
        item.allocatedClearance,
        item.baseTotalCost / item.quantity,
        item.baseTotalCost,
        item.markupPercent,
        item.unitSellingPrice,
        item.totalSellingPrice,
        item.profitMargin
      ]);
    });

    // Add Highlighted Grand Totals Row
    aoa.push([]);
    aoa.push([
      "GRAND SUMMARY",
      `Active Rows: ${itemsToProcess.length}`,
      "Approved Calculations Ledger",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "Totals Base:",
      totalRawCostBase,
      totalShippingCostBase,
      totalClearanceCostBase,
      "",
      totalExpensesBase,
      "",
      "",
      totalProposalValueBase,
      expectedProfitBase
    ]);

    // Exchange Rates
    aoa.push([]);
    aoa.push([]);
    aoa.push(["CRITICAL EXCHANGE RATES MATRIX (Base relative)"]);
    aoa.push(["Currency Code", `Exchange Rate (1 Unit of Foreign to ${tenderInfo.baseCurrency})`]);

    Object.keys(customRates).forEach(code => {
      aoa.push([code, customRates[code]]);
    });

    // Convert aoa to worksheet and name sheet
    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Set highly visible columns widths to prevent cut-offs in Excel
    ws['!cols'] = [
      { wch: 6 },   // Ref #
      { wch: 35 },  // Item Code (WIDENED to 35)
      { wch: 38 },  // Description
      { wch: 18 },  // Manufacturer
      { wch: 14 },  // Category
      { wch: 10 },  // Original Currency
      { wch: 14 },  // Packing Option
      { wch: 10 },  // Pack Size
      { wch: 12 },  // Tender Qty
      { wch: 14 },  // Manufacturer Qty
      { wch: 14 },  // Pack Cost Local
      { wch: 14 },  // Unit Exwork Local
      { wch: 14 },  // Exwork Local
      { wch: 14 },  // Exchange Rate
      { wch: 16 },  // Exwork Base
      { wch: 16 },  // Allocated Shipping
      { wch: 16 },  // Allocated Clearance
      { wch: 16 },  // Landed Unit Cost Base
      { wch: 18 },  // Landed Total Cost Base
      { wch: 14 },  // Markup Target %
      { wch: 16 },  // Unit Selling Price
      { wch: 18 },  // Total Selling Price
      { wch: 18 }   // Net Profit Margin
    ];

    // Build workbook and write
    XLSX.utils.book_append_sheet(wb, ws, "Tender Estimation Ledger");
    XLSX.writeFile(wb, `tender_prospectus_${tenderInfo.tenderNumber || 'rfq'}.xlsx`);
  };

  // 2. MULTI-SHEET EXCEL WORKBOOK DOWNLOAD WITH CUSTOM PRICE LISTS
  const handleExportMultiSheetExcel = () => {
    const wb = XLSX.utils.book_new();

    // Sheet A: Detailed Costing Ledger
    const activeItemsForExport = calculatedItems.filter(item => item.code.trim() !== '' || item.description.trim() !== '');
    const itemsToProcess = activeItemsForExport.length > 0 ? activeItemsForExport : calculatedItems;

    const mainEntries = itemsToProcess.map((item, idx) => {
      const pSize = item.packSize && item.packSize > 0 ? item.packSize : 1;
      return {
        "Ref #": idx + 1,
        "Item Code / Part No.": item.code,
        "Description": item.description,
        "Manufacturer Name": item.manufacturer || "Generic",
        "Cost Category": item.category,
        "Original Currency": item.currency,
        "Packing Option / UOM": item.packingType || "each",
        "Pack Size": pSize,
        "Tender Qty": item.quantity,
        "Manufacturer Qty (Packs)": Math.ceil(item.quantity / pSize),
        "Pack Cost (Local)": item.localUnitCost,
        "Unit Exwork Ratio (Local)": item.localUnitCost / pSize,
        "Total Exwork Cost (Local)": item.localTotalCost,
        "Exchange Rate Multiple": item.exchangeRate,
        [`Exwork Cost (${tenderInfo.baseCurrency})`]: item.baseRawTotalCost,
        [`Allocated Shipping (${tenderInfo.baseCurrency})`]: item.allocatedShipping,
        [`Allocated Customs Clearance (${tenderInfo.baseCurrency})`]: item.allocatedClearance,
        [`Unit Landed Cost (${tenderInfo.baseCurrency})`]: item.baseTotalCost / item.quantity,
        [`Total Landed Cost (${tenderInfo.baseCurrency})`]: item.baseTotalCost,
        "Markup Target %": item.markupPercent,
        [`Unit Selling Price (${tenderInfo.baseCurrency})`]: item.unitSellingPrice,
        [`Total Selling Price (${tenderInfo.baseCurrency})`]: item.totalSellingPrice,
        [`Net Margin Profit (${tenderInfo.baseCurrency})`]: item.profitMargin
      };
    });
    const wsMain = XLSX.utils.json_to_sheet(mainEntries);
    
    // Set column widths for main sheet in multi-sheet excel as well
    wsMain['!cols'] = [
      { wch: 6 },   // Ref #
      { wch: 35 },  // Item Code (WIDENED to 35)
      { wch: 38 },  // Description
      { wch: 18 },  // Manufacturer Name
      { wch: 14 },  // Cost Category
      { wch: 10 },  // Original Currency
      { wch: 14 },  // Packing Option / UOM
      { wch: 8 },   // Pack Size
      { wch: 12 },  // Tender Qty
      { wch: 14 },  // Manufacturer Qty (Packs)
      { wch: 14 },  // Pack Cost (Local)
      { wch: 14 },  // Unit Exwork Ratio
      { wch: 14 },  // Total Exwork Cost (Local)
      { wch: 14 },  // Exchange Rate Multiple
      { wch: 16 },  // Exwork Cost (Base)
      { wch: 16 },  // Allocated Shipping
      { wch: 16 },  // Allocated Customs Clearance
      { wch: 16 },  // Unit Landed Cost (Base)
      { wch: 18 },  // Total Landed Cost (Base)
      { wch: 14 },  // Markup Target %
      { wch: 16 },  // Unit Selling Price
      { wch: 18 },  // Total Selling Price
      { wch: 18 }   // Net Margin Profit
    ];

    XLSX.utils.book_append_sheet(wb, wsMain, "Detailed Costing Ledger");

    // Sheet B: Project Tender Specs
    const specEntries = [
      { "Bidding Parameter": "Tender Identifier Reference", "Stated Specification": tenderInfo.tenderNumber },
      { "Bidding Parameter": "Project/Tender Title", "Stated Specification": tenderInfo.title },
      { "Bidding Parameter": "Issuing Authority Name", "Stated Specification": tenderInfo.authority },
      { "Bidding Parameter": "Submission Target Date", "Stated Specification": tenderInfo.expiryDate },
      { "Bidding Parameter": "Sector Jurisdiction", "Stated Specification": tenderInfo.sector || "N/A" },
      { "Bidding Parameter": "Private Site Location", "Stated Specification": tenderInfo.siteName || "N/A" },
      { "Bidding Parameter": "Ledger Representative Base Currency", "Stated Specification": tenderInfo.baseCurrency },
      { "Bidding Parameter": "Logistics Allocation Schema", "Stated Specification": tenderInfo.shippingAllocation },
      { "Bidding Parameter": "Clearance Allocation Schema", "Stated Specification": tenderInfo.clearanceAllocation },
      { "Bidding Parameter": "Global Allocated Shipping Pool Cost", "Stated Specification": tenderInfo.globalShippingValue || tenderInfo.globalShippingFee },
      { "Bidding Parameter": "Global Allocated Clearance Pool Cost", "Stated Specification": tenderInfo.globalClearanceValue || tenderInfo.globalClearanceFee },
      { "Bidding Parameter": "Lead Project Estimator", "Stated Specification": tenderInfo.authorName || "N/A" },
      { "Bidding Parameter": "Estimator Safe Email Contact", "Stated Specification": tenderInfo.authorEmail || "N/A" }
    ];
    const wsSpecs = XLSX.utils.json_to_sheet(specEntries);
    XLSX.utils.book_append_sheet(wb, wsSpecs, "Project Tender Specs");

    // Sheet C: Exchange Rates Matrix
    const conversionMatrix = Object.keys(customRates).map(code => {
      const matchRate = getCurrencyRatesForBase(tenderInfo.baseCurrency).find(c => c.code === code);
      return {
        "Currency Code": code,
        "Standard Name": matchRate?.name || "Foreign Exchange",
        "Format Symbol": matchRate?.symbol || "",
        [`Conversion Factor [1 Foreign unit to ${tenderInfo.baseCurrency}]`]: customRates[code]
      };
    });
    const wsConversion = XLSX.utils.json_to_sheet(conversionMatrix);
    XLSX.utils.book_append_sheet(wb, wsConversion, "Exchange Rates Matrix");

    // Sheets D+: Custom Loaded Price Lists
    mfrPriceSheets.forEach((sheet, index) => {
      const customSheetData = sheet.items.map(it => ({
        "Part Number / Item Code": it.code,
        "Description Detail": it.description,
        "Exworks Price (Local)": it.price,
        "Reference Pack Size": it.packSize || 1,
        "Assigned Currency": sheet.currency,
        "Manufacturer Owner": sheet.manufacturerName
      }));
      const wsCustom = XLSX.utils.json_to_sheet(customSheetData);
      const safeSheetName = `${sheet.manufacturerName.replace(/[:\\/?*\[\]]/g, "_")}`.slice(0, 31) || `Mfr_Pricelist_${index+1}`;
      XLSX.utils.book_append_sheet(wb, wsCustom, safeSheetName);
    });

    XLSX.writeFile(wb, `tender_prospectus_multisheet_${tenderInfo.tenderNumber || 'rfq'}.xlsx`);
  };

  // Import JSON / CSV parser triggers
  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed)) {
          // Quick shape validation
          const valid = parsed.map((it: any, index) => ({
            id: it.id || Math.random().toString(36).substring(2, 9),
            code: it.code || `ITEM-${String(index + 1).padStart(3, '0')}`,
            description: it.description || 'Imported Line Item',
            category: (CATEGORIES.includes(it.category) ? it.category : 'Equipment') as CostCategory,
            currency: it.currency || tenderInfo.baseCurrency,
            quantity: Math.max(1, parseInt(it.quantity) || 1),
            localUnitCost: Math.max(0, parseFloat(it.localUnitCost) || 0),
            exchangeRate: Math.max(0, parseFloat(it.exchangeRate) || 1),
            shippingFee: Math.max(0, parseFloat(it.shippingFee) || 0),
            clearanceFee: Math.max(0, parseFloat(it.clearanceFee) || 0),
            markupPercent: Math.max(0, parseFloat(it.markupPercent) || 15)
          }));
          onUpdateItems(valid);
        } else {
          alert("Invalid shape! Expecting a JSON array of cost items.");
        }
      } catch (err) {
        alert("Failed to parse JSON file.");
      }
    };
    reader.readAsText(file);
  };

  const handleReset = () => {
    if (window.confirm("Are you sure you want to reset and clear the entire cost table?")) {
      onUpdateItems([]);
    }
  };

  const renderSpreadsheetCell = (
    item: LineItemCalculated, 
    index: number, 
    originalIndex: number, 
    col: any,
    colIdx: number
  ) => {
    const key = col.key;
    const packSizeValue = item.packSize && item.packSize > 0 ? item.packSize : 1;
    const manufacturerQty = Math.ceil(item.quantity / packSizeValue);
    const unitExworkLocal = item.localUnitCost / packSizeValue;
    const unitLandedBase = item.baseTotalCost / item.quantity;

    // Excel Autofill Drag handle Corner box
    const isBottomRightSelectionCell = selectionType === 'cell' && selectionEnd && selectionStart && 
      index === Math.max(selectionStart.rowIdx, selectionEnd.rowIdx) && 
      colIdx === Math.max(selectionStart.colIdx, selectionEnd.colIdx);

    const cornerDragElement = isBottomRightSelectionCell && (
      <div 
        onMouseDown={(e) => handleDragFillStart(index, colIdx, e)}
        className="absolute bottom-[-4px] right-[-4px] w-2.5 h-2.5 bg-indigo-700 border border-white cursor-crosshair z-30 shadow-md hover:scale-125 transition-transform"
        title="Drag corner down to auto-fill or increment index"
      />
    );

    switch (key) {
      case 'code':
        return (
          <>
            <input
              type="text"
              value={item.code}
              onChange={(e) => handleFieldChange(originalIndex, 'code', e.target.value)}
              onBlur={() => setTimeout(() => setActiveSuggestion(prev => (prev && prev.rowIndex === originalIndex && prev.field === 'code') ? null : prev), 250)}
              className="w-full bg-transparent text-xs font-mono font-bold text-slate-805 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1.5 py-0.5"
            />
            {activeSuggestion && activeSuggestion.rowIndex === originalIndex && activeSuggestion.field === 'code' && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-50 text-xs overflow-hidden max-h-48 overflow-y-auto">
                <div className="bg-slate-50 border-b border-slate-150 px-2.5 py-1.5 flex items-center justify-between text-[9px] text-slate-400 font-bold uppercase tracking-wider">
                  <span>Catalog Matches</span>
                  <button type="button" onClick={() => setActiveSuggestion(null)} className="text-slate-400 hover:text-slate-655 font-black">✕</button>
                </div>
                {activeSuggestion.candidates.map(candidate => (
                  <button
                    type="button"
                    key={candidate.id}
                    onClick={() => handleApplyMatrixRecord(originalIndex, candidate)}
                    className="w-full text-left p-2 hover:bg-slate-50 border-b border-slate-100 last:border-b-0 space-y-0.5 block cursor-pointer select-none font-sans"
                  >
                    <span className="font-mono font-bold text-indigo-700 text-[10px] block">{candidate.partNumber}</span>
                    <span className="font-semibold text-slate-850 line-clamp-1 block leading-tight">{candidate.description}</span>
                    <span className="text-[9px] text-slate-450 block">{candidate.manufacturerName} • {formatCurrency(candidate.price, candidate.currency)}</span>
                  </button>
                ))}
              </div>
            )}
            {cornerDragElement}
          </>
        );

      case 'description':
        return (
          <>
            <input
              type="text"
              value={item.description}
              onChange={(e) => handleFieldChange(originalIndex, 'description', e.target.value)}
              onBlur={() => setTimeout(() => setActiveSuggestion(prev => (prev && prev.rowIndex === originalIndex && prev.field === 'description') ? null : prev), 250)}
              className="w-full bg-transparent text-xs font-medium text-slate-805 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1.5 py-0.5"
              placeholder="e.g. Rack Server"
            />
            {activeSuggestion && activeSuggestion.rowIndex === originalIndex && activeSuggestion.field === 'description' && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-50 text-xs overflow-hidden max-h-48 overflow-y-auto font-sans">
                <div className="bg-slate-50 border-b border-slate-150 px-2.5 py-1.5 flex items-center justify-between text-[9px] text-slate-400 font-bold uppercase tracking-wider">
                  <span>Catalog Matches</span>
                  <button type="button" onClick={() => setActiveSuggestion(null)} className="text-slate-400 hover:text-slate-655 font-black">✕</button>
                </div>
                {activeSuggestion.candidates.map(candidate => (
                  <button
                    type="button"
                    key={candidate.id}
                    onClick={() => handleApplyMatrixRecord(originalIndex, candidate)}
                    className="w-full text-left p-2 hover:bg-slate-50 border-b border-slate-100 last:border-b-0 space-y-0.5 block cursor-pointer select-none font-sans"
                  >
                    <span className="font-mono font-bold text-indigo-700 text-[10px] block">{candidate.partNumber}</span>
                    <span className="font-semibold text-slate-850 line-clamp-1 block leading-tight">{candidate.description}</span>
                    <span className="text-[9px] text-slate-450 block">{candidate.manufacturerName} • {formatCurrency(candidate.price, candidate.currency)}</span>
                  </button>
                ))}
              </div>
            )}
            {cornerDragElement}
          </>
        );

      case 'manufacturer':
        const uniqueManufacturers = Array.from(new Set([
          ...items.map(it => it.manufacturer || '').filter(Boolean),
          ...mfrPriceSheets.map(s => s.manufacturerName).filter(Boolean),
          ...getHistoricalQuotes().map((q: any) => q.manufacturer || '').filter(Boolean),
          ...getManufacturerMatrix().map(m => m.manufacturerName).filter(Boolean)
        ]));
        return (
          <>
            <input
              type="text"
              value={item.manufacturer || ''}
              onChange={(e) => handleFieldChange(originalIndex, 'manufacturer', e.target.value)}
              onFocus={() => setShowMfrSuggestions(originalIndex)}
              onBlur={() => setTimeout(() => setShowMfrSuggestions(null), 250)}
              placeholder="Generic"
              className="w-full bg-transparent text-xs font-bold text-slate-655 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1.5 py-0.5 font-sans"
            />
            {showMfrSuggestions === originalIndex && uniqueManufacturers.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-250 rounded-xl shadow-lg z-50 max-h-48 overflow-y-auto text-xs py-1">
                <div className="bg-slate-50 px-2.5 py-1 text-[9px] text-slate-400 font-black uppercase tracking-widest border-b border-slate-100">
                  Remembered Manufacturers
                </div>
                {uniqueManufacturers
                  .filter(m => m.toLowerCase().includes((item.manufacturer || '').toLowerCase()))
                  .slice(0, 10)
                  .map((mfr) => (
                    <button
                      type="button"
                      key={mfr}
                      onClick={() => handleFieldChange(originalIndex, 'manufacturer', mfr)}
                      className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-705 font-bold border-b border-slate-50 last:border-0 block"
                    >
                      {mfr}
                    </button>
                  ))
                }
              </div>
            )}
            {cornerDragElement}
          </>
        );

      case 'category':
        const uniqueCategories = Array.from(new Set([
          ...CATEGORIES,
          ...rememberedCategories,
          ...items.map(it => it.category || '').filter(Boolean)
        ]));
        return (
          <>
            <input
              type="text"
              value={item.category || ''}
              onChange={(e) => handleFieldChange(originalIndex, 'category', e.target.value)}
              onFocus={() => setShowCategorySuggestions(originalIndex)}
              onBlur={() => setTimeout(() => setShowCategorySuggestions(null), 250)}
              placeholder="Category"
              className="w-full bg-transparent text-xs font-semibold text-slate-750 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1.5 py-0.5"
            />
            {showCategorySuggestions === originalIndex && uniqueCategories.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-250 rounded-xl shadow-lg z-50 max-h-48 overflow-y-auto text-xs py-1">
                <div className="bg-slate-50 px-2.5 py-1 text-[9px] text-slate-400 font-black uppercase tracking-widest border-b border-slate-100">
                  Default & Remembered Categories
                </div>
                {uniqueCategories
                  .filter(cat => cat.toLowerCase().includes((item.category || '').toLowerCase()))
                  .map((cat) => (
                    <button
                      type="button"
                      key={cat}
                      onClick={() => handleFieldChange(originalIndex, 'category', cat)}
                      className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-705 font-bold border-b border-slate-50 last:border-0 block"
                    >
                      {cat}
                    </button>
                  ))
                }
              </div>
            )}
            {cornerDragElement}
          </>
        );

      case 'currency':
        return (
          <>
            <select
              value={item.currency}
              onChange={(e) => handleLocalRateToggle(originalIndex, e.target.value)}
              className="w-full bg-transparent text-xs font-bold text-slate-800 border-none focus:outline-hidden rounded py-0.5 px-1 cursor-pointer focus:bg-white focus:ring-1 focus:ring-indigo-300"
            >
              {Object.keys(CURRENCIES).map(code => (
                <option key={code} value={code}>{code}</option>
              ))}
            </select>
            {cornerDragElement}
          </>
        );

      case 'packingType':
        return (
          <>
            <select
              value={item.packingType || 'each'}
              onChange={(e) => handleFieldChange(originalIndex, 'packingType', e.target.value)}
              className="w-full bg-white text-xs font-bold text-slate-750 border border-slate-200 focus:outline-hidden rounded py-0.5 px-1 cursor-pointer focus:ring-1 focus:ring-indigo-300"
            >
              <option value="each">each (Unit Item)</option>
              <option value="mlt">mlt (Multicase)</option>
              <option value="grm">grm (Gross Case)</option>
              <option value="eng">eng (Lot/Engineered)</option>
              <option value="other">other (UOM)</option>
            </select>
            {cornerDragElement}
          </>
        );

      case 'packSize':
        return (
          <>
            <input
              type="number"
              min="1"
              value={item.packSize || 1}
              onChange={(e) => handleFieldChange(originalIndex, 'packSize', e.target.value)}
              className="w-full bg-transparent text-xs font-bold text-center text-slate-750 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1.5 py-0.5"
            />
            {cornerDragElement}
          </>
        );

      case 'quantity':
        return (
          <>
            <input
              type="number"
              min="1"
              value={item.quantity}
              onChange={(e) => handleFieldChange(originalIndex, 'quantity', e.target.value)}
              className="w-full bg-transparent text-xs font-bold text-right text-indigo-700 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1.5 py-0.5"
            />
            {cornerDragElement}
          </>
        );

      case 'manufacturerQty':
        return (
          <>
            <input
              type="number"
              min="1"
              value={manufacturerQty}
              onChange={(e) => {
                const mQty = parseInt(e.target.value) || 1;
                handleFieldChange(originalIndex, 'quantity', String(Math.round(mQty * packSizeValue)));
              }}
              className="w-full bg-transparent text-xs font-mono font-medium text-right text-slate-655 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1.5 py-0.5"
              title="Total pack qty allocated for matching"
            />
            {cornerDragElement}
          </>
        );

      case 'localUnitCost':
        return (
          <>
            <input
              type="number"
              min="0"
              step="0.01"
              value={item.localUnitCost}
              onChange={(e) => handleFieldChange(originalIndex, 'localUnitCost', e.target.value)}
              className="w-full bg-transparent text-xs font-mono font-bold text-right text-slate-805 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1.5 py-0.5"
              title="Change pack cost relative to currency"
            />
            {cornerDragElement}
          </>
        );

      case 'unitExworkLocal':
        return (
          <>
            <input
              type="number"
              min="0"
              step="0.01"
              value={parseFloat(unitExworkLocal.toFixed(4))}
              onChange={(e) => {
                const uExwork = parseFloat(e.target.value) || 0;
                handleFieldChange(originalIndex, 'localUnitCost', String(uExwork * packSizeValue));
              }}
              className="w-full bg-transparent text-xs font-mono font-semibold text-right text-slate-700 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1.5 py-0.5"
              title="Adjust unit exworks rate directly"
            />
            {cornerDragElement}
          </>
        );

      case 'localTotalCost':
        return (
          <div className="text-right text-xs font-mono font-medium text-slate-655 pr-1 py-1 select-none">
            {formatCurrency(item.localTotalCost, item.currency)}
          </div>
        );

      case 'exchangeRate':
        return (
          <>
            <input
              type="number"
              step="0.0001"
              value={item.exchangeRate}
              onChange={(e) => handleFieldChange(originalIndex, 'exchangeRate', e.target.value)}
              className="w-full bg-transparent text-xs font-mono text-right text-slate-655 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1"
            />
            {cornerDragElement}
          </>
        );

      case 'shippingFee':
        return (
          <>
            {tenderInfo.shippingAllocation === 'per_row_pct' ? (
              <div className="space-y-1 text-right">
                <div className="flex items-center justify-end gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={item.shippingFee}
                    onChange={(e) => handleFieldChange(originalIndex, 'shippingFee', e.target.value)}
                    className="w-12 bg-transparent text-xs text-right text-indigo-650 font-bold focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1"
                  />
                  <span className="text-[10px] text-indigo-600 font-bold">%</span>
                </div>
                <span className="text-[9px] font-mono text-slate-455 block tracking-tighter leading-none">
                  {formatCurrency(item.allocatedShipping, tenderInfo.baseCurrency)}
                </span>
              </div>
            ) : tenderInfo.shippingAllocation === 'per_item' ? (
              <div className="flex items-center justify-end">
                <span className="text-[10px] text-gray-400 mr-1">Local</span>
                <input
                  type="number"
                  min="0"
                  value={item.shippingFee}
                  onChange={(e) => handleFieldChange(originalIndex, 'shippingFee', e.target.value)}
                  className="w-20 bg-transparent text-xs text-right text-indigo-655 font-medium focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1.5 py-1"
                />
              </div>
            ) : (
              <span className="text-xs font-mono font-medium text-indigo-600 block pl-2 pr-2 py-1 bg-indigo-50 rounded">
                {formatCurrency(item.allocatedShipping, tenderInfo.baseCurrency)}
              </span>
            )}
            {cornerDragElement}
          </>
        );

      case 'clearanceFee':
        return (
          <>
            {tenderInfo.clearanceAllocation === 'per_row_pct' ? (
              <div className="space-y-1 text-right">
                <div className="flex items-center justify-end gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={item.clearanceFee}
                    onChange={(e) => handleFieldChange(originalIndex, 'clearanceFee', e.target.value)}
                    className="w-12 bg-transparent text-xs text-right text-indigo-650 font-bold focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1"
                  />
                  <span className="text-[10px] text-indigo-600 font-bold">%</span>
                </div>
                <span className="text-[9px] font-mono text-slate-455 block tracking-tighter leading-none">
                  {formatCurrency(item.allocatedClearance, tenderInfo.baseCurrency)}
                </span>
              </div>
            ) : tenderInfo.clearanceAllocation === 'per_item' ? (
              <div className="flex items-center justify-end">
                <span className="text-[10px] text-gray-400 mr-1">Local</span>
                <input
                  type="number"
                  min="0"
                  value={item.clearanceFee}
                  onChange={(e) => handleFieldChange(originalIndex, 'clearanceFee', e.target.value)}
                  className="w-20 bg-transparent text-xs text-right text-indigo-655 font-medium focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1.5 py-1"
                />
              </div>
            ) : (
              <span className="text-xs font-mono font-medium text-indigo-600 block pl-2 pr-2 py-1 bg-indigo-50 rounded">
                {formatCurrency(item.allocatedClearance, tenderInfo.baseCurrency)}
              </span>
            )}
            {cornerDragElement}
          </>
        );

      case 'unitLandedBase':
        return (
          <div className="text-right text-xs font-mono font-semibold text-slate-700 bg-slate-50/10 py-1 pr-1 select-none">
            {formatCurrency(unitLandedBase, tenderInfo.baseCurrency)}
          </div>
        );

      case 'baseTotalCost':
        return (
          <div className="text-right text-xs font-mono font-bold text-slate-805 py-1 pr-1 select-none">
            {formatCurrency(item.baseTotalCost, tenderInfo.baseCurrency)}
          </div>
        );

      case 'markupPercent':
        return (
          <>
            <div className="flex items-center justify-end">
              <input
                type="number"
                step="0.01"
                value={item.markupPercent}
                onChange={(e) => handleFieldChange(originalIndex, 'markupPercent', e.target.value)}
                className="w-12 bg-transparent text-xs font-semibold text-right text-slate-800 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1"
              />
              <span className="text-xs text-slate-400 font-bold">%</span>
            </div>
            {cornerDragElement}
          </>
        );

      case 'unitSellingPrice':
        return (
          <>
            <input
              type="number"
              min="0"
              step="0.01"
              value={parseFloat(item.unitSellingPrice.toFixed(4))}
              onChange={(e) => handleSellingPriceChange(originalIndex, parseFloat(e.target.value) || 0, 'unit')}
              className="w-24 bg-transparent text-xs font-mono font-bold text-right text-emerald-700 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1 py-0.5"
            />
            {cornerDragElement}
          </>
        );

      case 'totalSellingPrice':
        return (
          <>
            <input
              type="number"
              min="0"
              step="0.01"
              value={parseFloat(item.totalSellingPrice.toFixed(4))}
              onChange={(e) => handleSellingPriceChange(originalIndex, parseFloat(e.target.value) || 0, 'total')}
              className="w-24 bg-transparent text-xs font-mono font-bold text-right text-emerald-600 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1 py-0.5"
            />
            {cornerDragElement}
          </>
        );

      default:
        // Dynamic custom columns text fields
        return (
          <>
            <input
              type="text"
              value={(item as any)[key] ?? ''}
              onChange={(e) => handleFieldChange(originalIndex, key as any, e.target.value)}
              placeholder="..."
              className="w-full bg-transparent text-xs text-slate-750 focus:bg-white border-transparent focus:border-indigo-400 focus:outline-hidden rounded px-1 py-0.5"
            />
            {cornerDragElement}
          </>
        );
    }
  };

  return (
    <div id="costing-ledger" className="space-y-4">
      
      {/* Auto Match Notification Banner */}
      {lastAutoMatch && (
        <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-850 text-xs rounded-xl p-3.5 animate-in fade-in duration-300">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-600 animate-pulse" />
            <span>
              <strong>Automatic Quote Match!</strong> Item code <strong className="font-mono bg-white px-1.5 py-0.5 rounded border border-emerald-100">{lastAutoMatch.code}</strong> matched historical Tender <strong>{lastAutoMatch.tender}</strong>. Unit price loaded: <strong>{formatCurrency(lastAutoMatch.cost, lastAutoMatch.currency)}</strong>.
            </span>
          </div>
          <button 
            onClick={() => setLastAutoMatch(null)}
            className="text-emerald-600 hover:text-emerald-800 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* Table Toolbar */}
      <div className="flex flex-col gap-4 bg-white p-4 rounded-xl border border-slate-205 shadow-xs">
        {/* Top Section: Action buttons and tool toggles */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleAddItem}
              className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-2 rounded-lg transition shadow-xs cursor-pointer text-center"
            >
              <Plus className="h-4 w-4" />
              Add Cost Item
            </button>
            
            {/* FAST BULK SMART IMPORTER */}
            <button
              onClick={() => setShowSmartImporter(true)}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-lg transition shadow-xs cursor-pointer text-center"
              title="Bulk Part Number & Excel Smart Paste Importer tool"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Smart Copy-Paste Importer
            </button>

            {/* UNDO / REDO CONTROLS */}
            <div className="flex items-center border border-slate-200 rounded-lg p-0.5 bg-slate-50 gap-0.5">
              <button
                onClick={handleUndo}
                disabled={historyStack.length === 0}
                className="p-1.5 text-slate-650 hover:text-indigo-600 hover:bg-white rounded disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className="p-1.5 text-slate-650 hover:text-indigo-600 hover:bg-white rounded disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                title="Redo (Ctrl+Y)"
              >
                <Redo2 className="h-4 w-4" />
              </button>
            </div>

            <button
              onClick={openRateModal}
              className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-205 text-slate-750 text-xs font-bold px-3 py-2 rounded-lg transition cursor-pointer text-center"
            >
              <Coins className="h-4 w-4" />
              Lock Rates Matrix
            </button>
            <button
              onClick={() => setShowMfrPricePanel(!showMfrPricePanel)}
              className={`flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-lg transition border cursor-pointer text-center ${showMfrPricePanel ? 'bg-indigo-50 border-indigo-250 text-indigo-700 font-extrabold' : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'}`}
            >
              <Database className="h-4 w-4" />
              Manufacturer Excel Prices {mfrPriceSheets.length > 0 && `(${mfrPriceSheets.length})`}
            </button>
            <button
              onClick={() => setShowHistoryPanel(!showHistoryPanel)}
              className={`flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-lg transition border cursor-pointer text-center ${showHistoryPanel ? 'bg-indigo-50 border-indigo-200 text-indigo-700 font-extrabold' : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-705'}`}
            >
              <History className="h-4 w-4" />
              {showHistoryPanel ? "Hide Previous Quotes" : "Search Previous Quotes"}
            </button>
            
            <label className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-205 text-slate-700 text-xs font-bold px-3 py-2 rounded-lg cursor-pointer transition select-none border border-slate-200">
              <input 
                type="checkbox" 
                checked={showLogisticsCustoms} 
                onChange={(e) => setShowLogisticsCustoms(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5 cursor-pointer" 
              />
              Show Logistics & Customs columns
            </label>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Add Dynamic Column Picker */}
            <button
              onClick={() => {
                const label = prompt("Enter new custom column name (e.g. Lead Time, Warranty Suffix, Weight):");
                if (label) {
                  const key = 'custom_' + label.toLowerCase().replace(/[^a-z0-9]/g, '_');
                  const updated = [...customCols, { key, label }];
                  setCustomCols(updated);
                  localStorage.setItem('tender_custom_spreadsheet_columns', JSON.stringify(updated));
                  setColWidths(prev => ({ ...prev, [key]: 130 }));
                  alert(`Successfully added custom column "${label}" to active sheet!`);
                }
              }}
              className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-205 text-slate-755 text-xs font-bold px-3 py-2 rounded-lg cursor-pointer transition"
              title="Add a custom dynamic text column to track metadata properties"
            >
              <Plus className="h-3.5 w-3.5 text-slate-500" />
              Add Column
            </button>

            {customCols.length > 0 && (
              <button
                onClick={() => {
                  const toDeleteLabel = prompt(`Which custom column would you like to delete? Options:\n${customCols.map(c => c.label).join(', ')}`);
                  if (toDeleteLabel) {
                     const match = customCols.find(c => c.label.toLowerCase() === toDeleteLabel.trim().toLowerCase());
                     if (match) {
                       const updated = customCols.filter(c => c.key !== match.key);
                       setCustomCols(updated);
                       localStorage.setItem('tender_custom_spreadsheet_columns', JSON.stringify(updated));
                       alert(`Successfully removed custom column "${match.label}"`);
                     } else {
                       alert("Column not found.");
                     }
                  }
                }}
                className="flex items-center gap-1.5 text-red-650 hover:bg-red-50 hover:text-red-700 border border-red-200 text-xs font-bold px-3 py-2 rounded-lg cursor-pointer transition"
              >
                Delete Column
              </button>
            )}
          </div>
        </div>

        {/* Middle Section: File Import/Export triggers */}
        <div className="flex items-center gap-2 flex-wrap border-t border-slate-100 pt-3">
          {/* Import file mask */}
          <label className="flex items-center gap-1.5 bg-slate-55 hover:bg-slate-100 text-slate-750 text-xs font-bold px-3 py-2 rounded-lg border border-slate-250 cursor-pointer transition text-center shadow-xs">
            <Upload className="h-4 w-4 text-slate-500" />
            Import JSON
            <input 
              type="file" 
              accept=".json" 
              onChange={handleImportJSON} 
              className="hidden" 
            />
          </label>
          
          <button
            onClick={handleExportExcel}
            disabled={items.length === 0}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs cursor-pointer text-center"
            title="Download all ledger information compiled onto a single professional summary sheet"
          >
            <Download className="h-4 w-4" />
            Download Unified (1-Page)
          </button>

          <button
            onClick={handleExportMultiSheetExcel}
            disabled={items.length === 0}
            className="flex items-center gap-1.5 bg-emerald-750 hover:bg-emerald-805 text-white text-xs font-bold px-3.5 py-2 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs cursor-pointer text-center"
            title="Download multi-sheet Excel with active estimations, exchange rates, configuration setups, and price list references"
          >
            <Download className="h-4 w-4 animate-bounce" />
            Download Multi-Sheet
          </button>

          <button
            onClick={handleReset}
            disabled={items.length === 0}
            className="flex items-center gap-1.5 text-red-650 hover:text-red-700 bg-red-50 hover:bg-red-100 text-xs font-bold px-3 py-2 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer text-center"
          >
            <RotateCcw className="h-4 w-4" />
            Reset Grid
          </button>
        </div>

        {/* Bottom Section: Spreadsheet Command Shortcuts Floating strip helper */}
        <div className="text-[10.5px] border-t border-slate-100 pt-3 text-slate-450 italic flex flex-wrap gap-x-4 gap-y-1.5 items-center">
          <span className="font-semibold text-slate-655 font-mono not-italic bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-100 flex items-center gap-1">
            <LayoutGrid className="h-3 w-3" /> Excel Command Grid
          </span>
          <span>• <strong>Double Click Cell</strong> to edit inline</span>
          <span>• <strong>Selection Highlight Handles</strong>: Shift+Click, Arrow keys, Drag-and-Select range</span>
          <span>• <strong>Hotkeys Enabled</strong>: <kbd className="bg-slate-100 px-1 rounded border">Ctrl + C</kbd> Copy, <kbd className="bg-slate-100 px-1 rounded border">Ctrl + X</kbd> Cut, <kbd className="bg-slate-100 px-1 rounded border">Ctrl + V</kbd> Paste, <kbd className="bg-slate-100 px-1 rounded border">Ctrl + D</kbd> Auto Fill-down</span>
          <span>• Right-click any cell or row selector for options</span>
        </div>
      </div>

      {/* Search, Filter, Sort, Template Center, and PDF/Print Sub-Toolbar */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        {/* Left Side: Search & Pipeline controls */}
        <div className="flex flex-wrap items-center gap-3 flex-1">
          {/* Search */}
          <div className="relative min-w-[240px] flex-1 md:flex-none">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
              <Search className="h-4 w-4" />
            </span>
            <input
              type="text"
              value={gridSearch}
              onChange={(e) => setGridSearch(e.target.value)}
              placeholder="Search by Part Number, description..."
              className="w-full bg-white text-xs border border-slate-200 focus:border-indigo-400 focus:outline-hidden rounded-lg pl-9 pr-3 py-2 text-slate-750 font-semibold"
            />
          </div>

          {/* Filter Category */}
          <div className="relative">
            <select
              value={gridCategoryFilter}
              onChange={(e) => setGridCategoryFilter(e.target.value)}
              className="bg-white text-xs border border-slate-200 focus:border-indigo-300 focus:outline-hidden rounded-lg pl-3 pr-8 py-2 text-slate-700 font-bold appearance-none cursor-pointer"
            >
              <option value="ALL">All Categories</option>
              {CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
              {rememberedCategories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <span className="absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none text-slate-400">
              <SlidersHorizontal className="h-3 w-3" />
            </span>
          </div>

          {/* Sorters */}
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <select
                value={gridSortField}
                onChange={(e) => setGridSortField(e.target.value as any)}
                className="bg-white text-xs border border-slate-200 focus:border-indigo-300 focus:outline-hidden rounded-lg pl-3 pr-8 py-2 text-slate-700 font-bold appearance-none cursor-pointer"
              >
                <option value="NONE">No Sorting</option>
                <option value="PART_NUMBER">Sort by Part Number</option>
                <option value="PRICE">Sort by Unit Selling Price</option>
                <option value="TOTAL">Sort by Total Selling Price</option>
              </select>
              <span className="absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none text-slate-400">
                <ArrowUpDown className="h-3 w-3" />
              </span>
            </div>

            {gridSortField !== 'NONE' && (
              <button
                type="button"
                onClick={() => setGridSortOrder(prev => prev === 'ASC' ? 'DESC' : 'ASC')}
                className="bg-white hover:bg-slate-100 border border-slate-200 text-slate-750 text-xs font-bold px-2.5 py-2 rounded-lg transition cursor-pointer"
              >
                {gridSortOrder === 'ASC' ? '▲ ASC' : '▼ DESC'}
              </button>
            )}
          </div>
        </div>

        {/* Right Side: Templates center and PDF generation */}
        <div className="flex items-center gap-2 flex-wrap relative">
          <button
            type="button"
            onClick={() => setShowTemplatePanel(!showTemplatePanel)}
            className={`flex items-center gap-1 px-3 py-2 text-xs font-extrabold rounded-lg transition border cursor-pointer ${showTemplatePanel ? 'bg-amber-50 border-amber-250 text-amber-700 font-extrabold' : 'bg-white hover:bg-slate-50 border-slate-250 text-slate-700'}`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            Save/Load Templates {savedTemplates.length > 0 && `(${savedTemplates.length})`}
          </button>

          {showTemplatePanel && (
            <div className="absolute right-0 bottom-full mb-2 w-72 bg-white rounded-xl border border-slate-200 shadow-xl z-50 p-4 space-y-3">
              <div className="space-y-1">
                <div className="text-[9px] uppercase font-black tracking-widest text-slate-450">Save Current Layout</div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newTemplateName}
                    onChange={(e) => setNewTemplateName(e.target.value)}
                    placeholder="E.g. Project RFQ Rev A"
                    className="bg-slate-50 text-xs border border-slate-200 focus:bg-white focus:outline-hidden rounded-md px-2 py-1.5 flex-1 font-semibold text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={handleSaveTemplate}
                    className="bg-indigo-600 hover:bg-indigo-750 text-white text-xs font-black px-2.5 py-1.5 rounded-md transition cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
                <div className="text-[9px] uppercase font-black tracking-widest text-slate-450">My Saved Templates</div>
                {savedTemplates.length === 0 ? (
                  <div className="text-[10px] text-slate-400 py-2">No layouts saved yet. Name above to store.</div>
                ) : (
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {savedTemplates.map(tpl => (
                      <div
                        key={tpl.id}
                        className="group flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-indigo-50/40 border border-slate-100 cursor-pointer transition text-left"
                      >
                        <div className="space-y-0.5 pr-2 flex-1 min-w-0" onClick={() => handleLoadTemplate(tpl)}>
                          <div className="text-xs font-bold text-slate-700 truncate block">{tpl.name}</div>
                          <div className="text-[9px] text-slate-400 block">{tpl.date} • {tpl.items.length} items</div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteTemplate(tpl.id, e)}
                          className="text-slate-450 hover:text-red-500 opacity-60 group-hover:opacity-100 p-1 cursor-pointer font-bold"
                          title="Delete template"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            disabled={items.length === 0}
            className="flex items-center gap-1.5 bg-indigo-700 hover:bg-indigo-805 text-white text-xs font-extrabold px-3.5 py-2 rounded-lg transition shadow-xs cursor-pointer text-center disabled:opacity-40 disabled:cursor-not-allowed"
            title="Wired to generate professional Tender PDF with color highlights, signatures, headers and footers"
          >
            <Printer className="h-4 w-4" />
            PDF & Print Portal
          </button>
        </div>
      </div>

      {/* SECURE OFFLINE DISK CONTROL PANEL */}
      {showMfrPricePanel && (
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-5 space-y-4 animate-in slide-in-from-top-4 duration-300">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-indigo-400 font-extrabold text-sm">
                <Sparkles className="h-4.5 w-4.5 text-indigo-400 animate-pulse" />
                <h3>CONFIDENTIAL MANUFACTURER PRICE LIST ENGINES</h3>
                <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-black tracking-widest uppercase px-2 py-0.5 rounded-full">
                  🛡️ Local-Only Shield
                </span>
              </div>
              <p className="text-[11px] text-slate-450 leading-relaxed max-w-xl">
                Upload raw manufacturer estimate tables (.xlsx, .xls) directly from your confidential offline storage. Your data remains fully secure on this local terminal unit. Cost exworks pricing will auto-populate as you type!
              </p>
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl cursor-pointer transition shadow-md">
                <Upload className="h-4 w-4" />
                Upload Excel Pricelist
                <input 
                  type="file" 
                  accept=".xlsx, .xls"
                  onChange={handleUploadMfrPriceList}
                  className="hidden" 
                />
              </label>
              {mfrPriceSheets.length > 0 && (
                <button
                  type="button"
                  onClick={handleAutoSyncAllExcelPrices}
                  className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-500 text-xs font-bold px-3.5 py-2.5 rounded-xl transition"
                  title="Scan current spreadsheet codes and auto-fill prices from imported pricelists"
                >
                  <Check className="h-4 w-4" />
                  Auto-Sync All Grid Prices
                </button>
              )}
            </div>
          </div>

          {mfrPriceSheets.length === 0 ? (
            <div className="border border-dashed border-slate-800 rounded-xl py-8 text-center text-slate-500 text-xs">
              No supplementary manufacturer pricelists loaded yet. Drag-and-drop or upload above to set up local offline code match databases.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {mfrPriceSheets.map((sheet, index) => (
                <div key={sheet.id} className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-3.5 relative">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <span className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest block">
                        Price List #{index + 1}
                      </span>
                      <h4 className="text-xs font-bold text-slate-200 line-clamp-1" title={sheet.fileName}>
                        {sheet.fileName}
                      </h4>
                    </div>
                    <button
                      onClick={() => {
                        setMfrPriceSheets(prev => prev.filter(s => s.id !== sheet.id));
                        alert("Pricelist deleted successfully.");
                      }}
                      className="text-slate-500 hover:text-red-400 p-1 rounded transition cursor-pointer"
                      title="Remove price table"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2 border-t border-slate-800/60 pt-2.5">
                    <div>
                      <label className="text-[10px] text-slate-450 font-bold block uppercase mb-1">Manufacturer Name</label>
                      <input 
                        type="text"
                        value={sheet.manufacturerName}
                        onChange={(e) => {
                          const updated = [...mfrPriceSheets];
                          updated[index].manufacturerName = e.target.value;
                          setMfrPriceSheets(updated);
                        }}
                        className="w-full bg-slate-905 text-white/90 border border-slate-800 text-xs rounded-lg px-2.5 py-1.5 focus:border-indigo-500 focus:outline-hidden"
                      />
                    </div>

                    <div className="flex justify-between items-center gap-3">
                      <div className="flex-1">
                        <label className="text-[10px] text-slate-455 font-bold block uppercase mb-1">Currency</label>
                        <select
                          value={sheet.currency}
                          onChange={(e) => {
                            const updated = [...mfrPriceSheets];
                            updated[index].currency = e.target.value;
                            setMfrPriceSheets(updated);
                          }}
                          className="w-full bg-slate-905 text-white border border-slate-800 text-xs rounded-lg px-2 py-1 focus:border-indigo-505 cursor-pointer"
                        >
                          {Object.keys(CURRENCIES).map(code => (
                            <option key={code} value={code} className="bg-slate-900">{code}</option>
                          ))}
                        </select>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 font-bold block uppercase mb-1">Row Count</span>
                        <span className="text-xs font-mono font-bold text-slate-300 bg-slate-900 border border-slate-800 px-2 py-1 rounded-lg block">
                          {sheet.items.length} items
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Grid: Side-by-Side collateral setup */}
      <div className="grid grid-cols-12 gap-5 items-start">
        
        {/* Spreadsheet main card */}
        <div className={`transition-all duration-350 ${showHistoryPanel ? 'col-span-12 lg:col-span-9' : 'col-span-12'}`}>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse" style={{ tableLayout: 'fixed', minWidth: calculateTableMinWidth() }}>
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-150 text-[10px] uppercase font-semibold text-slate-500 tracking-wider">
                    {/* Entire Sheet Selector Header cell */}
                    <th 
                      onClick={handleSelectAllCells}
                      className="py-2 px-2 w-12 text-center cursor-pointer hover:bg-slate-100 transition border-r border-slate-200 select-none bg-slate-50 sticky left-0 z-45"
                    >
                      ◩
                    </th>
                    {sortedColumns.map((col, colIdx) => {
                      const isSticky = frozenCols.includes(col.key);
                      const stickyLeft = calculateStickyLeft(col.key);
                      const isColSelected = selectionType === 'col' && selectedCols.has(col.key);

                      const colStyle = {
                        width: colWidths[col.key] || col.defaultWidth || 120,
                        minWidth: colWidths[col.key] || col.defaultWidth || 120,
                        maxWidth: colWidths[col.key] || col.defaultWidth || 120,
                        ...(isSticky ? { position: 'sticky' as const, left: stickyLeft, zIndex: 30, backgroundColor: '#f8fafc' } : {})
                      };

                      return (
                        <th 
                          key={col.key}
                          style={colStyle}
                          onClick={(e) => {
                            if (e.shiftKey && selectionStart) {
                              setSelectionType('col');
                              const startIdx = sortedColumns.findIndex(c => c.key === selectionStart.colKey);
                              const endIdx = colIdx;
                              const min = Math.min(startIdx, endIdx);
                              const max = Math.max(startIdx, endIdx);
                              const colKeys = sortedColumns.slice(min, max + 1).map(c => c.key);
                              setSelectedCols(new Set(colKeys));
                            } else {
                              setSelectionType('col');
                              setSelectedCols(new Set([col.key]));
                              setSelectionStart({ rowIdx: 0, colIdx, colKey: col.key });
                              setSelectionEnd({ rowIdx: displayedItems.length - 1, colIdx, colKey: col.key });
                              setSelectedRows(new Set());
                            }
                          }}
                          onContextMenu={(e) => handleHeaderContextMenu(e, col.key)}
                          className={`py-2 px-2 text-xs relative select-none cursor-pointer border-r border-slate-150 hover:bg-slate-100 transition group ${
                            isColSelected ? 'bg-indigo-50/80 text-indigo-700 font-extrabold border-b-2 border-b-indigo-400' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between font-extrabold">
                            <span className="truncate">{col.label}</span>
                            <span className="text-[10px] text-indigo-600 font-normal">
                              {isSticky ? '📌' : ''}
                            </span>
                          </div>

                          {/* Column Resize Handle */}
                          <div 
                            onMouseDown={(e) => handleColumnResize(col.key, e.clientX, e)}
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-0 bottom-0 w-[4px] hover:w-[7px] hover:bg-indigo-400 cursor-col-resize z-40 transition-colors"
                          />
                        </th>
                      );
                    })}
                    <th className="py-2 px-4 w-20 text-center bg-slate-50 sticky right-0 z-25 text-xs text-slate-500 font-bold border-l border-slate-200">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100" onKeyDown={handleTableKeyDown}>
                  {displayedItems.length === 0 ? (
                    <tr>
                      <td colSpan={sortedColumns.length + 2} className="py-12 text-center text-sm text-slate-450 font-medium font-sans bg-slate-50/10">
                        {calculatedItems.length === 0 
                          ? "Workspace is empty. Add a row manually or use the Smart Importer button in the toolbar!"
                          : "No items matches the current search keywords or filters applied."}
                      </td>
                    </tr>
                  ) : (
                    displayedItems.map((item, index) => {
                      const originalIndex = items.findIndex(it => it.id === item.id);
                      if (originalIndex === -1) return null;

                      const isRowSelected = selectionType === 'row' && selectedRows.has(originalIndex);

                      return (
                        <tr 
                          key={item.id} 
                          className={`transition ${isRowSelected ? 'bg-indigo-50/20' : 'hover:bg-slate-50/40'}`}
                        >
                          
                          {/* S.No / Row Selector Header */}
                          <td 
                            onClick={(e) => {
                              if (e.shiftKey && selectionStart) {
                                setSelectionType('row');
                                const min = Math.min(selectionStart.rowIdx, index);
                                const max = Math.max(selectionStart.rowIdx, index);
                                const rowIndices = [];
                                for (let r = min; r <= max; r++) {
                                  const origIdx = items.findIndex(it => it.id === displayedItems[r].id);
                                  if (origIdx !== -1) rowIndices.push(origIdx);
                                }
                                setSelectedRows(new Set(rowIndices));
                              } else {
                                setSelectionType('row');
                                setSelectedRows(new Set([originalIndex]));
                                setSelectionStart({ rowIdx: index, colIdx: 0, colKey: '' });
                                setSelectionEnd({ rowIdx: index, colIdx: sortedColumns.length - 1, colKey: '' });
                                setSelectedCols(new Set());
                              }
                            }}
                            onContextMenu={(e) => handleRowHeaderContextMenu(e, index, originalIndex)}
                            className={`py-2 px-2 text-center text-xs font-mono font-bold select-none cursor-pointer border-r border-slate-200 sticky left-0 z-10 ${
                              isRowSelected ? 'bg-indigo-150 text-indigo-700 font-extrabold' : 'bg-slate-50 text-slate-400 hover:bg-slate-100'
                            }`}
                          >
                            {index + 1}
                          </td>

                          {/* Dynamic Column Cell Elements */}
                          {sortedColumns.map((col, colIdx) => {
                            const isSticky = frozenCols.includes(col.key);
                            const stickyLeft = calculateStickyLeft(col.key);
                            const isSelected = isCellSelected(index, col.key);

                            const colStyle = {
                              width: colWidths[col.key] || col.defaultWidth || 120,
                              minWidth: colWidths[col.key] || col.defaultWidth || 120,
                              maxWidth: colWidths[col.key] || col.defaultWidth || 120,
                              ...(isSticky ? { position: 'sticky' as const, left: stickyLeft, zIndex: 10, backgroundColor: isSelected ? '#e0e7ff' : '#ffffff' } : {})
                            };

                            return (
                              <td
                                key={col.key}
                                style={colStyle}
                                onMouseDown={(e) => handleCellMouseDown(index, colIdx, e)}
                                onMouseEnter={() => handleCellMouseEnter(index, colIdx)}
                                onContextMenu={(e) => handleCellContextMenu(e, index, col.key)}
                                className={`p-1 relative border-r border-slate-150 outline-none transition ${
                                  isSelected 
                                    ? 'bg-indigo-50/70 border-indigo-400 ring-1 ring-indigo-300' 
                                    : 'hover:bg-slate-50/10'
                                }`}
                              >
                                {renderSpreadsheetCell(item, index, originalIndex, col, colIdx)}
                              </td>
                            );
                          })}

                          {/* Row Action Controls floating right Column */}
                          <td className="py-2 px-4 text-center sticky right-0 bg-white/95 backdrop-blur-xs border-l border-slate-200 z-15 shadow-sm">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => handleArchiveToHistory(item)}
                                className="text-slate-400 hover:text-indigo-600 p-1 rounded hover:bg-slate-100 transition cursor-pointer"
                                title="Lock item to History catalog"
                              >
                                <Save className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleRemoveItem(item.id)}
                                className="text-slate-400 hover:text-red-650 p-1 rounded hover:bg-red-50 transition cursor-pointer"
                                title="Delete row item"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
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

        {/* Collapsible Searchable Historical Quote register list pane */}
        {showHistoryPanel && (
          <div className="col-span-12 lg:col-span-3 bg-white border border-slate-150 rounded-2xl p-4.5 shadow-xs space-y-4 animate-in slide-in-from-right duration-250">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
              <div className="flex items-center gap-2">
                <Database className="h-4.5 w-4.5 text-indigo-500" />
                <h3 className="font-bold text-xs text-slate-800 tracking-tight">Company bidding repository</h3>
              </div>
              <span className="text-[10px] bg-indigo-50 text-indigo-600 font-extrabold px-2 py-0.5 rounded-full uppercase">
                {getHistoricalQuotes().length} items
              </span>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Retrieve pre-quoted items from old tenders. Auto-fill will inject codes, descriptions, currencies, historical prices and markups instantly!
            </p>

            {/* Inputs & Filter bar */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter by description / code..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="w-full bg-slate-50 text-xs pl-8 pr-3 py-2 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-400 focus:bg-white transition"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">Cost Category</label>
                <select
                  value={historyCategory}
                  onChange={(e) => setHistoryCategory(e.target.value)}
                  className="w-full bg-slate-50 text-xs px-2.5 py-1.5 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-400 cursor-pointer text-slate-700"
                >
                  <option value="All">All Categories</option>
                  {CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Records ledger list */}
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {getHistoricalQuotes()
                .filter(q => {
                  const query = historySearch.toLowerCase();
                  const matchesText = q.code.toLowerCase().includes(query) || q.description.toLowerCase().includes(query) || q.tenderNumber.toLowerCase().includes(query);
                  const matchesCat = historyCategory === 'All' || q.category === historyCategory;
                  return matchesText && matchesCat;
                })
                .map(q => (
                  <div key={q.id} className="group border border-slate-100 hover:border-slate-300 bg-slate-50/50 hover:bg-white p-3 rounded-xl transition duration-150 relative shadow-2xs">
                    <div className="flex items-start justify-between">
                      <div className="space-y-0.5">
                        <span className="text-[10px] font-mono font-bold text-indigo-700 block uppercase">
                          {q.code}
                        </span>
                        <h4 className="text-xs font-bold text-slate-800 line-clamp-1">{q.description}</h4>
                        <span className="text-[9px] text-slate-400 italic block">
                          Category: {q.category}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between pt-2 border-t border-slate-100/70">
                      <div>
                        <span className="text-[11px] font-mono font-extrabold text-slate-800">
                          {formatCurrency(q.localUnitCost, q.currency)}
                        </span>
                      </div>
                      <button
                        onClick={() => handleInjectHistoricalQuote(q)}
                        className="text-[10px] font-bold text-white bg-indigo-600 group-hover:bg-indigo-700 px-2 py-1 rounded-lg transition shadow-3xs cursor-pointer flex items-center gap-1"
                      >
                        <Plus className="h-3 w-3" />
                        Inject
                      </button>
                    </div>

                    {/* Metadata leading */}
                    <div className="mt-2 flex items-center justify-between text-[8px] text-slate-400 leading-none">
                      <span>Ref Tender: {q.tenderNumber}</span>
                      <span>Archived: {q.quoteDate}</span>
                    </div>
                  </div>
                ))}

              {getHistoricalQuotes().filter(q => {
                const query = historySearch.toLowerCase();
                const matchesText = q.code.toLowerCase().includes(query) || q.description.toLowerCase().includes(query) || q.tenderNumber.toLowerCase().includes(query);
                const matchesCat = historyCategory === 'All' || q.category === historyCategory;
                return matchesText && matchesCat;
              }).length === 0 && (
                <div className="text-center py-6 text-gray-400 text-xs italic">
                  No matching past quotes found.
                </div>
              )}
            </div>
          </div>
        )}

      </div>

      {/* Global Rates Overwrite Dialog */}
      {showRateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={() => setShowRateModal(false)} />
          <div className="relative bg-white w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-in fade-in duration-200 col-span-12">
            <div className="bg-slate-900 px-6 py-4 text-white flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-indigo-400" />
                <h3 className="font-bold text-sm tracking-tight">Standard Exchange rate editor</h3>
              </div>
              <button 
                onClick={() => setShowRateModal(false)}
                className="text-slate-400 hover:text-white transition font-bold"
              >
                ✕
              </button>
            </div>
            {/* Tab Toggler Bar */}
            <div className="flex border-b border-slate-200">
              <button
                type="button"
                onClick={() => setCurrAdminTab('RATES')}
                className={`flex-1 py-3 text-xs font-black uppercase text-center border-b-2 transition ${currAdminTab === 'RATES' ? 'border-indigo-600 text-indigo-700 font-extrabold bg-slate-50/20' : 'border-transparent text-slate-400 hover:text-slate-650'}`}
              >
                Conversion Rates Lock
              </button>
              <button
                type="button"
                onClick={() => setCurrAdminTab('MANAGE')}
                className={`flex-1 py-3 text-xs font-black uppercase text-center border-b-2 transition ${currAdminTab === 'MANAGE' ? 'border-indigo-600 text-indigo-700 font-extrabold bg-slate-50/20' : 'border-transparent text-slate-400 hover:text-slate-650'}`}
              >
                Manage Active Currencies
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[50vh] overflow-y-auto">
              {currAdminTab === 'RATES' ? (
                <>
                  <p className="text-[11px] text-gray-500 leading-relaxed font-semibold">
                    Lock current conversion rates: <strong>1 Unit of original currency = specified amount of {tenderInfo.baseCurrency} Base.</strong>
                  </p>
                  <div className="space-y-3">
                    {activeCurrenciesList.map(curr => {
                      const code = curr.code;
                      const isBase = code === tenderInfo.baseCurrency;
                      const defaultRatesMap = getDefaultRatesMap(tenderInfo.baseCurrency);
                      const predefinedRate = defaultRatesMap[code]?.rate || 1;
                      const hasCustom = previousFixedRates[code] && previousFixedRates[code] !== predefinedRate;

                      return (
                        <div key={code} className="flex flex-col border-b border-gray-100 pb-2.5 gap-1 shadow-3xs p-1.5 rounded-lg">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-gray-700">
                              {code} ({curr.symbol}) <span className="font-semibold text-gray-400 text-[10px]">{curr.name}</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-gray-400">Rate:</span>
                              <input
                                type="number"
                                step="0.0001"
                                disabled={isBase}
                                value={rateEdits[code] !== undefined ? rateEdits[code] : String(predefinedRate)}
                                onChange={(e) => setRateEdits({ ...rateEdits, [code]: e.target.value })}
                                className="w-24 bg-slate-50 disabled:bg-gray-150 disabled:text-gray-400 border border-slate-200 text-xs font-mono font-bold text-right py-1 px-2.5 rounded-lg focus:outline-hidden focus:border-indigo-400 focus:bg-white"
                              />
                            </div>
                          </div>
                          {!isBase && (
                            <div className="flex justify-end gap-2 text-[9px] select-none text-slate-455 font-bold">
                              <span className="font-semibold mr-auto">Standard/Custom Rates:</span>
                              <button
                                type="button"
                                onClick={() => setRateEdits({ ...rateEdits, [code]: String(predefinedRate) })}
                                className="text-indigo-650 hover:text-indigo-850 hover:underline"
                              >
                                Predefined ({predefinedRate})
                              </button>
                              {hasCustom && (
                                <>
                                  <span className="text-slate-200">|</span>
                                  <button
                                    type="button"
                                    onClick={() => setRateEdits({ ...rateEdits, [code]: String(previousFixedRates[code]) })}
                                    className="text-purple-600 hover:text-purple-800 hover:underline"
                                    title="Applies last customized fixed rate"
                                  >
                                    Remembered ({previousFixedRates[code]})
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  {/* Currencies management card */}
                  <div className="space-y-2.5">
                    <h4 className="text-[10px] uppercase font-black tracking-widest text-slate-400 block font-sans">Active Currencies (Shift Hierarchy)</h4>
                    <div className="space-y-1.5 select-none">
                      {activeCurrenciesList.map((curr, idx) => {
                        const isBase = curr.code === tenderInfo.baseCurrency;
                        return (
                          <div key={curr.code} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-150 font-sans shadow-3xs">
                            <div className="space-y-0.5 text-left">
                              <span className="text-xs font-black text-slate-800">{curr.code} ({curr.symbol})</span>
                              <span className="text-[10px] text-slate-450 block font-bold leading-none">{curr.name} • 1 Unit = ${curr.rateToBaseUSD} USD</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {/* Shift Hierarchy button */}
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleReorderCurrency(idx, 'UP')}
                                className="p-1 hover:bg-slate-200 hover:text-indigo-700 text-slate-400 rounded-md transition text-[10px] disabled:opacity-30 disabled:cursor-not-allowed font-bold"
                                title="Move currency up in priority sequence"
                              >
                                ▲
                              </button>
                              <button
                                type="button"
                                disabled={idx === activeCurrenciesList.length - 1}
                                onClick={() => handleReorderCurrency(idx, 'DOWN')}
                                className="p-1 hover:bg-slate-200 hover:text-indigo-700 text-slate-400 rounded-md transition text-[10px] disabled:opacity-30 disabled:cursor-not-allowed font-bold"
                                title="Move currency down in priority sequence"
                              >
                                ▼
                              </button>
                              
                              {/* Deletion button only if not active base */}
                              <button
                                type="button"
                                disabled={isBase}
                                onClick={() => handleDeleteCurrency(curr.code)}
                                className="text-slate-400 hover:text-red-500 hover:bg-red-50 p-1 rounded-md transition text-[11px] disabled:opacity-30 disabled:cursor-not-allowed font-bold ml-1.5"
                                title="Delete currency"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Add New Currency Panel Container */}
                  <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-150 space-y-3 text-left">
                    <h4 className="text-[10px] uppercase font-black tracking-widest text-indigo-650 block font-sans">Initialize New Currency</h4>
                    
                    {/* Choose Presets */}
                    <div className="space-y-1">
                      <label className="text-[9px] uppercase font-black tracking-widest text-slate-400 block font-sans">Choose From Standard Presets</label>
                      <select
                        value={selectedPresetCode}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSelectedPresetCode(val);
                          if (val !== 'CUSTOM') {
                            const preset = PRESET_CURRENCY_OPTIONS.find(p => p.code === val);
                            if (preset) {
                              setNewCurrCode(preset.code);
                              setNewCurrName(preset.name);
                              setNewCurrSymbol(preset.symbol);
                              setNewCurrRate(String(preset.rateToBaseUSD));
                            }
                          } else {
                            setNewCurrCode('');
                            setNewCurrName('');
                            setNewCurrSymbol('');
                            setNewCurrRate('');
                          }
                        }}
                        className="w-full bg-white text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-hidden text-slate-705 font-bold cursor-pointer"
                      >
                        <option value="CUSTOM font-extrabold">-- Type Custom Currency --</option>
                        {PRESET_CURRENCY_OPTIONS.filter(pr => !activeCurrenciesList.some(a => a.code === pr.code)).map(pr => (
                          <option key={pr.code} value={pr.code}>{pr.code} ({pr.symbol}) - {pr.name}</option>
                        ))}
                      </select>
                    </div>

                    {selectedPresetCode === 'CUSTOM' && (
                      <div className="grid grid-cols-2 gap-2 text-left">
                        <div className="space-y-1">
                          <label className="text-[9px] uppercase font-black text-slate-400 tracking-widest block font-sans">Currency ISO Code</label>
                          <input
                            type="text"
                            maxLength={3}
                            value={newCurrCode}
                            onChange={(e) => setNewCurrCode(e.target.value.toUpperCase())}
                            className="w-full bg-white text-xs border border-slate-200 rounded-lg px-2 py-1.5 text-slate-800 font-bold"
                            placeholder="E.g. CAD"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] uppercase font-black text-slate-400 tracking-widest block font-sans">Currency Symbol</label>
                          <input
                            type="text"
                            value={newCurrSymbol}
                            onChange={(e) => setNewCurrSymbol(e.target.value)}
                            className="w-full bg-white text-xs border border-slate-200 rounded-lg px-2 py-1.5 text-slate-800"
                            placeholder="E.g. C$"
                          />
                        </div>
                        <div className="space-y-1 col-span-2">
                          <label className="text-[9px] uppercase font-black text-slate-400 tracking-widest block font-sans">Full Currency Name</label>
                          <input
                            type="text"
                            value={newCurrName}
                            onChange={(e) => setNewCurrName(e.target.value)}
                            className="w-full bg-white text-xs border border-slate-200 rounded-lg px-2 py-1.5 text-slate-800"
                            placeholder="E.g. Canadian Dollar"
                          />
                        </div>
                        <div className="space-y-1 col-span-2">
                          <label className="text-[9px] uppercase font-black text-slate-400 tracking-widest block font-sans">Rate to 1 US Dollar (USD)</label>
                          <input
                            type="number"
                            step="0.0001"
                            value={newCurrRate}
                            onChange={(e) => setNewCurrRate(e.target.value)}
                            className="w-full bg-white text-xs border border-slate-200 rounded-lg px-2 py-1.5 text-slate-800 font-mono font-bold"
                            placeholder="E.g. 0.73"
                          />
                          <span className="text-[8px] text-slate-400 block font-semibold leading-none mt-0.5 mt-1 block">Determines conversion factor based on active base</span>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleAddCurrency}
                      className="w-full bg-indigo-650 hover:bg-indigo-700 text-white text-xs font-black py-2 rounded-lg transition uppercase tracking-wider cursor-pointer"
                    >
                      Add Currency to Active Panel
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-gray-50 px-6 py-4 flex justify-end gap-2 text-right">
              <button
                onClick={() => setShowRateModal(false)}
                className="text-xs font-bold text-gray-500 bg-white hover:bg-gray-100 px-4 py-2 border border-gray-200 rounded-lg transition shadow-3xs"
              >
                Cancel
              </button>
              <button
                onClick={saveRateModal}
                className="text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-4 py-2 rounded-lg shadow-xs transition"
              >
                Update & Settle Rates
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TENDER PORTAL PRINT & PDF PERSISTENCE MODAL */}
      {showPrintModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          {/* Inject dynamic printing layout stylesheets */}
          <style dangerouslySetInnerHTML={{ __html: `
            @media print {
              /* Hide everything in the UI */
              body * {
                visibility: hidden !important;
              }
              /* Reveal strictly the printed paper document content */
              #print-capture-section, #print-capture-section * {
                visibility: visible !important;
                color-adjust: exact !important;
                -webkit-print-color-adjust: exact !important;
              }
              #print-capture-section {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                margin: 0 !important;
                padding: .5in !important;
                background: white !important;
                box-shadow: none !important;
                border: none !important;
              }
              .no-print {
                display: none !important;
              }
              /* Ensure table headers are printed on each page break and look crisp */
              thead {
                display: table-header-group !important;
              }
              tr {
                page-break-inside: avoid !important;
              }
            }
          `}} />

          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-7xl flex flex-col lg:flex-row shadow-2xl h-[90vh] overflow-hidden animate-in zoom-in-95 duration-250">
            {/* Left Control Panel inside printer modal */}
            <div className="lg:w-80 w-full p-6 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col gap-5 overflow-y-auto no-print">
              <div className="space-y-1">
                <h3 className="text-white text-base font-black uppercase tracking-wider flex items-center gap-1.5">
                  <Printer className="h-4.5 w-4.5 text-indigo-400" />
                  PDF & Print Setup
                </h3>
                <p className="text-slate-400 text-[11px] leading-relaxed">
                  Design a professional tender bid ready to share with business stakeholders instantly.
                </p>
              </div>

              {/* Form entries for prospectus customization */}
              <div className="space-y-4 flex-grow overflow-y-auto pr-1">
                {/* Title */}
                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-black tracking-widest block font-sans">
                    Document Bid Title / Heading
                  </label>
                  <input
                    type="text"
                    value={printDocTitle}
                    onChange={(e) => setPrintDocTitle(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg text-xs text-white px-3 py-2 font-bold focus:ring-1 focus:ring-indigo-400 focus:outline-hidden"
                    placeholder="E.g. Commercial Proposal Bid"
                  />
                </div>

                {/* Client Reference */}
                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-black tracking-widest block font-sans">
                    Client Name / Procurement Committee
                  </label>
                  <input
                    type="text"
                    value={printClientCompany}
                    onChange={(e) => setPrintClientCompany(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700/60 text-xs text-white rounded-lg px-3 py-2 font-bold focus:ring-1 focus:ring-indigo-400 focus:outline-hidden"
                  />
                </div>

                {/* Validity terms */}
                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-black tracking-widest block font-sans">
                    Tender validity term
                  </label>
                  <input
                    type="text"
                    value={printValidity}
                    onChange={(e) => setPrintValidity(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700/60 text-xs text-white rounded-lg px-3 py-2 focus:ring-1 focus:ring-indigo-400 focus:outline-hidden"
                  />
                </div>

                {/* Delivery Terms */}
                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-black tracking-widest block font-sans">
                    Commercial Delivery Terms / Port rules
                  </label>
                  <input
                    type="text"
                    value={printDeliverySettings}
                    onChange={(e) => setPrintDeliverySettings(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700/60 text-xs text-white rounded-lg px-3 py-2 focus:ring-1 focus:ring-indigo-400 focus:outline-hidden"
                  />
                </div>

                {/* Header color theme picker */}
                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-black tracking-widest block font-sans">
                    Corporate Palette Accent Theme
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPrintColorTheme('DARK_BLUE')}
                      className={`text-[9px] font-black uppercase text-center rounded-lg p-2 transition cursor-pointer ${printColorTheme === 'DARK_BLUE' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-805 text-slate-400 hover:bg-slate-750'}`}
                    >
                      Navy Blue
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintColorTheme('SLATE')}
                      className={`text-[9px] font-black uppercase text-center rounded-lg p-2 transition cursor-pointer ${printColorTheme === 'SLATE' ? 'bg-slate-600 text-white shadow-md' : 'bg-slate-805 text-slate-400 hover:bg-slate-750'}`}
                    >
                      Slate Gray
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintColorTheme('EMERALD')}
                      className={`text-[9px] font-black uppercase text-center rounded-lg p-2 transition cursor-pointer ${printColorTheme === 'EMERALD' ? 'bg-emerald-600 text-white shadow-md' : 'bg-slate-805 text-slate-400 hover:bg-slate-750'}`}
                    >
                      Emerald
                    </button>
                  </div>
                </div>
              </div>

              {/* Action buttons inside setup portal */}
              <div className="space-y-2.5 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black py-2.5 px-4 rounded-xl shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer uppercase tracking-wider"
                >
                  <Printer className="h-4 w-4" />
                  Print / Save as PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  className="w-full bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white text-xs font-black py-2 rounded-xl transition cursor-pointer text-center"
                >
                  Return to Matrix Editing
                </button>
              </div>
            </div>

            {/* Right Pane: Live Elegant Tender Preview Workspace */}
            <div className="flex-1 bg-slate-950 p-6 md:p-8 overflow-y-auto flex items-center justify-center">
              <div 
                id="print-capture-section" 
                className="w-full max-w-[8.5in] bg-white rounded-2xl shadow-xl p-8 text-black min-h-[11in] font-sans flex flex-col justify-between border border-slate-200"
              >
                <div>
                  {/* Prospectus custom corporate header matching selected accent */}
                  <div className={`p-6 rounded-xl text-white mb-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${printColorTheme === 'DARK_BLUE' ? 'bg-slate-900 border-l-8 border-indigo-500' : printColorTheme === 'SLATE' ? 'bg-slate-800 border-l-8 border-slate-400' : 'bg-slate-900 border-l-8 border-emerald-500'}`}>
                    <div className="space-y-1">
                      <h1 className="text-xl md:text-2xl font-black tracking-tight uppercase block">{printDocTitle}</h1>
                      <div className="text-[10px] uppercase font-bold tracking-widest text-slate-300">
                        Prospectus Bid Reference Prospectus
                      </div>
                    </div>
                    <div className="text-left md:text-right space-y-1">
                      <div className="text-xs font-extrabold font-mono uppercase bg-black/32 px-2.5 py-1 rounded inline-block">
                        RFQ: #{tenderInfo.tenderNumber || 'PROPOSAL-O1'}
                      </div>
                      <div className="text-[10px] text-slate-300 font-bold block">
                        Registered: {new Date().toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  {/* Metadata commercial block */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-b border-gray-200 pb-5 mb-5 text-xs font-sans">
                    <div className="space-y-2 text-left">
                      <div>
                        <span className="text-[9px] uppercase tracking-widest font-black text-gray-400 block mb-0.5">ATTENTION / CLIENT:</span>
                        <span className="font-bold text-gray-800 block text-xs">{printClientCompany}</span>
                      </div>
                      <div>
                        <span className="text-[9px] uppercase tracking-widest font-black text-gray-400 block mb-0.5">QUOTATION VALIDITY PERIOD:</span>
                        <span className="font-semibold text-gray-700 block text-xs">{printValidity}</span>
                      </div>
                    </div>
                    <div className="space-y-2 text-left">
                      <div>
                        <span className="text-[9px] uppercase tracking-widest font-black text-gray-400 block mb-0.5">DELIVERY & WAREHOUSE PORT TERMS:</span>
                        <span className="font-bold text-gray-800 block text-xs">{printDeliverySettings}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[9px] uppercase tracking-widest font-black text-gray-400 block mb-0.5">STANDARD BASE CURRENCY:</span>
                          <span className="font-extrabold text-slate-850 block">{tenderInfo.baseCurrency}</span>
                        </div>
                        <div>
                          <span className="text-[9px] uppercase tracking-widest font-black text-gray-400 block mb-0.5">ESTIMATION METHOD:</span>
                          <span className="font-bold text-slate-850 uppercase text-[10px] block">Unified Auto-Price</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Commercial scorecard row */}
                  <div className="grid grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 mb-6 text-center">
                    <div>
                      <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-0.5 font-sans">Line Items</div>
                      <span className="text-base font-extrabold text-slate-850 font-mono block">{calculatedItems.length}</span>
                    </div>
                    <div>
                      <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-0.5 font-sans">Tender Quantity</div>
                      <span className="text-base font-extrabold text-slate-850 font-mono block">
                        {calculatedItems.reduce((acc, it) => acc + it.quantity, 0)}
                      </span>
                    </div>
                    <div>
                      <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-0.5 font-sans font-medium">Landed Cost ({tenderInfo.baseCurrency})</div>
                      <span className="text-base font-extrabold text-slate-850 font-mono block">
                        {formatCurrency(calculatedItems.reduce((acc, it) => acc + (it.baseTotalCost || 0), 0), tenderInfo.baseCurrency)}
                      </span>
                    </div>
                    <div>
                      <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-0.5 font-sans">TOTAL BID VALUE</div>
                      <span className="text-lg font-black text-emerald-700 font-mono block">
                        {formatCurrency(calculatedItems.reduce((acc, it) => acc + (it.totalSellingPrice || 0), 0), tenderInfo.baseCurrency)}
                      </span>
                    </div>
                  </div>

                  {/* Main Prospectus Table */}
                  <div className="block overflow-x-auto border border-gray-200 rounded-xl overflow-hidden mb-6">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className={`text-[10px] uppercase font-extrabold text-white tracking-wider ${printColorTheme === 'DARK_BLUE' ? 'bg-slate-900 border-b border-indigo-500' : printColorTheme === 'SLATE' ? 'bg-slate-800 border-b border-slate-400' : 'bg-slate-900 border-b border-emerald-500'}`}>
                          <th className="py-2.5 px-3 w-12 text-center text-slate-300">S.No</th>
                          <th className="py-2.5 px-4 w-48 text-left text-white font-bold">Part Number</th>
                          <th className="py-2.5 px-4 text-left text-white font-bold">Description</th>
                          <th className="py-2.5 px-4 text-left text-white font-bold">Manufacturer</th>
                          <th className="py-2.5 px-3 w-16 text-center text-white font-bold">Qty</th>
                          <th className="py-2.5 px-4 text-right text-white font-bold">Landed Cost ({tenderInfo.baseCurrency})</th>
                          <th className="py-2.5 px-4 text-right text-white font-bold">Selling Price ({tenderInfo.baseCurrency})</th>
                          <th className="py-2.5 px-4 text-right text-white font-bold">Total Value ({tenderInfo.baseCurrency})</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-150">
                        {calculatedItems.map((item, index) => (
                          <tr key={item.id} className={`${index % 2 === 0 ? 'bg-white' : 'bg-gray-50/70'} hover:bg-slate-50/30 transition`}>
                            <td className="py-2 px-3 text-center text-slate-400 font-mono text-[10px]">{index + 1}</td>
                            <td className="py-2 px-4 w-48 font-bold font-mono text-gray-800 whitespace-normal break-words leading-tight">{item.code}</td>
                            <td className="py-2 px-4 text-gray-700 font-semibold leading-snug whitespace-normal break-words">{item.description}</td>
                            <td className="py-2 px-4 text-gray-600 font-medium">{item.manufacturer || 'Common'}</td>
                            <td className="py-2 px-3 text-center text-gray-800 font-semibold font-mono">{item.quantity}</td>
                            <td className="py-2 px-4 text-right text-slate-500 font-mono">{formatCurrency(item.baseTotalCost / item.quantity, tenderInfo.baseCurrency)}</td>
                            <td className="py-2 px-4 text-right text-slate-700 font-mono">{formatCurrency(item.unitSellingPrice, tenderInfo.baseCurrency)}</td>
                            <td className="py-2 px-4 text-right text-emerald-800 font-mono font-bold">
                              {formatCurrency(item.totalSellingPrice, tenderInfo.baseCurrency)}
                            </td>
                          </tr>
                        ))}

                        {/* Grand Total Row Highlighted */}
                        <tr className="bg-gray-50 font-bold border-t-2 border-gray-400">
                          <td colSpan={5} className="py-3 px-4 text-right font-black uppercase text-[10px] text-slate-755">
                            Grand Total Bid Value
                          </td>
                          <td className="py-3 px-4 text-right text-slate-700 font-mono font-bold">
                            {formatCurrency(calculatedItems.reduce((acc, it) => acc + (it.baseTotalCost || 0), 0), tenderInfo.baseCurrency)}
                          </td>
                          <td className="py-3 px-4"></td>
                          <td className="py-3 px-4 text-right text-emerald-800 font-mono font-extrabold text-sm border-b-4 border-double border-emerald-600">
                            {formatCurrency(calculatedItems.reduce((acc, it) => acc + (it.totalSellingPrice || 0), 0), tenderInfo.baseCurrency)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Commercial summary of profit values */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-dashed border-gray-200 pt-5 text-[11px] leading-relaxed text-gray-500 mb-8">
                    <div className="text-left">
                      <p className="font-semibold text-gray-750 mb-1 block">Tender Terms & Conditions of Delivery</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-left text-gray-500">
                        <li>All values quoted on this proposal prospectus represents actual commercial cost summaries.</li>
                        <li>Prices include pre-calculated manufacturer discounts, and allocated logistics fees.</li>
                        <li>Payments should be remitted according to instructions specified in RFP contract terms.</li>
                      </ul>
                    </div>
                    <div>
                      <table className="w-full text-[11px] text-right">
                        <tbody>
                          <tr>
                            <td className="py-1 text-left text-gray-500">Gross Ex-works Local Cost equivalents:</td>
                            <td className="py-1 font-mono text-gray-800">{formatCurrency(calculatedItems.reduce((acc, it) => acc + (it.localTotalCost || 0), 0), tenderInfo.baseCurrency)}</td>
                          </tr>
                          <tr>
                            <td className="py-1 text-left text-gray-500">Logistics & Customs Duty Allocations:</td>
                            <td className="py-1 font-mono text-gray-800">
                              {formatCurrency(
                                calculatedItems.reduce((acc, it) => acc + (it.allocatedShipping || 0) + (it.allocatedClearance || 0), 0), 
                                tenderInfo.baseCurrency
                              )}
                            </td>
                          </tr>
                          <tr className="border-t border-gray-200">
                            <td className="py-1 text-left text-slate-900 font-bold">Net Profit Margin Target value:</td>
                            <td className="py-1 font-mono font-semibold text-emerald-700 text-xs">
                              {formatCurrency(
                                calculatedItems.reduce((acc, it) => acc + (it.profitMargin || 0), 0), 
                                tenderInfo.baseCurrency
                              )}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Professional corporate signature block */}
                <div className="border-t border-gray-200 pt-10 mt-10">
                  <div className="flex flex-col sm:flex-row justify-between items-center gap-6 text-center text-xs">
                    <div>
                      <div className="w-48 border-b border-gray-300 mx-auto mb-2 py-4"></div>
                      <p className="font-bold text-gray-700 block">Prepared By / Bid Estimator</p>
                      <p className="text-[10px] text-gray-400 block uppercase">Commercial Planning Division</p>
                    </div>
                    <div className="text-[10px] text-gray-400 max-w-xs font-semibold">
                      This Quotation Prospectus tender proposal was generated securely. All calculations inside settled as verified.
                    </div>
                    <div>
                      <div className="w-48 border-b border-gray-300 mx-auto mb-2 py-4"></div>
                      <p className="font-bold text-gray-700 block">Authorized Stamps / Approval Signature</p>
                      <p className="text-[10px] text-gray-400 block uppercase">Client Representative Panel</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SPREADSHEET FLOATING RIGHT-CLICK CONTEXT MENU overlay */}
      {contextMenu && (
        <>
          <div 
            className="fixed inset-0 z-40 bg-transparent" 
            onClick={() => setContextMenu(null)} 
          />
          <div 
            style={{ top: contextMenu.y, left: contextMenu.x }}
            className="fixed z-50 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 min-w-[200px] text-xs font-sans text-slate-755 flex flex-col animate-in fade-in zoom-in-95 duration-100"
          >
            {/* COLUMN OPERATION ACTIONS */}
            {contextMenu.rowIdx === -1 && (
              <>
                <div className="px-3 py-1 text-[10px] text-slate-400 font-extrabold uppercase border-b border-slate-100 pb-1.5 mb-1">
                  Column: {contextMenu.colKey}
                </div>
                <button 
                  onClick={() => handleContextAction(frozenCols.includes(contextMenu.colKey) ? 'unfreeze' : 'freeze')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-indigo-50 hover:text-indigo-700 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>📌</span> {frozenCols.includes(contextMenu.colKey) ? 'Unfreeze Column' : 'Freeze Column'}
                </button>
                <button 
                  onClick={() => handleContextAction('hide')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-indigo-50 hover:text-indigo-700 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>👁️</span> Hide Column
                </button>
                <button 
                  onClick={() => handleContextAction('sort_asc')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-slate-100 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>🔼</span> Sort Ascending
                </button>
                <button 
                  onClick={() => handleContextAction('sort_desc')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-slate-100 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>🔽</span> Sort Descending
                </button>
              </>
            )}

            {/* ROW OPERATION ACTIONS */}
            {contextMenu.colKey === '__ROW_HEADER__' && (
              <>
                <div className="px-3 py-1 text-[10px] text-slate-400 font-extrabold uppercase border-b border-slate-100 pb-1.5 mb-1">
                  Row: {contextMenu.rowIdx + 1}
                </div>
                <button 
                  onClick={() => handleContextAction('insert')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-indigo-50 hover:text-indigo-700 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>➕</span> Insert Row Above
                </button>
                <button 
                  onClick={() => handleContextAction('duplicate')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-indigo-50 hover:text-indigo-700 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>👥</span> Duplicate Row
                </button>
                <button 
                  onClick={() => handleContextAction('copy')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-slate-100 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>📋</span> Copy Row
                </button>
                <button 
                  onClick={() => handleContextAction('paste')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-slate-100 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>📁</span> Paste Row TSV data
                </button>
                <button 
                  onClick={() => handleContextAction('delete')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-red-50 text-red-600 hover:text-red-700 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>🗑️</span> Delete Row
                </button>
              </>
            )}

            {/* INDIVIDUAL CELLS ACTIONS */}
            {contextMenu.rowIdx !== -1 && contextMenu.colKey !== '__ROW_HEADER__' && (
              <>
                <div className="px-3 py-1 text-[10px] text-slate-400 font-extrabold uppercase border-b border-slate-100 pb-1.5 mb-1">
                  Cell Operations
                </div>
                <button 
                  onClick={() => handleContextAction('copy')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-indigo-50 hover:text-indigo-700 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>📋</span> Copy (Ctrl+C)
                </button>
                <button 
                  onClick={() => handleContextAction('cut')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-indigo-50 hover:text-indigo-700 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>✂️</span> Cut (Ctrl+X)
                </button>
                <button 
                  onClick={() => handleContextAction('paste')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-indigo-50 hover:text-indigo-700 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>📁</span> Paste (Ctrl+V)
                </button>
                <button 
                  onClick={() => handleContextAction('clear')}
                  className="w-full text-left px-3 py-1.5 rounded-md hover:bg-red-50 text-red-650 hover:text-red-750 transition flex items-center gap-2 cursor-pointer"
                >
                  <span>🗑️</span> Clear Contents (Delete)
                </button>
              </>
            )}
          </div>
        </>
      )}

    </div>
  );
};
