import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
app.use(express.json());

const PORT = 3000;

// Lazy initialize Gemini AI safe guard
let aiClient: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      console.warn("GEMINI_API_KEY is not defined. AI functions will run in sandbox mode with mock responses.");
    }
    aiClient = new GoogleGenAI({
      apiKey: key || "MOCK_KEY",
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// 1. Health Endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// 2. Endpoint: AI Parse/Generate Costing Items from description
app.post("/api/gemini/generate-items", async (req, res) => {
  const { tenderDescription, baseCurrency } = req.body;

  if (!tenderDescription) {
    return res.status(400).json({ error: "Tender description is required" });
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    // Return mock response if no API Key is available to prevent crashing
    return res.json({
      items: [
        {
          code: "EQ-001",
          description: "High-Speed Commercial Grade Server Rack (estimated based on context)",
          category: "Equipment",
          currency: "USD",
          quantity: 2,
          localUnitCost: 4500,
          exchangeRate: 1.0,
          shippingFee: 250,
          clearanceFee: 120,
          markupPercent: 20
        },
        {
          code: "MT-002",
          description: "Premium Cat6a Shielded Network Cables (500m Roll)",
          category: "Materials",
          currency: "EUR",
          quantity: 5,
          localUnitCost: 280,
          exchangeRate: 1.09,
          shippingFee: 30,
          clearanceFee: 15,
          markupPercent: 18
        },
        {
          code: "LB-003",
          description: "Senior Infrastructure & Deployment Engineer",
          category: "Labor",
          currency: "GBP",
          quantity: 120,
          localUnitCost: 65,
          exchangeRate: 1.27,
          shippingFee: 0,
          clearanceFee: 0,
          markupPercent: 15
        },
        {
          code: "SW-004",
          description: "Enterprise Firewall Configuration License (Annual)",
          category: "Software",
          currency: "USD",
          quantity: 1,
          localUnitCost: 3200,
          exchangeRate: 1.0,
          shippingFee: 0,
          clearanceFee: 0,
          markupPercent: 10
        }
      ],
      suggestedTenderNumber: "TND-" + Math.floor(100000 + Math.random() * 900000),
      suggestedExpiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      sourceNote: "Sandbox Mock Mode (Set your GEMINI_API_KEY key in Secrets panel for real AI suggestions!)"
    });
  }

  try {
    const ai = getGenAI();
    const prompt = `You are a Tender Costing Specialist. Parse the following tender requirements / request description and generate an itemized costing breakdown list appropriate for standard bidding.
Return elements of direct cost including: Serial Code, Item Description, Category (one of: Equipment, Materials, Labor, Logistics, Subcontracting, Software, Contingency, Admin & Fees), safe reasonable Currency (choose internationally standard codes like USD, EUR, GBP, JPY, CAD, INR, AED etc.), realistic Quantity, and assumed Local Unit Cost.
Also allocate estimated typical shippingFee (in the same local currency) and clearanceFee (local currency), and standard markupPercent (e.g. 15 for 15% mark up).

Base Currency chosen by user: ${baseCurrency}

Tender Description:
"${tenderDescription}"`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["items", "suggestedTenderNumber", "suggestedExpiryDate"],
          properties: {
            suggestedTenderNumber: {
              type: Type.STRING,
              description: "A professional generated tender reference number, e.g. TND-2026-X89"
            },
            suggestedExpiryDate: {
              type: Type.STRING,
              description: "A calculated realistic bid expiry date as YYYY-MM-DD (typically 1-3 months from now)"
            },
            items: {
              type: Type.ARRAY,
              description: "List of itemized lines derived for budgeting",
              items: {
                type: Type.OBJECT,
                required: ["code", "description", "category", "currency", "quantity", "localUnitCost", "shippingFee", "clearanceFee", "markupPercent"],
                properties: {
                  code: { type: Type.STRING, description: "Item serial or lookup code, e.g. EQ-01" },
                  description: { type: Type.STRING, description: "Detailed descriptive item / asset name" },
                  category: { 
                    type: Type.STRING, 
                    description: "Cost classification",
                    enum: ["Equipment", "Materials", "Labor", "Logistics", "Subcontracting", "Software", "Contingency", "Admin & Fees"]
                  },
                  currency: { type: Type.STRING, description: "Recommended currency code for procurement (e.g., USD, EUR, JPY, GBP, INR, AED)" },
                  quantity: { type: Type.INTEGER, description: "Reasonable quantity needed" },
                  localUnitCost: { type: Type.NUMBER, description: "Realistic local unit cost in that specific local currency" },
                  shippingFee: { type: Type.NUMBER, description: "Esimated logistics/shipping cost per unit in the local currency" },
                  clearanceFee: { type: Type.NUMBER, description: "Estimated import/customs clearance cost per unit in the local currency" },
                  markupPercent: { type: Type.NUMBER, description: "Recommended margin markup percentage (e.g. 15-25)" }
                }
              }
            }
          }
        }
      }
    });

    const text = response.text;
    if (!text) {
      throw new Error("No response from Gemini");
    }

    const parsed = JSON.parse(text);
    res.json(parsed);
  } catch (error) {
    console.error("Gemini items parser error:", error);
    res.status(500).json({ error: "Failed to generate items", details: String(error) });
  }
});

