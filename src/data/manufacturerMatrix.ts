import { CostCategory } from '../types';

export interface ManufacturerMatrixRecord {
  id: string;
  partNumber: string;
  description: string;
  manufacturerName: string;
  price: number;
  currency: string;
  category?: CostCategory;
}

export const PRESET_MANUFACTURER_MATRIX: ManufacturerMatrixRecord[] = [
  {
    id: "mfr-1",
    partNumber: "CIS-9300-48",
    description: "Cisco Catalyst 9300 48-Port PoE+ Network Switch",
    manufacturerName: "Cisco Systems",
    price: 4500,
    currency: "USD",
    category: "Equipment"
  },
  {
    id: "mfr-2",
    partNumber: "SCHN-LV4-250",
    description: "Schneider Masterpact MTZ2 2500A Circuit Breaker Power Unit",
    manufacturerName: "Schneider Electric",
    price: 3800,
    currency: "EUR",
    category: "Equipment"
  },
  {
    id: "mfr-3",
    partNumber: "SIEM-S7-1500",
    description: "Siemens SIMATIC S7-1500 Programmable Logic Controller (PLC)",
    manufacturerName: "Siemens AG",
    price: 1850,
    currency: "EUR",
    category: "Equipment"
  },
  {
    id: "mfr-4",
    partNumber: "DELL-R760-24",
    description: "Dell PowerEdge R760 Rack Server Intel Xeon Gold",
    manufacturerName: "Dell Technologies",
    price: 8900,
    currency: "USD",
    category: "Equipment"
  },
  {
    id: "mfr-5",
    partNumber: "FIBER-SM-DX",
    description: "Single-Mode Duplex Optical Fiber Patch Cord LC-LC 10m Pack",
    manufacturerName: "Corning Inc.",
    price: 15,
    currency: "USD",
    category: "Consumables"
  },
  {
    id: "mfr-6",
    partNumber: "KWD-CABL-X1",
    description: "Kuwait National Heavy Duty Power Cable armored copper 50m",
    manufacturerName: "Kuwait Cable Co.",
    price: 120,
    currency: "KWD",
    category: "Consumables"
  },
  {
    id: "mfr-7",
    partNumber: "CIS-FIRE-HA",
    description: "Cisco Firepower 2130 Enterprise Firewall Appliance High-Availability",
    manufacturerName: "Cisco Systems",
    price: 6400,
    currency: "USD",
    category: "Accessories"
  }
];

export function getManufacturerMatrix(): ManufacturerMatrixRecord[] {
  try {
    const saved = localStorage.getItem('tender_manufacturer_matrix');
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.error("Failed to read manufacturer matrix from localStorage", e);
  }
  // Store presets initially
  saveManufacturerMatrix(PRESET_MANUFACTURER_MATRIX);
  return PRESET_MANUFACTURER_MATRIX;
}

export function saveManufacturerMatrix(records: ManufacturerMatrixRecord[]): void {
  try {
    localStorage.setItem('tender_manufacturer_matrix', JSON.stringify(records));
  } catch (e) {
    console.error("Failed to save manufacturer matrix to localStorage", e);
  }
}

/**
 * Parsers pasted Excel/TSV/CSV text and returns parsed records
 */
export function parsePastedMatrixText(text: string): Omit<ManufacturerMatrixRecord, 'id'>[] {
  if (!text || !text.trim()) return [];
  
  const lines = text.split(/\r?\n/);
  const parsed: Omit<ManufacturerMatrixRecord, 'id'>[] = [];
  
  for (let line of lines) {
    line = line.trim();
    if (!line) continue;
    
    // Ignore header rows if detected
    if (
      line.toLowerCase().includes('part number') || 
      line.toLowerCase().includes('partnumber') ||
      line.toLowerCase().includes('mfr price')
    ) {
      continue;
    }
    
    // Try tabs first (spreadsheets usually paste as tab-delimited)
    let parts = line.split('\t');
    if (parts.length < 2) {
      // Fallback to commas/semicolons
      parts = line.split(/,|;/);
    }
    
    // Clean parts
    const cleanParts = parts.map(p => p.trim());
    if (cleanParts.length === 0 || !cleanParts[0]) continue;
    
    // Column Index Mapping Guesses:
    // We assume columns: [Part Number/Code], [Description], [Manufacturer Name], [Price], [Currency], [Category] (or varying formats)
    const partNumber = cleanParts[0];
    const description = cleanParts[1] || `${partNumber} item`;
    const manufacturerName = cleanParts[2] || "Generic";
    
    // Parse price
    let priceStr = cleanParts[3] || "0";
    // Remove currency symbols, commas
    priceStr = priceStr.replace(/[^\d.]/g, '');
    const price = parseFloat(priceStr) || 0;
    
    const currency = (cleanParts[4] || "USD").toUpperCase();
    
    // Category mapping guess
    let category: CostCategory = "Equipment";
    if (cleanParts[5]) {
      const catInput = cleanParts[5].toLowerCase();
      if (catInput.includes('reagent') || catInput.includes('assay')) category = 'Reagents';
      else if (catInput.includes('consum') || catInput.includes('tube') || catInput.includes('material') || catInput.includes('cable') || catInput.includes('cord')) category = 'Consumables';
      else if (catInput.includes('accessory') || catInput.includes('kit') || catInput.includes('bracket') || catInput.includes('mount')) category = 'Accessories';
      else if (catInput.includes('equip') || catInput.includes('server') || catInput.includes('anal') || catInput.includes('machine')) category = 'Equipment';
    } else {
      // Smart default based on name
      const descLower = description.toLowerCase();
      if (descLower.includes('reagent') || descLower.includes('assay') || descLower.includes('antibody') || descLower.includes('test')) {
        category = 'Reagents';
      } else if (descLower.includes('cable') || descLower.includes('wire') || descLower.includes('material') || descLower.includes('tube') || descLower.includes('glass') || descLower.includes('bag') || descLower.includes('cuvette')) {
        category = 'Consumables';
      } else if (descLower.includes('bracket') || descLower.includes('kit') || descLower.includes('opt') || descLower.includes('mount') || descLower.includes('sensor')) {
        category = 'Accessories';
      }
    }
    
    parsed.push({
      partNumber,
      description,
      manufacturerName,
      price,
      currency,
      category
    });
  }
  
  return parsed;
}
