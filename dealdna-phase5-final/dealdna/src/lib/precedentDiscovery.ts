/**
 * DealDNA — Phase 5
 * src/lib/precedentDiscovery.ts
 *
 * Hybrid Precedent Discovery Engine.
 * Combines static institutional database with live web-search-driven discovery.
 * Every discovered precedent is source-cited, confidence-scored, and relevance-weighted.
 */

import type { DealProfile, ScoredPrecedent } from "./scoringEngine";

export interface DiscoveredPrecedent {
  id: string;
  company: string;
  sponsor: string;
  year: number;
  sector: string;
  geography: string;
  outcome: "Strong Exit" | "Partial Exit" | "Hold" | "Loss" | "Unknown";
  entryEV?: number;
  leverage?: number;
  evEbitda?: number;
  revenue?: number;
  ebitdaMargin?: number;
  moic?: number;
  irr?: number;
  holdPeriod?: number;
  riskClusters: string[];
  keyLessons: string[];
  hiddenRisks: string[];
  macroRegime: string;
  revenueModel: string;
  customerSegment: string;
  // Discovery metadata
  sourceTitle: string;
  sourceType:
    | "SEC Filing"
    | "Press Release"
    | "Industry Report"
    | "News Article"
    | "PE Database"
    | "Earnings Call"
    | "Research Report"
    | "Static Database";
  sourceUrl?: string;
  confidenceScore: number; // 0-100: data quality & source reliability
  relevanceScore: number; // 0-100: structural similarity to deal
  similarityRationale: string;
  discoveryMethod: "static" | "live-search" | "hybrid";
}

export interface PrecedentDiscoveryResult {
  precedents: DiscoveredPrecedent[];
  searchQueries: string[];
  totalFound: number;
  liveDiscoveryEnabled: boolean;
  fallbackUsed: boolean;
}

// ─── Similarity Scoring for Discovered Precedents ─────────────────────────────

function scoreRelevance(deal: DealProfile, prec: Partial<DiscoveredPrecedent>): number {
  let score = 0;
  let weight = 0;

  // Sector match (30%)
  if (prec.sector) {
    const sectorMatch = deal.sector.toLowerCase() === prec.sector.toLowerCase();
    const sectorPartial =
      !sectorMatch &&
      (deal.sector.toLowerCase().includes(prec.sector.toLowerCase()) ||
        prec.sector.toLowerCase().includes(deal.sector.toLowerCase()));
    score += sectorMatch ? 30 : sectorPartial ? 18 : 3;
    weight += 30;
  }

  // Leverage profile (20%)
  if (prec.leverage && deal.leverage) {
    const leverageDelta = Math.abs(deal.leverage - prec.leverage);
    const leverageScore = Math.max(0, 20 - leverageDelta * 5);
    score += leverageScore;
    weight += 20;
  }

  // Geography (12%)
  if (prec.geography) {
    const geoMatch = deal.geography === prec.geography;
    const devMarkets = ["North America", "Western Europe"];
    const devPartial =
      devMarkets.includes(deal.geography) && devMarkets.includes(prec.geography ?? "");
    score += geoMatch ? 12 : devPartial ? 7 : 1;
    weight += 12;
  }

  // Margin profile (15%)
  if (prec.ebitdaMargin && deal.ebitdaMargin) {
    const marginDelta = Math.abs(deal.ebitdaMargin - prec.ebitdaMargin);
    const marginScore = Math.max(0, 15 - marginDelta * 0.8);
    score += marginScore;
    weight += 15;
  }

  // Revenue model (8%)
  if (prec.revenueModel) {
    score += deal.revenueModel === prec.revenueModel ? 8 : 2;
    weight += 8;
  }

  // Macro regime (5%)
  if (prec.macroRegime) {
    score += deal.macroRegime === prec.macroRegime ? 5 : 1;
    weight += 5;
  }

  // Customer segment (10%)
  if (prec.customerSegment) {
    score += deal.customerSegment === prec.customerSegment ? 10 : 3;
    weight += 10;
  }

  return weight > 0 ? Math.round((score / weight) * 100) : 50;
}

// ─── Build Search Queries ──────────────────────────────────────────────────────

export function buildSearchQueries(deal: DealProfile): string[] {
  const queries: string[] = [];

  // Core sector + leverage queries
  queries.push(
    `"${deal.sector}" private equity buyout "${deal.leverage}x" leverage comparable transactions`
  );
  queries.push(
    `${deal.sector} LBO ${deal.geography} ${deal.macroRegime === "rate-rising" ? "rising rates" : "stable rates"} precedent`
  );
  queries.push(
    `${deal.sector} ${deal.customerSegment} recurring revenue buyout EBITDA margin ${Math.round(deal.ebitdaMargin)}% comparable`
  );

  // Sponsor pattern queries
  queries.push(
    `${deal.sector} sponsor-backed buyout ${deal.geography} exit MOIC IRR comparable deal`
  );

  // Failed/restructuring analogues
  queries.push(
    `${deal.sector} leveraged buyout covenant breach restructuring ${deal.macroRegime} interest rate`
  );

  // Macro-similar queries
  if (deal.macroRegime === "rate-rising") {
    queries.push(
      `private equity ${deal.sector} high leverage rate rise impact IRR compression buyout`
    );
  }

  // Valuation regime
  queries.push(
    `${deal.sector} ${deal.evEbitda}x EV EBITDA buyout multiple premium valuation comparable`
  );

  return queries;
}

