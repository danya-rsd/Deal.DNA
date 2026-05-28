/**
 * DealDNA — Phase 5
 * src/lib/pdfExport.ts
 *
 * Institutional PDF Export Engine
 * Generates professional IC memo PDFs using jsPDF + autotable
 * Supports: multi-page, charts, citations, institutional formatting
 */

import type { DealProfile } from "./scoringEngine";
import type { ReasoningOutput } from "./reasoningEngine";
import type { DiscoveredPrecedent } from "./precedentDiscovery";

interface ExportOptions {
  deal: DealProfile;
  output: ReasoningOutput;
  precedents: DiscoveredPrecedent[];
  generatedAt?: Date;
}

// Color palette (matches DealDNA institutional dark theme — converted to PDF RGB)
const COLORS = {
  black: [8, 12, 18] as [number, number, number],
  darkBg: [10, 14, 23] as [number, number, number],
  teal: [20, 184, 166] as [number, number, number],
  tealDark: [13, 148, 136] as [number, number, number],
  slate100: [241, 245, 249] as [number, number, number],
  slate200: [226, 232, 240] as [number, number, number],
  slate300: [203, 213, 225] as [number, number, number],
  slate400: [148, 163, 184] as [number, number, number],
  slate500: [100, 116, 139] as [number, number, number],
  slate600: [71, 85, 105] as [number, number, number],
  slate700: [51, 65, 85] as [number, number, number],
  slate800: [30, 41, 59] as [number, number, number],
  slate900: [15, 22, 35] as [number, number, number],
  red: [239, 68, 68] as [number, number, number],
  amber: [245, 158, 11] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

function getRiskColor(severity: string): [number, number, number] {
  if (severity === "High") return COLORS.red;
  if (severity === "Medium") return COLORS.amber;
  return COLORS.teal;
}

function getRecColor(rec: string): [number, number, number] {
  if (rec === "Proceed") return COLORS.teal;
  if (rec === "Conditional Proceed") return COLORS.amber;
  return COLORS.red;
}

function getScoreColor(score: number): [number, number, number] {
  if (score >= 70) return COLORS.teal;
  if (score >= 50) return COLORS.amber;
  return COLORS.red;
}

export async function exportToPDF(options: ExportOptions): Promise<void> {
  const { deal, output, precedents, generatedAt = new Date() } = options;

  // Dynamic import to avoid SSR issues
  const { default: jsPDF } = await import("jspdf");
  await import("jspdf-autotable");

  const doc = new (jsPDF as any)({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentW = pageW - margin * 2;
  let y = 0;

  // ─── Helper Functions ──────────────────────────────────────────────────────

  const setFont = (size: number, style: "normal" | "bold" = "normal", color = COLORS.slate100) => {
    doc.setFontSize(size);
    doc.setFont("helvetica", style);
    doc.setTextColor(...color);
  };

  const fillRect = (x: number, ry: number, w: number, h: number, color: [number, number, number]) => {
    doc.setFillColor(...color);
    doc.rect(x, ry, w, h, "F");
  };

  const drawLine = (x1: number, ry1: number, x2: number, ry2: number, color = COLORS.slate800, lineWidth = 0.3) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(lineWidth);
    doc.line(x1, ry1, x2, ry2);
  };

  const checkPageBreak = (needed: number) => {
    if (y + needed > pageH - 20) {
      doc.addPage();
      drawPageBackground();
      addPageHeader();
      y = 30;
    }
  };

  const drawPageBackground = () => {
    fillRect(0, 0, pageW, pageH, COLORS.black);
    fillRect(0, 0, pageW, 2, COLORS.tealDark);
  };

  const addPageHeader = () => {
    // Mini header for continuation pages
    setFont(7, "bold", COLORS.teal);
    doc.text("DEALDNA", margin, 12);
    setFont(7, "normal", COLORS.slate600);
    doc.text(`${deal.companyName} — IC Intelligence Report`, margin + 22, 12);
    setFont(7, "normal", COLORS.slate700);
    doc.text(`Page ${doc.internal.getNumberOfPages()}`, pageW - margin, 12, { align: "right" });
    drawLine(margin, 15, pageW - margin, 15, COLORS.slate800);
  };

  const sectionTitle = (title: string, accent = true) => {
    checkPageBreak(12);
    if (accent) {
      fillRect(margin, y, 3, 9, COLORS.teal);
    }
    setFont(9, "bold", COLORS.teal);
    doc.text(title.toUpperCase(), margin + (accent ? 6 : 0), y + 6);
    y += 12;
    drawLine(margin, y - 2, pageW - margin, y - 2, COLORS.slate800, 0.2);
    y += 3;
  };

  const bodyText = (text: string, indent = 0, color = COLORS.slate400) => {
    const maxW = contentW - indent;
    const lines = doc.splitTextToSize(text, maxW);
    checkPageBreak(lines.length * 5 + 2);
    setFont(8, "normal", color);
    doc.text(lines, margin + indent, y);
    y += lines.length * 5 + 2;
  };

  const pill = (text: string, rx: number, ry: number, color: [number, number, number]) => {
    const w = Math.min(doc.getTextWidth(text) + 6, 50);
    fillRect(rx, ry - 4, w, 6, [color[0], color[1], color[2]]);
    doc.setFillColor(color[0], color[1], color[2], 0.15);
    setFont(6, "bold", COLORS.white);
    doc.text(text, rx + 3, ry);
    return w + 3;
  };

  // ─── PAGE 1: COVER ─────────────────────────────────────────────────────────

  drawPageBackground();

  // Top accent bar
  fillRect(0, 0, pageW, 3, COLORS.tealDark);

  // DealDNA wordmark
  y = 22;
  setFont(11, "bold", COLORS.teal);
  doc.text("DEAL", margin, y);
  const dnaX = margin + doc.getTextWidth("DEAL");
  setFont(11, "bold", COLORS.slate100);
  doc.text("DNA", dnaX, y);

  setFont(7, "normal", COLORS.slate600);
  doc.text("INSTITUTIONAL INTELLIGENCE ENGINE", margin, y + 6);

  // Divider
  drawLine(margin, y + 10, pageW - margin, y + 10, COLORS.slate800, 0.5);

  // Main title
  y = 52;
  setFont(7, "normal", COLORS.slate600);
  doc.text("IC INTELLIGENCE REPORT", margin, y);

  y += 10;
  setFont(22, "bold", COLORS.slate100);
  const titleLines = doc.splitTextToSize(deal.companyName, contentW);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 10 + 6;

  // Recommendation badge
  const recColor = getRecColor(output.icRecommendation);
  fillRect(margin, y, contentW, 14, [recColor[0], recColor[1], recColor[2]]);
  doc.setFillColor(recColor[0], recColor[1], recColor[2], 0.12);
  setFont(8, "bold", COLORS.white);
  doc.text(`IC RECOMMENDATION: ${output.icRecommendation.toUpperCase()}`, margin + 5, y + 9);
  setFont(7, "normal", COLORS.white);
  doc.text(`Confidence: ${output.confidenceLevel}%`, pageW - margin - 30, y + 9);
  y += 18;

  // Key metrics grid
  const metrics = [
    { label: "Entry EV", value: `$${deal.entryEV}M` },
    { label: "Leverage", value: `${deal.leverage}x` },
    { label: "EV/EBITDA", value: `${deal.evEbitda}x` },
    { label: "EBITDA Margin", value: `${deal.ebitdaMargin}%` },
    { label: "Revenue", value: `$${deal.revenue}M` },
    { label: "Hold Period", value: `${deal.holdPeriod ?? "—"}yr` },
  ];

  const metricW = (contentW - 5) / 3;
  metrics.forEach((m, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const mx = margin + col * (metricW + 2.5);
    const my = y + row * 16;

    fillRect(mx, my, metricW, 14, COLORS.slate900);
    doc.setDrawColor(...COLORS.slate800);
    doc.setLineWidth(0.2);
    doc.rect(mx, my, metricW, 14);

    setFont(6, "normal", COLORS.slate600);
    doc.text(m.label, mx + 3, my + 5);
    setFont(10, "bold", COLORS.slate100);
    doc.text(m.value, mx + 3, my + 11);
  });
  y += 36;

  // Tags row
  y += 4;
  const tags = [deal.sector, deal.geography, deal.macroRegime, deal.revenueModel];
  let tagX = margin;
  tags.forEach((tag) => {
    fillRect(tagX, y - 3, doc.getTextWidth(tag) + 8, 7, COLORS.slate800);
    setFont(6.5, "normal", COLORS.slate400);
    doc.text(tag, tagX + 4, y + 1.5);
    tagX += doc.getTextWidth(tag) + 12;
  });
  y += 12;

  // Bottom meta
  fillRect(margin, pageH - 22, contentW, 12, COLORS.slate900);
  setFont(6.5, "normal", COLORS.slate600);
  doc.text(`Generated: ${generatedAt.toISOString().split("T")[0]}`, margin + 4, pageH - 13);
  doc.text(`Precedents Analyzed: ${precedents.length}`, margin + 60, pageH - 13);
  doc.text("CONFIDENTIAL — FOR IC USE ONLY", pageW - margin - 4, pageH - 13, { align: "right" });

  // Page number
  setFont(6, "normal", COLORS.slate700);
  doc.text("1", pageW / 2, pageH - 8, { align: "center" });

  // ─── PAGE 2: EXECUTIVE SUMMARY ─────────────────────────────────────────────

  doc.addPage();
  drawPageBackground();
  addPageHeader();
  y = 30;

  sectionTitle("Executive Summary");
  bodyText(output.executiveSummary, 0, COLORS.slate200);

  y += 6;

  // IC Recommendation Box
  checkPageBreak(30);
  fillRect(margin, y, contentW, 28, COLORS.slate900);
  doc.setDrawColor(...getRecColor(output.icRecommendation));
  doc.setLineWidth(0.5);
  doc.line(margin, y, margin, y + 28);
  doc.rect(margin, y, contentW, 28);

  setFont(7, "bold", COLORS.slate600);
  doc.text("IC RECOMMENDATION", margin + 6, y + 7);
  setFont(10, "bold", getRecColor(output.icRecommendation));
  doc.text(output.icRecommendation, margin + 6, y + 15);
  const recRationale = doc.splitTextToSize(output.recommendationRationale, contentW - 12);
  setFont(7, "normal", COLORS.slate400);
  doc.text(recRationale.slice(0, 2), margin + 6, y + 22);
  y += 34;

  // Macro Analysis
  sectionTitle("Macro Regime Analysis");
  
  const macroFields = [
    { label: "Regime", value: output.macroAnalysis?.regime ?? deal.macroRegime },
    { label: "Historical IRR Impact", value: output.macroAnalysis?.historicalIrrImpact ?? "—" },
    { label: "Leverage Sensitivity", value: output.macroAnalysis?.leverageSensitivity ?? "—" },
    { label: "Exit Timing Risk", value: output.macroAnalysis?.exitTimingRisk ?? "—" },
  ];

  macroFields.forEach((f) => {
    checkPageBreak(12);
    setFont(7, "bold", COLORS.slate600);
    doc.text(f.label.toUpperCase() + ":", margin, y);
    y += 5;
    bodyText(f.value, 4, COLORS.slate300);
    y += 2;
  });

  // ─── PAGE 3: THESIS SCORECARD ───────────────────────────────────────────────

  doc.addPage();
  drawPageBackground();
  addPageHeader();
  y = 30;

  sectionTitle("Thesis Scorecard");

  output.thesisScores.forEach((score) => {
    checkPageBreak(28);
    const scoreColor = getScoreColor(score.score);

    fillRect(margin, y, contentW, 24, COLORS.slate900);
    doc.setDrawColor(...COLORS.slate800);
    doc.setLineWidth(0.2);
    doc.rect(margin, y, contentW, 24);

    // Score bar background
    fillRect(margin, y, 3, 24, scoreColor);

    // Dimension name
    setFont(8, "bold", COLORS.slate200);
    doc.text(score.dimension, margin + 6, y + 7);

    // Score value
    setFont(14, "bold", scoreColor);
    doc.text(`${score.score}`, pageW - margin - 12, y + 10);

    // Score bar
    fillRect(margin + 6, y + 11, contentW - 20, 3, COLORS.slate800);
    fillRect(margin + 6, y + 11, (contentW - 20) * (score.score / 100), 3, scoreColor);

    // Rationale
    const ratLines = doc.splitTextToSize(score.rationale, contentW - 24);
    setFont(6.5, "normal", COLORS.slate500);
    doc.text(ratLines.slice(0, 2), margin + 6, y + 18);

    y += 27;
  });

  // Leverage Commentary
  y += 4;
  sectionTitle("Leverage & Capital Structure Analysis");
  bodyText(output.leverageCommentary, 0, COLORS.slate300);

  // ─── PAGE 4: RISK INTELLIGENCE ─────────────────────────────────────────────

  doc.addPage();
  drawPageBackground();
  addPageHeader();
  y = 30;

  sectionTitle("Risk Intelligence");

  output.riskFlags.forEach((risk) => {
    const riskColor = getRiskColor(risk.severity);
    checkPageBreak(38);

    fillRect(margin, y, contentW, 35, COLORS.slate900);
    doc.setDrawColor(...riskColor);
    doc.setLineWidth(0.5);
    doc.line(margin, y, margin, y + 35);
    doc.rect(margin, y, contentW, 35);

    // Header row
    setFont(7, "bold", COLORS.slate300);
    doc.text(risk.cluster, margin + 5, y + 7);

    // Severity pill
    fillRect(pageW - margin - 22, y + 2, 20, 7, riskColor);
    setFont(6, "bold", COLORS.white);
    doc.text(risk.severity, pageW - margin - 20, y + 7);

    // Description
    const descLines = doc.splitTextToSize(risk.description, contentW - 10);
    setFont(6.5, "normal", COLORS.slate400);
    doc.text(descLines.slice(0, 2), margin + 5, y + 14);

    // Causal Mechanism
    if (risk.causalMechanism) {
      setFont(6, "bold", COLORS.slate600);
      doc.text("MECHANISM:", margin + 5, y + 23);
      const mechLines = doc.splitTextToSize(risk.causalMechanism, contentW - 30);
      setFont(6, "normal", COLORS.slate500);
      doc.text(mechLines.slice(0, 1), margin + 26, y + 23);
    }

    // Mitigant
    if (risk.mitigant) {
      setFont(6, "bold", COLORS.teal);
      doc.text("MITIGANT:", margin + 5, y + 30);
      const mitLines = doc.splitTextToSize(risk.mitigant, contentW - 28);
      setFont(6, "normal", COLORS.slate400);
      doc.text(mitLines.slice(0, 1), margin + 24, y + 30);
    }

    y += 38;
  });

  // Downside Analysis
  sectionTitle("Downside Analysis");
  bodyText(output.downsideAnalysis, 0, COLORS.slate300);

  // ─── PAGE 5: PRECEDENT COHORT ──────────────────────────────────────────────

  doc.addPage();
  drawPageBackground();
  addPageHeader();
  y = 30;

  sectionTitle("Historical Analogues & Precedent Cohort");

  precedents.slice(0, 8).forEach((prec, i) => {
    checkPageBreak(40);

    const outcomeColor =
      prec.outcome === "Strong Exit"
        ? COLORS.teal
        : prec.outcome === "Hold"
        ? COLORS.slate600
        : COLORS.amber;

    fillRect(margin, y, contentW, 36, COLORS.slate900);
    doc.setDrawColor(...COLORS.slate800);
    doc.setLineWidth(0.2);
    doc.rect(margin, y, contentW, 36);

    // Rank
    setFont(7, "bold", COLORS.teal);
    doc.text(`#${i + 1}`, margin + 3, y + 8);

    // Company name
    setFont(8, "bold", COLORS.slate200);
    doc.text(prec.company, margin + 12, y + 8);

    // Outcome pill
    fillRect(pageW - margin - 30, y + 2, 28, 7, outcomeColor);
    doc.setFillColor(outcomeColor[0], outcomeColor[1], outcomeColor[2], 0.15);
    setFont(5.5, "bold", COLORS.white);
    doc.text(prec.outcome, pageW - margin - 28, y + 7);

    // Meta row
    setFont(6.5, "normal", COLORS.slate600);
    doc.text(`${prec.sponsor} · ${prec.year} · ${prec.sector} · ${prec.geography}`, margin + 12, y + 14);

    // Metrics
    const metrics2 = [
      prec.leverage ? `${prec.leverage}x Lev` : null,
      prec.evEbitda ? `${prec.evEbitda}x EV/EBITDA` : null,
      prec.moic ? `${prec.moic}x MOIC` : null,
      prec.irr ? `${prec.irr}% IRR` : null,
    ].filter(Boolean);

    setFont(6.5, "normal", COLORS.slate400);
    doc.text(metrics2.join("  ·  "), margin + 12, y + 20);

    // Similarity & confidence
    setFont(6, "bold", COLORS.teal);
    doc.text(`${prec.relevanceScore}% relevance`, margin + 12, y + 27);
    setFont(6, "normal", COLORS.slate600);
    doc.text(`Confidence: ${prec.confidenceScore}%`, margin + 50, y + 27);
    setFont(6, "normal", COLORS.slate700);
    doc.text(`Source: ${prec.sourceType}`, margin + 90, y + 27);

    // Similarity rationale
    if (prec.similarityRationale) {
      const ratLines = doc.splitTextToSize(prec.similarityRationale, contentW - 12);
      setFont(6, "normal", COLORS.slate600);
      doc.text(ratLines.slice(0, 1), margin + 5, y + 34);
    }

    y += 39;
  });

  // ─── PAGE 6: KEY LESSONS & HIDDEN RISKS ────────────────────────────────────

  doc.addPage();
  drawPageBackground();
  addPageHeader();
  y = 30;

  sectionTitle("Key Lessons from Precedent Cohort");

  output.keyLessons.slice(0, 6).forEach((lesson) => {
    checkPageBreak(10);
    fillRect(margin, y - 1, 2.5, 6, COLORS.teal);
    setFont(7.5, "normal", COLORS.slate300);
    const lessonLines = doc.splitTextToSize(lesson, contentW - 8);
    doc.text(lessonLines, margin + 5, y + 4);
    y += lessonLines.length * 5 + 5;
  });

  y += 5;
  sectionTitle("Hidden Risks Identified");

  output.hiddenRisks.slice(0, 5).forEach((risk) => {
    checkPageBreak(10);
    fillRect(margin, y - 1, 2.5, 6, COLORS.red);
    setFont(7.5, "normal", COLORS.slate300);
    const riskLines = doc.splitTextToSize(risk, contentW - 8);
    doc.text(riskLines, margin + 5, y + 4);
    y += riskLines.length * 5 + 5;
  });

  y += 5;
  sectionTitle("Operational Risk Commentary");
  bodyText(output.operationalRiskCommentary, 0, COLORS.slate300);

  // ─── PAGE 7: COUNTERFACTUAL & SPONSOR PATTERNS ────────────────────────────

  doc.addPage();
  drawPageBackground();
  addPageHeader();
  y = 30;

  sectionTitle("Counterfactual Analysis");

  (output.counterfactualInsights ?? []).forEach((cf) => {
    checkPageBreak(28);
    const probColor = cf.probability === "High" ? COLORS.red : cf.probability === "Medium" ? COLORS.amber : COLORS.teal;
    const impColor = cf.impact === "Severe" ? COLORS.red : cf.impact === "Material" ? COLORS.amber : COLORS.teal;

    fillRect(margin, y, contentW, 25, COLORS.slate900);
    doc.setDrawColor(...COLORS.slate800);
    doc.rect(margin, y, contentW, 25);

    setFont(7.5, "bold", COLORS.slate200);
    doc.text(cf.scenario, margin + 5, y + 7);

    // Probability + Impact pills
    let px = margin + 5;
    setFont(5.5, "bold", probColor);
    doc.text(`P: ${cf.probability}`, px, y + 14);
    px += 25;
    setFont(5.5, "bold", impColor);
    doc.text(`Impact: ${cf.impact}`, px, y + 14);

    const cfLines = doc.splitTextToSize(cf.description, contentW - 10);
    setFont(6.5, "normal", COLORS.slate500);
    doc.text(cfLines.slice(0, 2), margin + 5, y + 21);
    y += 28;
  });

  y += 4;
  sectionTitle("Sponsor Pattern Analysis");

  (output.sponsorPatterns ?? []).forEach((sp) => {
    checkPageBreak(24);
    fillRect(margin, y, contentW, 22, COLORS.slate900);
    doc.setDrawColor(...COLORS.tealDark);
    doc.setLineWidth(0.2);
    doc.line(margin, y, margin, y + 22);
    doc.rect(margin, y, contentW, 22);

    setFont(7.5, "bold", COLORS.slate200);
    doc.text(sp.pattern, margin + 5, y + 7);

    const evLines = doc.splitTextToSize(sp.evidence, contentW - 10);
    setFont(6, "normal", COLORS.slate500);
    doc.text(evLines.slice(0, 2), margin + 5, y + 13);

    const impLines = doc.splitTextToSize(`→ ${sp.implication}`, contentW - 10);
    setFont(6, "bold", COLORS.teal);
    doc.text(impLines.slice(0, 1), margin + 5, y + 20);
    y += 25;
  });

  // ─── PAGE 8: CITATION LEDGER ───────────────────────────────────────────────

  doc.addPage();
  drawPageBackground();
  addPageHeader();
  y = 30;

  sectionTitle("Citation Ledger & Source Attribution");

  setFont(6.5, "normal", COLORS.slate600);
  doc.text(
    `All precedents cited in this report are sourced from institutional databases, PE transaction records, and verified financial research. Confidence scores reflect data quality and source reliability.`,
    margin,
    y
  );
  y += 10;

  precedents.forEach((prec, i) => {
    checkPageBreak(18);
    fillRect(margin, y, contentW, 15, COLORS.slate900);
    doc.setDrawColor(...COLORS.slate800);
    doc.rect(margin, y, contentW, 15);

    setFont(6, "bold", COLORS.teal);
    doc.text(`[${prec.id.toUpperCase()}]`, margin + 3, y + 6);

    setFont(7, "bold", COLORS.slate200);
    doc.text(prec.company, margin + 18, y + 6);

    setFont(6, "normal", COLORS.slate600);
    doc.text(`Source: ${prec.sourceTitle}`, margin + 3, y + 12);

    setFont(6, "bold", COLORS.slate500);
    doc.text(`${prec.sourceType}`, pageW - margin - 50, y + 6);
    doc.text(`Confidence: ${prec.confidenceScore}%`, pageW - margin - 28, y + 12);

    y += 17;
  });

  // ─── FINAL PAGE: DEAL PARAMETERS ──────────────────────────────────────────

  doc.addPage();
  drawPageBackground();
  addPageHeader();
  y = 30;

  sectionTitle("Deal Parameters Summary");

  const allParams: [string, string][] = [
    ["Company Name", deal.companyName],
    ["Sector", deal.sector],
    ["Geography", deal.geography],
    ["Entry EV", `$${deal.entryEV}M`],
    ["Revenue", `$${deal.revenue}M`],
    ["EBITDA Margin", `${deal.ebitdaMargin}%`],
    ["EV/EBITDA Entry", `${deal.evEbitda}x`],
    ["Leverage", `${deal.leverage}x`],
    ["Revenue Model", deal.revenueModel],
    ["Customer Segment", deal.customerSegment],
    ["Macro Regime", deal.macroRegime],
    ["Target MOIC", deal.targetMoic ? `${deal.targetMoic}x` : "—"],
    ["Target IRR", deal.targetIrr ? `${deal.targetIrr}%` : "—"],
    ["Hold Period", deal.holdPeriod ? `${deal.holdPeriod}yr` : "—"],
  ];

  allParams.forEach(([k, v], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const px = margin + col * (contentW / 2 + 2);
    const py = y + row * 10;

    checkPageBreak(12);
    setFont(6, "normal", COLORS.slate600);
    doc.text(k.toUpperCase(), px, py + 5);
    setFont(8, "bold", COLORS.slate200);
    doc.text(v, px, py + 10);
    drawLine(px, py + 11, px + contentW / 2 - 4, py + 11, COLORS.slate800, 0.15);
  });

  y += Math.ceil(allParams.length / 2) * 10 + 15;

  if (deal.thesis) {
    sectionTitle("Investment Thesis");
    bodyText(deal.thesis, 0, COLORS.slate300);
  }

  // Footer disclaimer on last page
  y = pageH - 25;
  drawLine(margin, y, pageW - margin, y, COLORS.slate800, 0.3);
  y += 5;
  setFont(6, "normal", COLORS.slate700);
  const disclaimer =
    "This report is generated by DealDNA Institutional Intelligence Engine. All precedents are sourced from publicly available and institutional databases. This document is for informational purposes only and does not constitute investment advice. Confidential — for authorized IC use only.";
  const discLines = doc.splitTextToSize(disclaimer, contentW);
  doc.text(discLines, margin, y);

  // ─── Page numbers on all pages ─────────────────────────────────────────────
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    setFont(6, "normal", COLORS.slate700);
    doc.text(`${p} / ${totalPages}`, pageW / 2, pageH - 8, { align: "center" });
  }

  // ─── Save ──────────────────────────────────────────────────────────────────
  const date = generatedAt.toISOString().split("T")[0];
  const name = deal.companyName.replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_]/g, "");
  doc.save(`DealDNA_IC_Memo_${name}_${date}.pdf`);
}
