/**
 * DealDNA — Phase 5
 * src/app/report/page.tsx
 *
 * Fully integrated intelligence report page.
 * Uses: hybrid precedent discovery + enhanced reasoning + institutional PDF export.
 * Flow: loadDeal → discoverPrecedents → generateReasoning → render → exportToPDF
 */
"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { loadDealFromStore } from "@/hooks/useDealStore";
import { getPrecedentsForScoring } from "@/lib/precedents";
import { rankPrecedents } from "@/lib/scoringEngine";
import { generateReasoning } from "@/lib/reasoningEngine";
import { discoverPrecedents, convertStaticToDiscovered } from "@/lib/precedentDiscovery";
import { IntelligenceProcessor } from "@/components/IntelligenceProcessor";
import { CitationLedger } from "@/components/CitationSystem";
import { useToast } from "@/components/ToastSystem";
import type { DealProfile } from "@/lib/scoringEngine";
import type { ReasoningOutput, Citation } from "@/lib/reasoningEngine";
import type { DiscoveredPrecedent } from "@/lib/precedentDiscovery";

// ─── Demo deal fallback ───────────────────────────────────────────────────────
const DEMO_DEAL: DealProfile = {
  companyName: "Apex Industrial Holdings",
  sector: "Industrials",
  geography: "North America",
  entryEV: 850,
  leverage: 6.0,
  evEbitda: 11.2,
  revenue: 210,
  ebitdaMargin: 26,
  revenueModel: "recurring",
  customerSegment: "enterprise",
  macroRegime: "rate-stable",
  targetMoic: 3.2,
  targetIrr: 28,
  holdPeriod: 4,
  thesis: "Platform consolidation in fragmented industrials — buy-and-build to 5 bolt-ons",
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const S = {
  card: {
    background: "#0a0e17",
    border: "1px solid #1e293b",
    borderRadius: "12px",
    padding: "1.25rem",
  } as React.CSSProperties,
  label: {
    color: "#475569",
    fontSize: "0.68rem",
    letterSpacing: "0.1em",
    textTransform: "uppercase" as const,
  },
  value: {
    color: "#e2e8f0",
    fontSize: "0.88rem",
    fontWeight: 500,
  } as React.CSSProperties,
  sectionTitle: {
    color: "#94a3b8",
    fontSize: "0.7rem",
    letterSpacing: "0.12em",
    textTransform: "uppercase" as const,
    fontWeight: 500,
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    marginBottom: "1rem",
  } as React.CSSProperties,
};

function Accent() {
  return (
    <div style={{ width: "3px", height: "14px", background: "#14b8a6", borderRadius: "2px", flexShrink: 0 }} />
  );
}

function Pill({ children, color = "#14b8a6" }: { children: React.ReactNode; color?: string }) {
  return (
    <span
      style={{
        background: `${color}18`,
        border: `1px solid ${color}40`,
        borderRadius: "4px",
        color,
        fontSize: "0.68rem",
        padding: "2px 8px",
        fontWeight: 600,
      }}
    >
      {children}
    </span>
  );
}

function ScoreBar({ score, label, rationale, evidence }: { score: number; label: string; rationale: string; evidence?: string }) {
  const color = score >= 70 ? "#14b8a6" : score >= 50 ? "#f59e0b" : "#ef4444";
  return (
    <div style={{ marginBottom: "1rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.3rem" }}>
        <span style={{ color: "#94a3b8", fontSize: "0.78rem" }}>{label}</span>
        <span style={{ color, fontWeight: 600, fontSize: "0.82rem" }}>{score}</span>
      </div>
      <div style={{ background: "#1e293b", borderRadius: "4px", height: "6px", overflow: "hidden" }}>
        <div
          style={{
            height: "100%",
            background: color,
            width: `${score}%`,
            borderRadius: "4px",
            transition: "width 1s ease",
          }}
        />
      </div>
      <p style={{ color: "#475569", fontSize: "0.72rem", margin: "0.3rem 0 0", lineHeight: 1.5 }}>
        {rationale}
      </p>
      {evidence && (
        <p style={{ color: "#334155", fontSize: "0.68rem", margin: "0.2rem 0 0", lineHeight: 1.4, fontStyle: "italic" }}>
          Evidence: {evidence}
        </p>
      )}
    </div>
  );
}

function RiskBadge({ severity }: { severity: string }) {
  const map: Record<string, string> = { High: "#ef4444", Medium: "#f59e0b", Low: "#14b8a6" };
  const c = map[severity] ?? "#64748b";
  return <Pill color={c}>{severity}</Pill>;
}

function SourceBadge({ sourceType, discoveryMethod }: { sourceType: string; discoveryMethod: string }) {
  const isLive = discoveryMethod === "live-search";
  return (
    <span
      style={{
        background: isLive ? "#8b5cf620" : "#1e293b",
        border: `1px solid ${isLive ? "#8b5cf640" : "#334155"}`,
        borderRadius: "3px",
        color: isLive ? "#a78bfa" : "#475569",
        fontSize: "0.6rem",
        padding: "1px 5px",
        fontWeight: 500,
      }}
    >
      {isLive ? "● LIVE" : "◆ DB"} {sourceType}
    </span>
  );
}

// ─── PDF Export ───────────────────────────────────────────────────────────────
async function handlePDFExport(
  deal: DealProfile,
  output: ReasoningOutput,
  precedents: DiscoveredPrecedent[]
) {
  try {
    const { exportToPDF } = await import("@/lib/pdfExport");
    await exportToPDF({ deal, output, precedents, generatedAt: new Date() });
  } catch (err) {
    console.error("[DealDNA] PDF export failed:", err);
    throw err;
  }
}

// ─── Main Report Page ─────────────────────────────────────────────────────────
export default function ReportPage() {
  const router = useRouter();
  const { success, warning, info, error: toastError } = useToast();

  const [phase, setPhase] = useState<"loading" | "processing" | "ready">("loading");
  const [deal, setDeal] = useState<DealProfile>(DEMO_DEAL);
  const [discoveredPrecedents, setDiscoveredPrecedents] = useState<DiscoveredPrecedent[]>([]);
  const [output, setOutput] = useState<ReasoningOutput | null>(null);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [exportingPDF, setExportingPDF] = useState(false);

  const useLiveAI = process.env.NEXT_PUBLIC_ENABLE_LIVE_AI === "true";

  useEffect(() => {
    const stored = loadDealFromStore();
    if (stored) {
      setDeal(stored.profile);
      const age = Date.now() - stored.timestamp;
      if (age < 60_000) {
        info("Deal loaded", `Analyzing ${stored.profile.companyName}`);
      }
    } else {
      warning("Demo mode", "Using sample deal — submit from workspace for live analysis");
    }
    setPhase("processing");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runAnalysis = useCallback(
    async (dealProfile: DealProfile) => {
      try {
        // 1. Get static precedents and rank them
        const allStaticPrecs = getPrecedentsForScoring();
        const rankedStatic = rankPrecedents(dealProfile, allStaticPrecs, 5);

        // 2. Run hybrid precedent discovery (static + optional live)
        const discoveryResult = await discoverPrecedents(
          dealProfile,
          rankedStatic,
          useLiveAI
        );

        const discovered = discoveryResult.precedents;
        setDiscoveredPrecedents(discovered);

        // 3. Generate enhanced reasoning with discovered precedents
        const result = await generateReasoning(
          dealProfile,
          rankedStatic,
          useLiveAI,
          discovered
        );

        setOutput(result);
        setPhase("ready");

        const liveCount = discovered.filter(p => p.discoveryMethod === "live-search").length;
        const staticCount = discovered.filter(p => p.discoveryMethod === "static").length;
        success(
          "Report ready",
          `${staticCount} institutional + ${liveCount} discovered · ${result.confidenceLevel}% confidence`
        );
      } catch (err) {
        console.error("[Report]", err);
        warning("Analysis error", "Using simulation fallback");

        // Fallback: static only
        const allStaticPrecs = getPrecedentsForScoring();
        const rankedStatic = rankPrecedents(dealProfile, allStaticPrecs, 5);
        const staticDiscovered = rankedStatic.map(p => convertStaticToDiscovered(p, dealProfile));
        setDiscoveredPrecedents(staticDiscovered);
        const result = await generateReasoning(dealProfile, rankedStatic, false, staticDiscovered);
        setOutput(result);
        setPhase("ready");
      }
    },
    [useLiveAI, success, warning]
  );

  const onProcessingComplete = useCallback(() => {
    runAnalysis(deal);
  }, [deal, runAnalysis]);

  const onExportPDF = useCallback(async () => {
    if (!output) return;
    setExportingPDF(true);
    try {
      await handlePDFExport(deal, output, discoveredPrecedents);
      success("PDF exported", "IC memo downloaded successfully");
    } catch {
      toastError("Export failed", "Unable to generate PDF — check console");
    } finally {
      setExportingPDF(false);
    }
  }, [deal, output, discoveredPrecedents, success, toastError]);

  if (phase === "loading")
    return (
      <div style={{ minHeight: "100vh", background: "#080c12", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ color: "#14b8a6", fontSize: "0.82rem", fontFamily: "monospace" }}>Initializing...</div>
      </div>
    );

  if (phase === "processing") {
    return <IntelligenceProcessor companyName={deal.companyName || "Deal"} onComplete={onProcessingComplete} />;
  }

  if (!output) return null;

  const recColor =
    output.icRecommendation === "Proceed" ? "#14b8a6" :
    output.icRecommendation === "Conditional Proceed" ? "#f59e0b" : "#ef4444";

  const staticPrecs = discoveredPrecedents.filter(p => p.discoveryMethod === "static");
  const livePrecs = discoveredPrecedents.filter(p => p.discoveryMethod === "live-search");

  return (
    <div style={{ minHeight: "100vh", background: "#080c12", fontFamily: "'JetBrains Mono', 'Fira Code', monospace" }}>
      {/* Nav */}
      <nav
        style={{
          borderBottom: "1px solid #1e293b",
          padding: "0 2rem",
          height: "52px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          position: "sticky",
          top: 0,
          background: "#080c12",
          zIndex: 50,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <a href="/dashboard" style={{ color: "#14b8a6", fontWeight: 700, fontSize: "1rem", letterSpacing: "0.1em", textDecoration: "none" }}>
            DEAL<span style={{ color: "#f1f5f9" }}>DNA</span>
          </a>
          <span style={{ color: "#334155" }}>/</span>
          <span style={{ color: "#64748b", fontSize: "0.78rem" }}>Intelligence Report</span>
        </div>
        <div style={{ display: "flex", gap: "0.75rem" }}>
          <button
            onClick={onExportPDF}
            disabled={exportingPDF}
            style={{
              background: exportingPDF ? "#0d9488" : "#14b8a6",
              border: "none",
              borderRadius: "8px",
              padding: "0.4rem 1rem",
              color: "#fff",
              fontSize: "0.75rem",
              fontWeight: 600,
              cursor: exportingPDF ? "wait" : "pointer",
              fontFamily: "inherit",
              opacity: exportingPDF ? 0.8 : 1,
            }}
          >
            {exportingPDF ? "Generating PDF..." : "Export IC Memo PDF ↓"}
          </button>
          <button
            onClick={() => router.push("/workspace")}
            style={{
              background: "transparent",
              border: "1px solid #1e293b",
              borderRadius: "8px",
              padding: "0.4rem 0.9rem",
              color: "#64748b",
              fontSize: "0.75rem",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            New Deal
          </button>
        </div>
      </nav>

      {/* Body */}
      <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "2rem 1.5rem 4rem" }}>
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            marginBottom: "1.75rem",
            flexWrap: "wrap",
            gap: "1rem",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.4rem" }}>
              <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: recColor }} />
              <span style={{ color: recColor, fontSize: "0.7rem", letterSpacing: "0.12em", textTransform: "uppercase" }}>
                {output.icRecommendation}
              </span>
              <span style={{ color: "#334155", fontSize: "0.7rem" }}>·</span>
              <span style={{ color: "#475569", fontSize: "0.7rem" }}>{output.confidenceLevel}% confidence</span>
              <span style={{ color: "#334155", fontSize: "0.7rem" }}>·</span>
              <span style={{ color: "#475569", fontSize: "0.7rem" }}>{discoveredPrecedents.length} precedents</span>
            </div>
            <h1 style={{ color: "#f1f5f9", fontSize: "1.8rem", fontWeight: 600, letterSpacing: "-0.03em", margin: 0 }}>
              {deal.companyName}
            </h1>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem", flexWrap: "wrap" }}>
              <Pill>{deal.sector}</Pill>
              <Pill color="#64748b">{deal.geography}</Pill>
              <Pill color="#8b5cf6">{deal.macroRegime}</Pill>
              {livePrecs.length > 0 && <Pill color="#a78bfa">{livePrecs.length} Live Discovered</Pill>}
              {(deal.uploadedDocuments?.length ?? 0) > 0 && (
                <Pill color="#f59e0b">{deal.uploadedDocuments!.length} Docs Uploaded</Pill>
              )}
            </div>
          </div>

          {/* Key metrics */}
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
            {[
              { label: "Entry EV", value: `$${deal.entryEV}M` },
              { label: "Leverage", value: `${deal.leverage}x` },
              { label: "EV/EBITDA", value: `${deal.evEbitda}x` },
              { label: "EBITDA Mgn", value: `${deal.ebitdaMargin}%` },
            ].map((m) => (
              <div key={m.label} style={{ ...S.card, textAlign: "center", minWidth: "90px" }}>
                <div style={S.label}>{m.label}</div>
                <div style={{ ...S.value, fontSize: "1.1rem", marginTop: "0.25rem" }}>{m.value}</div>
              </div>
            ))}
          </div>
        </div>

        {/* 2-column layout */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: "1.25rem", alignItems: "start" }}>
          {/* Left column */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>

            {/* Executive Summary */}
            <div style={S.card}>
              <div style={S.sectionTitle}><Accent />Executive Summary</div>
              <p style={{ color: "#cbd5e1", fontSize: "0.88rem", lineHeight: 1.75, margin: 0 }}>
                {output.executiveSummary}
              </p>
              <div
                style={{
                  marginTop: "1rem",
                  padding: "0.75rem 1rem",
                  background: `${recColor}10`,
                  border: `1px solid ${recColor}30`,
                  borderRadius: "8px",
                }}
              >
                <div style={{ color: recColor, fontSize: "0.7rem", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "0.3rem" }}>
                  IC Recommendation
                </div>
                <p style={{ color: "#e2e8f0", fontSize: "0.82rem", margin: 0, lineHeight: 1.6 }}>
                  {output.recommendationRationale}
                </p>
              </div>
            </div>

            {/* Macro Analysis */}
            {output.macroAnalysis && (
              <div style={S.card}>
                <div style={S.sectionTitle}><Accent />Macro Regime Analysis</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  {[
                    { label: "Regime", value: output.macroAnalysis.regime ?? deal.macroRegime },
                    { label: "Exit Timing Risk", value: output.macroAnalysis.exitTimingRisk ?? "—" },
                  ].map(f => (
                    <div key={f.label}>
                      <div style={{ color: "#475569", fontSize: "0.65rem", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "0.3rem" }}>{f.label}</div>
                      <p style={{ color: "#94a3b8", fontSize: "0.75rem", margin: 0, lineHeight: 1.5 }}>{f.value}</p>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: "0.75rem" }}>
                  <div style={{ color: "#475569", fontSize: "0.65rem", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "0.3rem" }}>Historical IRR Impact</div>
                  <p style={{ color: "#94a3b8", fontSize: "0.75rem", margin: 0, lineHeight: 1.6 }}>
                    {output.macroAnalysis.historicalIrrImpact ?? "—"}
                  </p>
                </div>
                <div style={{ marginTop: "0.75rem" }}>
                  <div style={{ color: "#475569", fontSize: "0.65rem", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "0.3rem" }}>Leverage Sensitivity</div>
                  <p style={{ color: "#94a3b8", fontSize: "0.75rem", margin: 0, lineHeight: 1.6 }}>
                    {output.macroAnalysis.leverageSensitivity ?? "—"}
                  </p>
                </div>
              </div>
            )}

            {/* Thesis Scores */}
            <div style={S.card}>
              <div style={S.sectionTitle}><Accent />Thesis Scorecard</div>
              {output.thesisScores.map((s) => (
                <ScoreBar
                  key={s.dimension}
                  score={s.score}
                  label={s.dimension}
                  rationale={s.rationale}
                  evidence={s.precedentEvidence}
                />
              ))}
            </div>

            {/* Leverage Commentary */}
            {output.leverageCommentary && (
              <div style={S.card}>
                <div style={S.sectionTitle}><Accent />Leverage & Capital Structure</div>
                <p style={{ color: "#cbd5e1", fontSize: "0.82rem", lineHeight: 1.75, margin: 0 }}>
                  {output.leverageCommentary}
                </p>
              </div>
            )}

            {/* Risk Intelligence */}
            <div style={S.card}>
              <div style={S.sectionTitle}><Accent />Risk Intelligence</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {output.riskFlags.map((r, i) => (
                  <div
                    key={i}
                    style={{
                      background: "#0f1623",
                      border: "1px solid #1e293b",
                      borderRadius: "8px",
                      padding: "0.85rem",
                      borderLeft: `3px solid ${r.severity === "High" ? "#ef4444" : r.severity === "Medium" ? "#f59e0b" : "#14b8a6"}`,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.4rem", flexWrap: "wrap" }}>
                      <RiskBadge severity={r.severity} />
                      <span style={{ color: "#94a3b8", fontSize: "0.78rem", fontWeight: 500 }}>{r.cluster}</span>
                      {r.precedentRef && (
                        <span style={{ marginLeft: "auto", color: "#475569", fontSize: "0.68rem" }}>
                          ref: {r.precedentRef}
                        </span>
                      )}
                    </div>
                    <p style={{ color: "#64748b", fontSize: "0.78rem", margin: 0, lineHeight: 1.6 }}>
                      {r.description}
                    </p>
                    {r.causalMechanism && (
                      <div style={{ marginTop: "0.4rem", display: "flex", alignItems: "flex-start", gap: "0.4rem" }}>
                        <span style={{ color: "#334155", fontSize: "0.65rem", flexShrink: 0, marginTop: "2px" }}>MECHANISM:</span>
                        <p style={{ color: "#475569", fontSize: "0.68rem", margin: 0, lineHeight: 1.5 }}>{r.causalMechanism}</p>
                      </div>
                    )}
                    {r.mitigant && (
                      <div style={{ marginTop: "0.4rem", display: "flex", alignItems: "flex-start", gap: "0.4rem" }}>
                        <span style={{ color: "#0d9488", fontSize: "0.65rem", flexShrink: 0, marginTop: "2px" }}>MITIGANT:</span>
                        <p style={{ color: "#475569", fontSize: "0.68rem", margin: 0, lineHeight: 1.5 }}>{r.mitigant}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Downside Analysis */}
            {output.downsideAnalysis && (
              <div style={S.card}>
                <div style={S.sectionTitle}><Accent />Downside Analysis</div>
                <p style={{ color: "#cbd5e1", fontSize: "0.82rem", lineHeight: 1.75, margin: 0 }}>
                  {output.downsideAnalysis}
                </p>
              </div>
            )}

            {/* Counterfactual Insights */}
            {output.counterfactualInsights && output.counterfactualInsights.length > 0 && (
              <div style={S.card}>
                <div style={S.sectionTitle}><Accent />Counterfactual Analysis</div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {output.counterfactualInsights.map((cf, i) => {
                    const probColor = cf.probability === "High" ? "#ef4444" : cf.probability === "Medium" ? "#f59e0b" : "#14b8a6";
                    const impColor = cf.impact === "Severe" ? "#ef4444" : cf.impact === "Material" ? "#f59e0b" : "#14b8a6";
                    return (
                      <div
                        key={i}
                        style={{
                          background: "#0f1623",
                          border: "1px solid #1e293b",
                          borderRadius: "8px",
                          padding: "0.85rem",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.4rem", flexWrap: "wrap" }}>
                          <span style={{ color: "#e2e8f0", fontSize: "0.78rem", fontWeight: 500 }}>{cf.scenario}</span>
                          <Pill color={probColor}>P: {cf.probability}</Pill>
                          <Pill color={impColor}>Impact: {cf.impact}</Pill>
                        </div>
                        <p style={{ color: "#64748b", fontSize: "0.75rem", margin: 0, lineHeight: 1.6 }}>
                          {cf.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sponsor Patterns */}
            {output.sponsorPatterns && output.sponsorPatterns.length > 0 && (
              <div style={S.card}>
                <div style={S.sectionTitle}><Accent />Sponsor Pattern Analysis</div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {output.sponsorPatterns.map((sp, i) => (
                    <div key={i} style={{ background: "#0f1623", border: "1px solid #1e293b", borderLeft: "3px solid #0d9488", borderRadius: "8px", padding: "0.85rem" }}>
                      <div style={{ color: "#e2e8f0", fontSize: "0.78rem", fontWeight: 500, marginBottom: "0.3rem" }}>{sp.pattern}</div>
                      <p style={{ color: "#64748b", fontSize: "0.75rem", margin: "0 0 0.3rem", lineHeight: 1.5 }}>{sp.evidence}</p>
                      <p style={{ color: "#14b8a6", fontSize: "0.72rem", margin: 0, lineHeight: 1.4 }}>→ {sp.implication}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Precedent Cohort */}
            <div style={S.card}>
              <div style={S.sectionTitle}>
                <Accent />
                Precedent Cohort ({discoveredPrecedents.length} matches — {staticPrecs.length} institutional · {livePrecs.length} discovered)
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {discoveredPrecedents.slice(0, 10).map((p, i) => (
                  <div
                    key={p.id}
                    style={{
                      background: "#0f1623",
                      border: "1px solid #1e293b",
                      borderRadius: "8px",
                      padding: "0.85rem",
                      display: "grid",
                      gridTemplateColumns: "1fr auto",
                      gap: "0.5rem",
                      alignItems: "start",
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.3rem", flexWrap: "wrap" }}>
                        <span style={{ color: "#14b8a6", fontSize: "0.68rem", fontFamily: "monospace" }}>#{i + 1}</span>
                        <span style={{ color: "#e2e8f0", fontSize: "0.82rem", fontWeight: 500 }}>{p.company}</span>
                        <SourceBadge sourceType={p.sourceType} discoveryMethod={p.discoveryMethod} />
                      </div>
                      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.4rem" }}>
                        <span style={S.label}>{p.sponsor} · {p.year}</span>
                        <span style={S.label}>·</span>
                        <span style={S.label}>{p.sector}</span>
                        <span style={S.label}>·</span>
                        <span style={S.label}>{p.geography}</span>
                      </div>
                      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.35rem" }}>
                        <Pill color={p.outcome === "Strong Exit" ? "#14b8a6" : p.outcome === "Hold" ? "#64748b" : "#f59e0b"}>
                          {p.outcome}
                        </Pill>
                        {p.leverage && <span style={{ color: "#475569", fontSize: "0.72rem" }}>{p.leverage}x lev</span>}
                        {p.evEbitda && <span style={{ color: "#475569", fontSize: "0.72rem" }}>{p.evEbitda}x entry</span>}
                        {p.moic && <span style={{ color: "#94a3b8", fontSize: "0.72rem" }}>{p.moic}x MOIC</span>}
                        {p.irr && <span style={{ color: "#94a3b8", fontSize: "0.72rem" }}>{p.irr}% IRR</span>}
                      </div>
                      {p.similarityRationale && (
                        <p style={{ color: "#334155", fontSize: "0.68rem", margin: "0.2rem 0 0", lineHeight: 1.4 }}>
                          {p.similarityRationale}
                        </p>
                      )}
                      <div style={{ marginTop: "0.3rem" }}>
                        <span style={{ color: "#334155", fontSize: "0.62rem" }}>Source: {p.sourceTitle}</span>
                      </div>
                    </div>
                    <div style={{ textAlign: "right", minWidth: "60px" }}>
                      <div style={{ color: "#14b8a6", fontSize: "1rem", fontWeight: 700 }}>{p.relevanceScore}%</div>
                      <div style={{ color: "#475569", fontSize: "0.65rem" }}>relevance</div>
                      <div style={{ color: "#334155", fontSize: "0.6rem", marginTop: "0.2rem" }}>{p.confidenceScore}% conf</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Key Lessons */}
            <div style={S.card}>
              <div style={S.sectionTitle}><Accent />Key Lessons from Precedent Cohort</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                {output.keyLessons.map((lesson, i) => (
                  <div key={i} style={{ display: "flex", gap: "0.75rem", padding: "0.5rem 0", borderBottom: "1px solid #0f1623" }}>
                    <span style={{ color: "#14b8a6", fontSize: "0.7rem", flexShrink: 0, marginTop: "2px" }}>→</span>
                    <p style={{ color: "#94a3b8", fontSize: "0.8rem", margin: 0, lineHeight: 1.6 }}>{lesson}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Hidden Risks */}
            <div style={S.card}>
              <div style={S.sectionTitle}><Accent />Hidden Risks Identified</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                {output.hiddenRisks.map((risk, i) => (
                  <div key={i} style={{ display: "flex", gap: "0.75rem", padding: "0.5rem 0", borderBottom: "1px solid #0f1623" }}>
                    <span style={{ color: "#ef4444", fontSize: "0.7rem", flexShrink: 0, marginTop: "2px" }}>!</span>
                    <p style={{ color: "#94a3b8", fontSize: "0.8rem", margin: 0, lineHeight: 1.6 }}>{risk}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Operational Risk */}
            {output.operationalRiskCommentary && (
              <div style={S.card}>
                <div style={S.sectionTitle}><Accent />Operational Risk Commentary</div>
                <p style={{ color: "#cbd5e1", fontSize: "0.82rem", lineHeight: 1.75, margin: 0 }}>
                  {output.operationalRiskCommentary}
                </p>
              </div>
            )}

            {/* Uploaded Documents */}
            {(deal.uploadedDocuments?.length ?? 0) > 0 && (
              <div style={S.card}>
                <div style={S.sectionTitle}><Accent />Supporting Documents</div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                  {deal.uploadedDocuments!.map((doc, i) => (
                    <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "0.4rem 0", borderBottom: "1px solid #0f1623" }}>
                      <span style={{ color: "#64748b", fontSize: "0.75rem" }}>{doc.category.replace(/_/g, " ").toUpperCase()}</span>
                      <span style={{ color: "#475569", fontSize: "0.72rem" }}>{doc.fileName} ({(doc.fileSize / 1024).toFixed(0)}KB)</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right sidebar */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem", position: "sticky", top: "68px" }}>
            <CitationLedger
              citations={output.citations}
              precedents={discoveredPrecedents}
              activeCitation={activeCitation}
              onSelect={setActiveCitation}
            />

            {/* Deal summary */}
            <div style={S.card}>
              <div style={S.sectionTitle}><Accent />Deal Parameters</div>
              {(
                [
                  ["Revenue Model", deal.revenueModel],
                  ["Customer", deal.customerSegment],
                  ["Hold Period", `${deal.holdPeriod ?? "—"}yr`],
                  ["Target MOIC", deal.targetMoic ? `${deal.targetMoic}x` : "—"],
                  ["Target IRR", deal.targetIrr ? `${deal.targetIrr}%` : "—"],
                  ["Revenue", `$${deal.revenue}M`],
                ] as [string, string][]
              ).map(([k, v]) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "0.4rem 0", borderBottom: "1px solid #0f1623" }}>
                  <span style={S.label}>{k}</span>
                  <span style={{ ...S.value, fontSize: "0.8rem" }}>{v}</span>
                </div>
              ))}
            </div>

            {/* Discovery stats */}
            <div style={S.card}>
              <div style={S.sectionTitle}><Accent />Discovery Stats</div>
              {[
                ["Institutional DB", `${staticPrecs.length} precedents`],
                ["Live Discovered", `${livePrecs.length} precedents`],
                ["Confidence", `${output.confidenceLevel}%`],
                ["Total Analyzed", `${discoveredPrecedents.length}`],
              ].map(([k, v]) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "0.4rem 0", borderBottom: "1px solid #0f1623" }}>
                  <span style={S.label}>{k}</span>
                  <span style={{ ...S.value, fontSize: "0.8rem" }}>{v}</span>
                </div>
              ))}
            </div>

            {/* Actions */}
            <div style={S.card}>
              <div style={S.sectionTitle}><Accent />Actions</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                <button
                  onClick={onExportPDF}
                  disabled={exportingPDF}
                  style={{
                    background: "#14b8a6",
                    border: "none",
                    borderRadius: "8px",
                    padding: "0.65rem 1rem",
                    color: "#fff",
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    cursor: exportingPDF ? "wait" : "pointer",
                    fontFamily: "inherit",
                    textAlign: "left",
                    opacity: exportingPDF ? 0.7 : 1,
                  }}
                >
                  {exportingPDF ? "⏳ Generating..." : "↓ Download IC Memo PDF"}
                </button>
                <button
                  onClick={() => router.push("/workspace")}
                  style={{
                    background: "transparent",
                    border: "1px solid #1e293b",
                    borderRadius: "8px",
                    padding: "0.6rem 1rem",
                    color: "#64748b",
                    fontSize: "0.78rem",
                    cursor: "pointer",
                    fontFamily: "inherit",
                    textAlign: "left",
                  }}
                >
                  + New Deal Analysis
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
