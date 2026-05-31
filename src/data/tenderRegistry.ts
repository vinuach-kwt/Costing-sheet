export interface TenderRegistryEntry {
  id: string;
  tenderNumber: string;
  title: string;
  authority: string;
  status: string; // "Open" | "Closed" | "Draft" | "Under Review" | "Submitted"
  awarded: 'Yes' | 'No' | 'Pending';
  estimatedValue: number;
  baseCurrency: string;
  itemsCount: number;
  lastUpdated: string;
  notes?: string;
}

const PRESET_REGISTRY_TENDERS: TenderRegistryEntry[] = [
  {
    id: "reg-1",
    tenderNumber: "TND-2026-X88",
    title: "Smart Grid System Expansion RFQ",
    authority: "Municipal Power Association",
    status: "Under Review",
    awarded: "Pending",
    estimatedValue: 45780,
    baseCurrency: "USD",
    itemsCount: 5,
    lastUpdated: "2026-05-28"
  },
  {
    id: "reg-2",
    tenderNumber: "KWD-TND-992",
    title: "Kuwait National Telecom Infrastructure Renewal",
    authority: "Kuwait Telecomm Board",
    status: "Closed",
    awarded: "Yes",
    estimatedValue: 12500,
    baseCurrency: "KWD",
    itemsCount: 3,
    lastUpdated: "2026-05-15",
    notes: "Awarded! Preparing final logistical arrangements and letter of credit."
  },
  {
    id: "reg-3",
    tenderNumber: "KWD-RFQ-881",
    title: "Shuaiba Refinery High-Availability Server cluster",
    authority: "Shuaiba Refinery Hub",
    status: "Closed",
    awarded: "No",
    estimatedValue: 8520,
    baseCurrency: "KWD",
    itemsCount: 2,
    lastUpdated: "2026-04-30",
    notes: "Lost to competitors due to timeline difference of 10 days."
  },
  {
    id: "reg-4",
    tenderNumber: "TND-2025-M04",
    title: "Microwave Wireless Node Backhaul Deployment",
    authority: "Pacific Microwave Corp",
    status: "Open",
    awarded: "Pending",
    estimatedValue: 18400,
    baseCurrency: "USD",
    itemsCount: 1,
    lastUpdated: "2026-05-29"
  }
];

export function getTenderRegistry(): TenderRegistryEntry[] {
  try {
    const saved = localStorage.getItem('tender_registry_index');
    if (saved) return JSON.parse(saved);
  } catch (e) {
    console.error("Failed to load tender registry index", e);
  }
  return PRESET_REGISTRY_TENDERS;
}

export function saveTenderRegistry(list: TenderRegistryEntry[]) {
  try {
    localStorage.setItem('tender_registry_index', JSON.stringify(list));
  } catch (e) {
    console.error("Failed to save tender registry index", e);
  }
}

export function addOrUpdateTenderRegistry(entry: TenderRegistryEntry) {
  const current = getTenderRegistry();
  const idx = current.findIndex(e => e.tenderNumber === entry.tenderNumber || e.id === entry.id);
  if (idx > -1) {
    current[idx] = { ...current[idx], ...entry };
  } else {
    current.push(entry);
  }
  saveTenderRegistry(current);
}