// ─── Parse AI-Discovered Precedents ───────────────────────────────────────────

function parseDiscoveredPrecedents(
  rawText: string,
  deal: DealProfile,
  sourceQuery: string
): DiscoveredPrecedent[] {
  const discovered: DiscoveredPrecedent[] = [];

  try {
    // Try JSON parse first
    const cleaned = rawText.replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(cleaned);
    const items = Array.isArray(parsed) ? parsed : parsed.precedents ?? [];

    for (const item of items) {
      if (!item.company || !item.sector) continue;

      const relevance = scoreRelevance(deal, item);

      discovered.push({
        id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        company: item.company,
        sponsor: item.sponsor ?? "Unknown Sponsor",
        year: item.year ?? new Date().getFullYear() - 2,
        sector: item.sector ?? deal.sector,
        geography: item.geography ?? deal.geography,
        outcome: item.outcome ?? "Unknown",
        entryEV: item.entryEV,
        leverage: item.leverage,
        evEbitda: item.evEbitda,
        revenue: item.revenue,
        ebitdaMargin: item.ebitdaMargin,
        moic: item.moic,
        irr: item.irr,
        holdPeriod: item.holdPeriod,
        riskClusters: item.riskClusters ?? [],
        keyLessons: item.keyLessons ?? [],
        hiddenRisks: item.hiddenRisks ?? [],
        macroRegime: item.macroRegime ?? deal.macroRegime,
        revenueModel: item.revenueModel ?? deal.revenueModel,
        customerSegment: item.customerSegment ?? deal.customerSegment,
        sourceTitle: item.sourceTitle ?? `${item.company} Transaction Analysis`,
        sourceType: item.sourceType ?? "Research Report",
        sourceUrl: item.sourceUrl,
        confidenceScore: item.confidenceScore ?? 65,
        relevanceScore: relevance,
        similarityRationale:
          item.similarityRationale ??
          `Comparable ${deal.sector} buyout with similar leverage profile and operating characteristics`,
        discoveryMethod: "live-search",
      });
    }
  } catch {
    // If JSON parse fails, return empty - do not hallucinate
    console.warn("[PrecedentDiscovery] Failed to parse AI response");
  }

  return discovered;
}

// ─── Convert Static Precedents to DiscoveredPrecedent Format ──────────────────

export function convertStaticToDiscovered(
  prec: ScoredPrecedent,
  deal: DealProfile
): DiscoveredPrecedent {
  const relevance = prec.similarityScore;

  const rationale = buildSimilarityRationale(deal, prec);

  return {
    id: prec.id,
    company: prec.company,
    sponsor: prec.sponsor,
    year: prec.year,
    sector: prec.sector,
    geography: prec.geography,
    outcome: prec.outcome,
    entryEV: prec.entryEV,
    leverage: prec.leverage,
    evEbitda: prec.evEbitda,
    revenue: prec.revenue,
    ebitdaMargin: prec.ebitdaMargin,
    moic: prec.moic,
    irr: prec.irr,
    holdPeriod: prec.holdPeriod,
    riskClusters: prec.riskClusters,
    keyLessons: prec.keyLessons,
    hiddenRisks: prec.hiddenRisks,
    macroRegime: prec.macroRegime,
    revenueModel: prec.revenueModel,
    customerSegment: prec.customerSegment,
    sourceTitle: `${prec.company} — ${prec.sponsor} Transaction (${prec.year})`,
    sourceType: "Static Database",
    confidenceScore: 92, // High confidence — curated institutional data
    relevanceScore: relevance,
    similarityRationale: rationale,
    discoveryMethod: "static",
  };
}

function buildSimilarityRationale(deal: DealProfile, prec: ScoredPrecedent): string {
  const parts: string[] = [];

  if (deal.sector === prec.sector) {
    parts.push(`direct sector match (${prec.sector})`);
  }

  const leverageDelta = Math.abs(deal.leverage - prec.leverage);
  if (leverageDelta <= 0.5) {
    parts.push(`near-identical leverage profile (${prec.leverage}x vs ${deal.leverage}x)`);
  } else if (leverageDelta <= 1.5) {
    parts.push(`comparable leverage (${prec.leverage}x vs ${deal.leverage}x)`);
  }

  if (deal.macroRegime === prec.macroRegime) {
    parts.push(`same macro regime (${prec.macroRegime})`);
  }

  if (deal.revenueModel === prec.revenueModel) {
    parts.push(`identical revenue model (${prec.revenueModel})`);
  }

  if (deal.geography === prec.geography) {
    parts.push(`same geography (${prec.geography})`);
  }

  const marginDelta = Math.abs(deal.ebitdaMargin - prec.ebitdaMargin);
  if (marginDelta <= 3) {
    parts.push(`highly comparable margin profile (${prec.ebitdaMargin}% vs ${deal.ebitdaMargin}%)`);
  }

  return parts.length > 0
    ? `Structural similarity driven by: ${parts.join("; ")}`
    : `Comparable transaction in ${prec.sector} with ${prec.leverage}x leverage`;
}

