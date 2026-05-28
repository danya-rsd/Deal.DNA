"use client";
import { useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { saveDealToStore } from "@/hooks/useDealStore";
import type { DealProfile } from "@/lib/scoringEngine";

const SECTORS = ["Industrials", "Technology", "Healthcare", "Business Services", "Consumer", "Energy", "Financial Services"];
const GEOS = ["North America", "Western Europe", "Asia Pacific", "Latin America", "Middle East"];
const REV_MODELS = ["recurring", "transactional", "hybrid"];
const CUST_SEGS = ["enterprise", "smb", "consumer", "government"];
const MACRO = ["rate-stable", "rate-rising", "rate-falling", "recession"];

const DOCUMENT_CATEGORIES = [
  { key: "lbo_model", label: "LBO / Financial Model", accept: ".xlsx,.xls,.xlsm", icon: "📊" },
  { key: "cim", label: "CIM / Confidential Info Memo", accept: ".pdf,.docx", icon: "📋" },
  { key: "annual_report", label: "Annual Report / 10-K", accept: ".pdf,.docx", icon: "📄" },
  { key: "qoe", label: "Quality of Earnings (QoE)", accept: ".pdf,.xlsx", icon: "🔍" },
  { key: "debt_schedule", label: "Debt Schedule / Cap Table", accept: ".xlsx,.pdf", icon: "💰" },
  { key: "investor_pres", label: "Investor Presentation", accept: ".pdf,.pptx", icon: "📑" },
  { key: "board_deck", label: "Board Deck / Management Deck", accept: ".pdf,.pptx", icon: "🗂️" },
  { key: "operating_model", label: "Operating Model", accept: ".xlsx,.xls", icon: "⚙️" },
];

interface UploadedFile {
  category: string;
  file: File;
  status: "uploading" | "ready" | "error";
  id: string;
}

const labelStyle: React.CSSProperties = { color: "#475569", fontSize: "0.68rem", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "0.4rem", display: "block" };
const inputStyle: React.CSSProperties = { width: "100%", background: "#0f1623", border: "1px solid #1e293b", borderRadius: "8px", padding: "0.6rem 0.75rem", color: "#e2e8f0", fontSize: "0.85rem", fontFamily: "'JetBrains Mono', monospace", boxSizing: "border-box" };

function TextInput({ label, value, onChange, type = "text", placeholder = "" }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string;
}) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <input style={inputStyle} type={type} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />
    </div>
  );
}

function SelectInput({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: string[];
}) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <select style={{ ...inputStyle, cursor: "pointer" }} value={value} onChange={e => onChange(e.target.value)}>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

function TextAreaInput({ label, value, onChange, placeholder = "" }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <textarea style={{ ...inputStyle, minHeight: "80px", resize: "vertical" }} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />
    </div>
  );
}

// ─── Document Upload Zone ─────────────────────────────────────────────────────

