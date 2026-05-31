export interface HistoricalQuote {
  id: string;
  code: string;
  description: string;
  category: string;
  currency: string;
  localUnitCost: number;
  markupPercent: number;
  tenderNumber: string;
  clientName: string;
  quoteDate: string;
}

export const HISTORICAL_QUOTES: HistoricalQuote[] = [
  {
    id: "hq-1",
    code: "EQ-RACK-01",
    description: "Industrial Edge Server Node Cabinet (Premium High Wattage)",
    category: "Equipment",
    currency: "USD",
    localUnitCost: 6200,
    markupPercent: 20,
    tenderNumber: "TND-2025-X01",
    clientName: "Global Tech Solutions",
    quoteDate: "2025-08-12"
  },
  {
    id: "hq-2",
    code: "MT-CAB-55",
    description: "Shielded Pure Copper Fiber Optical Cable (1000m roll)",
    category: "Materials",
    currency: "EUR",
    localUnitCost: 350,
    markupPercent: 15,
    tenderNumber: "TND-2025-X02",
    clientName: "Euro Grid Connectors",
    quoteDate: "2025-09-01"
  },
  {
    id: "hq-3",
    code: "LB-ENG-03",
    description: "Onsite Senior SCADA Integration Specialist (Hours)",
    category: "Labor",
    currency: "GBP",
    localUnitCost: 75,
    markupPercent: 10,
    tenderNumber: "RFQ-2024-001",
    clientName: "London Grid Power Ltd.",
    quoteDate: "2024-11-14"
  },
  {
    id: "hq-4",
    code: "SW-LIC-10",
    description: "Realtime Telemetry Database Annual Node Licenses",
    category: "Software",
    currency: "USD",
    localUnitCost: 11500,
    markupPercent: 12,
    tenderNumber: "CTR-2025-C9",
    clientName: "Austin Energy Board",
    quoteDate: "2025-10-30"
  },
  {
    id: "hq-5",
    code: "HW-FIRE-20",
    description: "Industrial High-Availability NextGen Security Firewall Node",
    category: "Equipment",
    currency: "KWD",
    localUnitCost: 1450,
    markupPercent: 18,
    tenderNumber: "KWD-TND-992",
    clientName: "Kuwait Telecomm Board",
    quoteDate: "2026-01-15"
  },
  {
    id: "hq-6",
    code: "EQ-SRV-99",
    description: "Blade Server Module Dual Intel Xeon 64-Core",
    category: "Equipment",
    currency: "KWD",
    localUnitCost: 3200,
    markupPercent: 22,
    tenderNumber: "KWD-RFQ-881",
    clientName: "Shuaiba Refinery Hub",
    quoteDate: "2026-02-10"
  },
  {
    id: "hq-7",
    code: "MT-PWR-12",
    description: "Uninterrupted Power Supply (UPS) hot-swappable 1.5kW Unit",
    category: "Materials",
    currency: "KWD",
    localUnitCost: 240,
    markupPercent: 15,
    tenderNumber: "KWD-RFQ-881",
    clientName: "Shuaiba Refinery Hub",
    quoteDate: "2026-02-12"
  },
  {
    id: "hq-8",
    code: "LB-NET-01",
    description: "Strategic Network Architect & Security Consultant",
    category: "Labor",
    currency: "KWD",
    localUnitCost: 65,
    markupPercent: 12,
    tenderNumber: "KWD-TND-992",
    clientName: "Kuwait Telecomm Board",
    quoteDate: "2026-01-20"
  },
  {
    id: "hq-9",
    code: "SW-OS-05",
    description: "Virtualized OS Cluster Premium Subscription Multi-Node",
    category: "Software",
    currency: "KWD",
    localUnitCost: 180,
    markupPercent: 10,
    tenderNumber: "KWD-TND-992",
    clientName: "Kuwait Telecomm Board",
    quoteDate: "2026-01-22"
  },
  {
    id: "hq-10",
    code: "EQ-MODEM-02",
    description: "Low-Latency Microwave Modem Transceiver Station",
    category: "Equipment",
    currency: "USD",
    localUnitCost: 4800,
    markupPercent: 25,
    tenderNumber: "TND-2025-M04",
    clientName: "Pacific Microwave Corp",
    quoteDate: "2025-12-05"
  }
];

// Allows saving items to custom historical quotes dynamic lists in localstorage, which append to this list!
export function getHistoricalQuotes(): HistoricalQuote[] {
  try {
    const saved = localStorage.getItem('tender_historical_quotes');
    if (saved) {
      const parsed = JSON.parse(saved);
      return [...HISTORICAL_QUOTES, ...parsed];
    }
  } catch (e) {
    console.error("Failed to read user historical quotes", e);
  }
  return HISTORICAL_QUOTES;
}

export function saveUserHistoricalQuote(item: HistoricalQuote) {
  try {
    const saved = localStorage.getItem('tender_historical_quotes');
    const list = saved ? JSON.parse(saved) : [];
    
    // De-duplicate if it shares same code and tender
    const filtered = list.filter((hq: HistoricalQuote) => !(hq.code === item.code && hq.tenderNumber === item.tenderNumber));
    localStorage.setItem('tender_historical_quotes', JSON.stringify([...filtered, item]));
  } catch (e) {
    console.error("Failed to append historical quote", e);
  }
}