// 3. Endpoint: Audit sheet and provide risk margins
app.post("/api/gemini/analyze-sheet", async (req, res) => {
  const { tenderInfo, lineItems } = req.body;

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return res.json({
      auditHtml: `<h4><strong>Tender Cost Audit Report (Sandbox Sandbox Mode)</strong></h4>
      <p>Configure your <strong>GEMINI_API_KEY</strong> in the Secrets panel to obtain automated, deep financial analysis of your biddings!</p>
      <ul>
        <li><strong>Currency Exposure:</strong> Multiple currencies were utilized. Note that currency fluctuations could affect margins by ±5%.</li>
        <li><strong>Item Omissions:</strong> Ensure that local contingencies and local delivery costs have been accounted for properly.</li>
        <li><strong>Markup Analysis:</strong> A typical healthy margin of 15% to 20% should be targeted depending on competitive landscape.</li>
      </ul>`
    });
  }

  try {
    const ai = getGenAI();
    const prompt = `You are an expert Tender Auditor and Financial Controller. Analyze the following costing status of a tender bid, detect issues or gaps, evaluate risk, check currency exposures, and write a high-value audit assessment.

Tender Information:
- Tender Number: ${tenderInfo.tenderNumber}
- Base Consolidated Currency: ${tenderInfo.baseCurrency}
- Expiry Date: ${tenderInfo.expiryDate}
- Shipping Allocation Policy: ${tenderInfo.shippingAllocation} (Global Fee: ${tenderInfo.globalShippingFee})
- Customs/Clearance Policy: ${tenderInfo.clearanceAllocation} (Global Fee: ${tenderInfo.globalClearanceFee})

Line items submitted (with conversions/margins):
${JSON.stringify(lineItems.map((item: any) => ({
  code: item.code,
  desc: item.description,
  category: item.category,
  qty: item.quantity,
  currency: item.currency,
  localUnit: item.localUnitCost,
  exchangeRateUsed: item.exchangeRate,
  baseRawTotal: item.quantity * item.localUnitCost * item.exchangeRate,
  markupPercent: item.markupPercent
})), null, 2)}

Provide a strict, professional financial audit structured in elegant HTML markdown layout, focusing on three core criteria:
1. **Financial Strength & Risk Evaluation** (analyze markup margins, total allocation consistency, currency rate fluctuation risks).
2. **Missing Omissions or Compliance Warning Alerts** (such as warning them if they forgot software licenses, delivery costs, clearance buffers, or if the tender expiry is dangerously close!).
3. **Strategic Bidding Recommendations** (concrete bidding suggestions to increase hit rate while protecting margins).

Write directly in conversational, highly professional language. Keep it engaging and scannable. Do not output anything other than clean nested HTML components (using simple tags like <div>, <h4>, <ul>, <li>, <strong>, <p>, <span> with tailwind spacing or color text classes directly).`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt
    });

    const text = response.text;
    res.json({ auditHtml: text });
  } catch (error) {
    console.error("Gemini auditor error:", error);
    res.status(500).json({ error: "Failed to audit database", details: String(error) });
  }
});

// Vite server configuration & Asset serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