function DocumentUploadZone({ uploads, onUpload, onRemove }: {
  uploads: UploadedFile[];
  onUpload: (category: string, file: File) => void;
  onRemove: (id: string) => void;
}) {
  const [dragOver, setDragOver] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const handleDrop = (e: React.DragEvent, category: string) => {
    e.preventDefault();
    setDragOver(null);
    const files = Array.from(e.dataTransfer.files);
    if (files[0]) onUpload(category, files[0]);
  };

  const handleFileInput = (category: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUpload(category, file);
    e.target.value = "";
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
      {DOCUMENT_CATEGORIES.map((cat) => {
        const uploaded = uploads.find((u) => u.category === cat.key);
        const isDragTarget = dragOver === cat.key;

        return (
          <div
            key={cat.key}
            onDragOver={(e) => { e.preventDefault(); setDragOver(cat.key); }}
            onDragLeave={() => setDragOver(null)}
            onDrop={(e) => handleDrop(e, cat.key)}
            style={{
              border: `1px dashed ${isDragTarget ? "#14b8a6" : uploaded ? "#0d9488" : "#1e293b"}`,
              borderRadius: "8px",
              padding: "0.75rem 1rem",
              background: isDragTarget ? "#14b8a610" : uploaded ? "#0d948808" : "#0f1623",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              transition: "all 0.15s ease",
              cursor: uploaded ? "default" : "pointer",
            }}
            onClick={() => !uploaded && fileInputRefs.current[cat.key]?.click()}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
              <span style={{ fontSize: "1rem" }}>{cat.icon}</span>
              <div>
                <div style={{ color: uploaded ? "#14b8a6" : "#94a3b8", fontSize: "0.78rem", fontWeight: 500 }}>
                  {cat.label}
                </div>
                {uploaded ? (
                  <div style={{ color: "#64748b", fontSize: "0.68rem", marginTop: "2px" }}>
                    {uploaded.file.name} ({formatFileSize(uploaded.file.size)})
                  </div>
                ) : (
                  <div style={{ color: "#334155", fontSize: "0.65rem", marginTop: "2px" }}>
                    Drag & drop or click — {cat.accept} — optional
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              {uploaded && (
                <>
                  <span style={{
                    background: "#14b8a620",
                    border: "1px solid #14b8a640",
                    borderRadius: "4px",
                    color: "#14b8a6",
                    fontSize: "0.62rem",
                    padding: "2px 6px",
                    fontWeight: 600,
                  }}>
                    {uploaded.status === "uploading" ? "Processing..." : "Ready"}
                  </span>
                  <button
                    onClick={(e) => { e.stopPropagation(); onRemove(uploaded.id); }}
                    style={{
                      background: "transparent",
                      border: "1px solid #334155",
                      borderRadius: "4px",
                      color: "#64748b",
                      fontSize: "0.65rem",
                      cursor: "pointer",
                      padding: "2px 6px",
                    }}
                  >
                    ✕
                  </button>
                </>
              )}
              {!uploaded && (
                <span style={{ color: "#334155", fontSize: "0.68rem" }}>+ Upload</span>
              )}
            </div>

            <input
              ref={(el) => { fileInputRefs.current[cat.key] = el; }}
              type="file"
              accept={cat.accept}
              style={{ display: "none" }}
              onChange={(e) => handleFileInput(cat.key, e)}
            />
          </div>
        );
      })}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function WorkspacePage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [uploads, setUploads] = useState<UploadedFile[]>([]);
  const [showUploads, setShowUploads] = useState(false);
  const [form, setForm] = useState({
    companyName: "", sector: "Industrials", geography: "North America",
    entryEV: "", leverage: "", evEbitda: "", revenue: "", ebitdaMargin: "",
    revenueModel: "recurring", customerSegment: "enterprise",
    macroRegime: "rate-stable", targetMoic: "", targetIrr: "",
    holdPeriod: "", thesis: "",
  });

  const set = useCallback((k: string, v: string) => {
    setForm(f => ({ ...f, [k]: v }));
  }, []);

  const handleUpload = useCallback((category: string, file: File) => {
    const id = `${category}-${Date.now()}`;
    const newUpload: UploadedFile = { category, file, status: "uploading", id };
    setUploads(prev => [...prev.filter(u => u.category !== category), newUpload]);

    // Simulate processing delay
    setTimeout(() => {
      setUploads(prev => prev.map(u => u.id === id ? { ...u, status: "ready" } : u));
    }, 1200);
  }, []);

  const handleRemove = useCallback((id: string) => {
    setUploads(prev => prev.filter(u => u.id !== id));
  }, []);

  const handleSubmit = () => {
    if (!form.companyName.trim()) { setError("Company name is required"); return; }
    if (!form.entryEV || !form.leverage || !form.evEbitda || !form.revenue || !form.ebitdaMargin) {
      setError("Please fill in all financial fields"); return;
    }
    setError("");

    const profile: DealProfile = {
      companyName: form.companyName,
      sector: form.sector,
      geography: form.geography,
      entryEV: parseFloat(form.entryEV),
      leverage: parseFloat(form.leverage),
      evEbitda: parseFloat(form.evEbitda),
      revenue: parseFloat(form.revenue),
      ebitdaMargin: parseFloat(form.ebitdaMargin),
      revenueModel: form.revenueModel as DealProfile["revenueModel"],
      customerSegment: form.customerSegment as DealProfile["customerSegment"],
      macroRegime: form.macroRegime as DealProfile["macroRegime"],
      targetMoic: form.targetMoic ? parseFloat(form.targetMoic) : undefined,
      targetIrr: form.targetIrr ? parseFloat(form.targetIrr) : undefined,
      holdPeriod: form.holdPeriod ? parseFloat(form.holdPeriod) : undefined,
      thesis: form.thesis || undefined,
      uploadedDocuments: uploads.filter(u => u.status === "ready").map(u => ({
        category: u.category,
        fileName: u.file.name,
        fileSize: u.file.size,
      })),
    };
    saveDealToStore(profile);
    router.push("/report");
  };

  return (
    <div style={{ minHeight: "100vh", background: "#080c12", fontFamily: "'JetBrains Mono', monospace" }}>
      <nav style={{ borderBottom: "1px solid #1e293b", padding: "0 2rem", height: "52px", display: "flex", alignItems: "center", justifyContent: "space-between", position: "sticky", top: 0, background: "#080c12", zIndex: 50 }}>
        <a href="/dashboard" style={{ color: "#14b8a6", fontWeight: 700, fontSize: "1rem", letterSpacing: "0.1em", textDecoration: "none" }}>
          DEAL<span style={{ color: "#f1f5f9" }}>DNA</span>
        </a>
        <span style={{ color: "#64748b", fontSize: "0.78rem" }}>Deal Intake</span>
      </nav>

      <div style={{ maxWidth: "760px", margin: "0 auto", padding: "2rem 1.5rem 4rem" }}>
        <h1 style={{ color: "#f1f5f9", fontSize: "1.5rem", fontWeight: 600, marginBottom: "0.4rem", letterSpacing: "-0.02em" }}>New Deal Analysis</h1>
        <p style={{ color: "#475569", fontSize: "0.82rem", marginBottom: "2rem" }}>Enter deal parameters to generate an IC intelligence report</p>

        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>

          {/* Company */}
          <div style={{ background: "#0a0e17", border: "1px solid #1e293b", borderRadius: "12px", padding: "1.25rem" }}>
            <div style={{ color: "#94a3b8", fontSize: "0.7rem", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "1rem" }}>Company</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1rem" }}>
              <div style={{ gridColumn: "1/-1" }}>
                <TextInput label="Company Name" value={form.companyName} onChange={v => set("companyName", v)} placeholder="e.g. TechStack Holdings" />
              </div>
              <SelectInput label="Sector" value={form.sector} onChange={v => set("sector", v)} options={SECTORS} />
              <SelectInput label="Geography" value={form.geography} onChange={v => set("geography", v)} options={GEOS} />
              <SelectInput label="Macro Regime" value={form.macroRegime} onChange={v => set("macroRegime", v)} options={MACRO} />
            </div>
          </div>

          {/* Financials */}
          <div style={{ background: "#0a0e17", border: "1px solid #1e293b", borderRadius: "12px", padding: "1.25rem" }}>
            <div style={{ color: "#94a3b8", fontSize: "0.7rem", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "1rem" }}>Financial Profile</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1rem" }}>
              <TextInput label="Entry EV ($M)" value={form.entryEV} onChange={v => set("entryEV", v)} type="number" placeholder="850" />
              <TextInput label="Revenue ($M)" value={form.revenue} onChange={v => set("revenue", v)} type="number" placeholder="210" />
              <TextInput label="EBITDA Margin (%)" value={form.ebitdaMargin} onChange={v => set("ebitdaMargin", v)} type="number" placeholder="26" />
              <TextInput label="EV/EBITDA (x)" value={form.evEbitda} onChange={v => set("evEbitda", v)} type="number" placeholder="11.2" />
              <TextInput label="Leverage (x)" value={form.leverage} onChange={v => set("leverage", v)} type="number" placeholder="6.0" />
              <TextInput label="Hold Period (yrs)" value={form.holdPeriod} onChange={v => set("holdPeriod", v)} type="number" placeholder="4" />
              <TextInput label="Target MOIC (x)" value={form.targetMoic} onChange={v => set("targetMoic", v)} type="number" placeholder="3.0" />
              <TextInput label="Target IRR (%)" value={form.targetIrr} onChange={v => set("targetIrr", v)} type="number" placeholder="28" />
            </div>
          </div>

          {/* Deal Profile */}
          <div style={{ background: "#0a0e17", border: "1px solid #1e293b", borderRadius: "12px", padding: "1.25rem" }}>
            <div style={{ color: "#94a3b8", fontSize: "0.7rem", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "1rem" }}>Deal Profile</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <SelectInput label="Revenue Model" value={form.revenueModel} onChange={v => set("revenueModel", v)} options={REV_MODELS} />
              <SelectInput label="Customer Segment" value={form.customerSegment} onChange={v => set("customerSegment", v)} options={CUST_SEGS} />
              <div style={{ gridColumn: "1/-1" }}>
                <TextAreaInput label="Investment Thesis" value={form.thesis} onChange={v => set("thesis", v)} placeholder="Describe the investment thesis, key value creation drivers, and exit strategy..." />
              </div>
            </div>
          </div>

          {/* Document Upload Section */}
          <div style={{ background: "#0a0e17", border: "1px solid #1e293b", borderRadius: "12px", padding: "1.25rem" }}>
            <button
              onClick={() => setShowUploads(!showUploads)}
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                padding: 0,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <div style={{ color: "#94a3b8", fontSize: "0.7rem", letterSpacing: "0.12em", textTransform: "uppercase" }}>
                  Supporting Documents
                </div>
                {uploads.length > 0 && (
                  <span style={{
                    background: "#14b8a620",
                    border: "1px solid #14b8a640",
                    borderRadius: "10px",
                    padding: "1px 8px",
                    color: "#14b8a6",
                    fontSize: "0.62rem",
                    fontWeight: 600,
                  }}>
                    {uploads.filter(u => u.status === "ready").length} uploaded
                  </span>
                )}
                <span style={{ color: "#334155", fontSize: "0.65rem" }}>Optional</span>
              </div>
              <span style={{ color: "#475569", fontSize: "0.78rem" }}>
                {showUploads ? "▲" : "▼"}
              </span>
            </button>

            {showUploads && (
              <div style={{ marginTop: "1rem" }}>
                <p style={{ color: "#475569", fontSize: "0.75rem", marginBottom: "0.75rem", lineHeight: 1.5 }}>
                  Upload supporting materials to enhance precedent matching quality. All documents are processed locally — drag and drop or click to upload. Each category is independent.
                </p>
                <DocumentUploadZone
                  uploads={uploads}
                  onUpload={handleUpload}
                  onRemove={handleRemove}
                />
              </div>
            )}
          </div>

          {error && (
            <div style={{ background: "#ef444420", border: "1px solid #ef444440", borderRadius: "8px", padding: "0.75rem 1rem", color: "#ef4444", fontSize: "0.8rem" }}>
              {error}
            </div>
          )}

          <button
            onClick={handleSubmit}
            style={{ background: "#14b8a6", border: "none", borderRadius: "10px", padding: "0.85rem 1.5rem", color: "#fff", fontSize: "0.85rem", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", textAlign: "center" }}
          >
            Generate IC Intelligence Report →
          </button>
        </div>
      </div>
    </div>
  );
}