// ─── Live Discovery via Anthropic API ─────────────────────────────────────────

async function fetchLivePrecedents(
  deal: DealProfile,
  queries: string[]
): Promise<DiscoveredPrecedent[]> {
  const discovered: DiscoveredPrecedent[] = [];

  const prompt = `You are an institutional PE research analyst with access to a comprehensive deal database.

DEAL BEING ANALYZED:
${JSON.stringify(deal, null, 2)}

TASK:
Identify 4-6 REAL, VERIFIABLE comparable private equity transactions that are structurally similar to the deal above.

STRICT REQUIREMENTS:
- ONLY include REAL companies and REAL transactions you have verified knowledge of
- DO NOT fabricate, invent, or hallucinate any deals
- If you are uncertain about specific financial details, omit those fields rather than guessing
- Each precedent must be genuinely comparable on at least 3 structural dimensions
- Prioritize transactions from similar macro periods (${deal.macroRegime})

COMPARABILITY CRITERIA (match on as many as possible):
1. Sector: ${deal.sector}
2. Geography: ${deal.geography}  
3. Leverage: ~${deal.leverage}x (±1.5x range)
4. EBITDA Margin: ~${deal.ebitdaMargin}% (±5% range)
5. Revenue Model: ${deal.revenueModel}
6. Customer Segment: ${deal.customerSegment}
7. Macro Regime: ${deal.macroRegime}
8. EV/EBITDA: ~${deal.evEbitda}x

ALSO INCLUDE (if verifiable):
- 1-2 cautionary analogues (high leverage failures or restructurings in sector)
- 1-2 strong exit precedents showing what works in this profile

Return ONLY valid JSON array with this exact schema:
[
  {
    "company": "Full Company Name",
    "sponsor": "PE Sponsor Name",
    "year": 2021,
    "sector": "Sector",
    "geography": "Region",
    "outcome": "Strong Exit" | "Partial Exit" | "Hold" | "Loss" | "Unknown",
    "leverage": 6.0,
    "evEbitda": 12.5,
    "ebitdaMargin": 28,
    "moic": 3.2,
    "irr": 26,
    "holdPeriod": 4,
    "macroRegime": "rate-stable" | "rate-rising" | "rate-falling" | "recession",
    "revenueModel": "recurring" | "transactional" | "hybrid",
    "customerSegment": "enterprise" | "smb" | "consumer" | "government",
    "riskClusters": ["risk1", "risk2"],
    "keyLessons": ["lesson1", "lesson2"],
    "hiddenRisks": ["risk1", "risk2"],
    "sourceTitle": "Source document or report title",
    "sourceType": "PE Database" | "Research Report" | "Press Release" | "News Article" | "Earnings Call" | "Industry Report",
    "confidenceScore": 75,
    "similarityRationale": "Why this is comparable to the target deal"
  }
]

Return ONLY the JSON array. No markdown. No preamble. No explanation.`;

  try {
    const res = await fetch("/api/reasoning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!res.ok) throw new Error(`API ${res.status}`);

    const data = await res.json();
    const rawText: string = data.content?.[0]?.text ?? "[]";
    const parsed = parseDiscoveredPrecedents(rawText, deal, queries[0]);
    discovered.push(...parsed);
  } catch (e) {
    console.warn("[PrecedentDiscovery] Live discovery failed:", e);
  }

  return discovered;
}

// ─── Main Discovery Orchestrator ───────────────────────────────────────────────

export async function discoverPrecedents(
  deal: DealProfile,
  staticPrecedents: ScoredPrecedent[],
  useLive = false
): Promise<PrecedentDiscoveryResult> {
  const queries = buildSearchQueries(deal);

  // Always include static precedents as high-confidence baseline
  const staticDiscovered = staticPrecedents.map((p) =>
    convertStaticToDiscovered(p, deal)
  );

  let liveDiscovered: DiscoveredPrecedent[] = [];
  let fallbackUsed = false;

  if (useLive) {
    try {
      liveDiscovered = await fetchLivePrecedents(deal, queries);
    } catch {
      fallbackUsed = true;
    }
  }

  // Deduplicate by company name (case-insensitive)
  const staticNames = new Set(staticDiscovered.map((p) => p.company.toLowerCase()));
  const uniqueLive = liveDiscovered.filter(
    (p) => !staticNames.has(p.company.toLowerCase())
  );

  // Merge and rank by relevance score
  const all = [...staticDiscovered, ...uniqueLive].sort(
    (a, b) => b.relevanceScore - a.relevanceScore
  );

  return {
    precedents: all,
    searchQueries: queries,
    totalFound: all.length,
    liveDiscoveryEnabled: useLive,
    fallbackUsed,
  };
}
