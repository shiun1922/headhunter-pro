import { useState, useRef, useCallback, useEffect } from "react";

const T = {
  bg: "#f5f2ec", surface: "#ede9e0", card: "#faf8f4",
  border: "#d4cfc4", borderDark: "#b8b2a6",
  ink: "#1a1714", inkMid: "#4a4540", inkLight: "#8a847a",
  gold: "#b8952a", goldLight: "#e8d48a", goldPale: "#f5ecc8",
  red: "#c0392b", redPale: "#fce8e6",
  green: "#2e7d52", greenPale: "#e6f4ed",
  blue: "#1a5276", bluePale: "#e8f0f8",
  amber: "#d4700a", amberPale: "#fef0dc",
  purple: "#6d28d9", purplePale: "#ede9fe",
};
const G = {
  fontDisplay: "'Playfair Display', Georgia, serif",
  fontBody: "'DM Sans', 'Helvetica Neue', sans-serif",
  fontMono: "'JetBrains Mono', monospace",
  radius: 6, shadow: "0 2px 12px rgba(26,23,20,0.08)",
};

const STORAGE_KEY = "headhunter_positions_v2";
const DEFAULT_POS = [{
  id: 1,
  title: "Senior Frontend Engineer",
  jd: "需求：React/TypeScript 3年+，團隊帶領經驗佳。加分：Node.js、CI/CD 經驗。",
  resumes: [], analyzing: false, results: null, error: null, savedAt: null,
}];

// ─── PDF.js loader ────────────────────────────────────────────────────────────
let pdfJsLoaded = false;
function loadPdfJs() {
  return new Promise((resolve, reject) => {
    if (pdfJsLoaded && window.pdfjsLib) { resolve(window.pdfjsLib); return; }
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
    script.onload = () => {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      pdfJsLoaded = true;
      resolve(window.pdfjsLib);
    };
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

async function extractPdfText(file) {
  const pdfjsLib = await loadPdfJs();
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    fullText += content.items.map(item => item.str).join(" ") + "\n";
  }
  return fullText.trim() || "[PDF 內容無法提取，可能為掃描版，建議手動貼入文字]";
}

function extractHtmlText(html) {
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  tmp.querySelectorAll("script, style").forEach(el => el.remove());
  return tmp.innerText || tmp.textContent || "";
}

async function readFileText(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (ext === "pdf") return await extractPdfText(file);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const raw = e.target.result;
      if (ext === "html" || ext === "htm") resolve(extractHtmlText(raw));
      else resolve(raw);
    };
    reader.onerror = reject;
    reader.readAsText(file, "UTF-8");
  });
}

// ─── Storage ──────────────────────────────────────────────────────────────────
function loadPositions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_POS;
    return JSON.parse(raw).map(p => ({ ...p, resumes: [], analyzing: false, error: null }));
  } catch { return DEFAULT_POS; }
}
function savePositions(positions) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(
      positions.map(({ id, title, jd, results, savedAt }) => ({ id, title, jd, results, savedAt }))
    ));
  } catch {}
}

// ─── Utils ────────────────────────────────────────────────────────────────────
function dateStr() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,"0")}${String(d.getDate()).padStart(2,"0")}`;
}
function safeFilename(str) {
  return str.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_\-]/g, "_").slice(0, 40);
}
function fileTypeIcon(filename) {
  const ext = filename.split(".").pop().toLowerCase();
  if (ext === "pdf") return "📕";
  if (ext === "html" || ext === "htm") return "🌐";
  return "📄";
}
function fileTypeBadge(filename) {
  const ext = filename.split(".").pop().toLowerCase();
  if (ext === "pdf") return { label: "PDF", color: T.red, bg: T.redPale };
  if (ext === "html" || ext === "htm") return { label: "HTML", color: T.blue, bg: T.bluePale };
  return { label: "TXT", color: T.inkMid, bg: T.surface };
}

// ─── Auto Download HTML ───────────────────────────────────────────────────────
function autoDownloadHTML(pos) {
  const r = pos.results;
  const ranked = r.results?.filter(x => !x.excluded) || [];
  const excluded = r.results?.filter(x => x.excluded) || [];
  const candidateHTML = [
    ...ranked.map((c, i) => `<div class="candidate${i===0?" top":""}">
      <div class="c-header"><span class="rank">#${i+1}</span><span class="name">${c.name||c.filename}</span><span class="score">${c.score}分</span><span class="badge">${c.recommendation}</span></div>
      <div class="note">${c.headhunterNote}</div>
      <div class="tags">${(c.strengths||[]).map(s=>`<span class="tag green">✓ ${s}</span>`).join("")}${(c.weaknesses||[]).map(w=>`<span class="tag red">△ ${w}</span>`).join("")}${(c.crossMatch||[]).map(m=>`<span class="tag blue">↗ 可轉推：${m}</span>`).join("")}</div>
    </div>`),
    ...excluded.map(c => `<div class="candidate excluded">
      <div class="c-header"><span class="rank ex">排除</span><span class="name">${c.name||c.filename}</span></div>
      <div class="exclude-reason">⊘ ${c.excludeReason}</div>
      ${c.crossMatch?.length?`<div class="cross">💡 可轉推至：${c.crossMatch.join("、")}</div>`:""}
    </div>`)
  ].join("");

  const html = `<!DOCTYPE html><html lang="zh-TW"><head><meta charset="UTF-8"><title>【${pos.title}】獵頭篩選報告</title>
<style>
body{font-family:'Helvetica Neue',sans-serif;background:#f5f2ec;color:#1a1714;padding:48px;max-width:860px;margin:0 auto}
h1{font-family:Georgia,serif;font-size:26px;border-bottom:2px solid #b8952a;padding-bottom:12px;margin-bottom:8px}
.meta{color:#8a847a;font-size:13px;margin-bottom:28px}
.summary-box{background:#f5ecc8;border:1px solid #e8d48a;border-left:4px solid #b8952a;border-radius:6px;padding:16px 20px;margin-bottom:24px;font-size:14px;line-height:1.8;color:#4a4540}
.summary-label{font-size:10px;letter-spacing:.15em;color:#b8952a;text-transform:uppercase;margin-bottom:6px;font-weight:600}
.stats{display:flex;gap:16px;margin-bottom:28px}
.stat{padding:12px 20px;border-radius:6px;text-align:center;border:1px solid #d4cfc4;background:#fff}
.stat-num{font-size:22px;font-weight:700;font-family:monospace}
.stat-label{font-size:10px;color:#8a847a;letter-spacing:.1em;margin-top:2px}
.candidate{background:#fff;border:1px solid #d4cfc4;border-radius:8px;padding:20px;margin-bottom:12px}
.candidate.top{border-color:#b8952a;box-shadow:0 0 0 1px #e8d48a}
.candidate.excluded{opacity:.75;background:#faf8f4}
.c-header{display:flex;align-items:center;gap:12px;margin-bottom:10px;flex-wrap:wrap}
.rank{background:#b8952a;color:#fff;border-radius:4px;padding:2px 10px;font-weight:700;font-size:13px}
.rank.ex{background:#c0392b}
.name{font-size:16px;font-weight:600;flex:1}
.score{font-size:20px;font-weight:700;color:#b8952a;font-family:monospace}
.badge{padding:3px 12px;border-radius:20px;font-size:11px;background:#e6f4ed;color:#2e7d52;border:1px solid #c0ddd0}
.note{color:#4a4540;font-size:14px;line-height:1.75;margin:8px 0 12px;padding-left:44px}
.tags{display:flex;flex-wrap:wrap;gap:6px;padding-left:44px}
.tag{padding:3px 10px;border-radius:4px;font-size:12px}
.tag.green{background:#e6f4ed;color:#2e7d52}
.tag.red{background:#fce8e6;color:#c0392b}
.tag.blue{background:#e8f0f8;color:#1a5276}
.exclude-reason{color:#c0392b;font-size:13px;padding-left:44px;margin:4px 0}
.cross{color:#1a5276;font-size:13px;padding-left:44px;margin-top:4px}
.footer{margin-top:48px;padding-top:16px;border-top:1px solid #d4cfc4;color:#8a847a;font-size:12px;text-align:center}
</style></head><body>
<h1>【${pos.title}】獵頭篩選報告</h1>
<div class="meta">產生時間：${new Date().toLocaleString("zh-TW")} · 篩選總數：${r.totalScreened} 人 · 分析引擎：Gemini 2.0 Flash</div>
${r.headhunterOverallNote?`<div class="summary-box"><div class="summary-label">◈ 獵頭綜合建議</div>${r.headhunterOverallNote}</div>`:""}
<div class="stats">
  <div class="stat"><div class="stat-num" style="color:#2e7d52">${r.qualified}</div><div class="stat-label">推薦人選</div></div>
  <div class="stat"><div class="stat-num" style="color:#c0392b">${r.excluded}</div><div class="stat-label">排除人選</div></div>
  <div class="stat"><div class="stat-num" style="color:#b8952a">${r.totalScreened}</div><div class="stat-label">篩選總數</div></div>
</div>
${candidateHTML}
<div class="footer">Headhunter Pro · Gemini 2.0 Flash · 本報告由 AI 輔助分析，最終錄用決策請由專業 HR 判斷</div>
</body></html>`;

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `【${safeFilename(pos.title)}】獵頭報告_${dateStr()}.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

// ─── API — 透過 Vercel 後端中轉，呼叫 Gemini 2.0 Flash ───────────────────────
async function analyzePosition(position, allPositionTitles) {
  const resumeList = position.resumes
    .map((r, i) => `--- 履歷 ${i+1}：${r.filename} ---\n${r.content}`)
    .join("\n\n");
  const otherPositions = allPositionTitles.filter(t => t !== position.title);

  const prompt = `你是一位資深獵頭顧問，擁有20年高端人才搜尋經驗。請以專業獵頭的視角，對以下履歷進行嚴格篩選和排序。

【目標職位】${position.title}
【職位說明 / JD】${position.jd}
【其他現有職位（供轉推參考）】${otherPositions.length ? otherPositions.join("、") : "無"}
【候選人履歷清單】
${resumeList}

請以嚴格獵頭標準：排除明顯不適合者，對適合人選排序，若排除人選適合其他職位請標注。

回覆格式為 JSON（不要有任何其他文字、markdown 格式或反引號）：
{
  "positionSummary": "職位核心需求一句話",
  "totalScreened": 數字,
  "qualified": 數字,
  "excluded": 數字,
  "ranked": [
    {
      "filename": "",
      "name": "",
      "score": 0,
      "recommendation": "強烈推薦|推薦|可考慮",
      "headhunterNote": "100-150字評語",
      "strengths": [],
      "weaknesses": [],
      "crossMatch": []
    }
  ],
  "excludedList": [
    {
      "filename": "",
      "name": "",
      "excluded": true,
      "excludeReason": "",
      "crossMatch": []
    }
  ],
  "headhunterOverallNote": "200字以內整體選才建議"
}`;

  // ★ 呼叫 Vercel 後端中轉 API（不暴露 Gemini API Key 給前端）
  const res = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `API 錯誤 ${res.status}`);
  }

  const data = await res.json();

  // Vercel API 回傳兩種格式：已解析的 result 或原始 raw 字串
  if (data.result) {
    const parsed = data.result;
    return { ...parsed, results: [...(parsed.ranked || []), ...(parsed.excludedList || [])] };
  }

  if (data.raw) {
    const parsed = JSON.parse(data.raw.replace(/```json|```/g, "").trim());
    return { ...parsed, results: [...(parsed.ranked || []), ...(parsed.excludedList || [])] };
  }

  throw new Error("API 回傳格式異常，請檢查 Vercel 函數日誌");
}

// ─── Components ───────────────────────────────────────────────────────────────
function ScoreBadge({ score }) {
  const color = score >= 80 ? T.green : score >= 65 ? T.amber : T.red;
  const bg = score >= 80 ? T.greenPale : score >= 65 ? T.amberPale : T.redPale;
  return (
    <span style={{ background: bg, color, fontFamily: G.fontMono, fontWeight: 700, fontSize: 15, padding: "2px 10px", borderRadius: 4, minWidth: 48, textAlign: "center", display: "inline-block" }}>
      {score}
    </span>
  );
}

function RecommendBadge({ text }) {
  const map = {
    "強烈推薦": { bg: T.greenPale, color: T.green, icon: "★★★" },
    "推薦": { bg: T.bluePale, color: T.blue, icon: "★★" },
    "可考慮": { bg: T.amberPale, color: T.amber, icon: "★" },
  };
  const s = map[text] || { bg: T.surface, color: T.inkLight, icon: "" };
  return (
    <span style={{ background: s.bg, color: s.color, fontSize: 11, padding: "2px 10px", borderRadius: 20, fontWeight: 600 }}>
      {s.icon} {text}
    </span>
  );
}

function Tag({ children, variant = "neutral" }) {
  const s = {
    green: { bg: T.greenPale, color: T.green },
    red: { bg: T.redPale, color: T.red },
    blue: { bg: T.bluePale, color: T.blue },
    neutral: { bg: T.surface, color: T.inkMid },
  }[variant];
  return (
    <span style={{ background: s.bg, color: s.color, fontSize: 12, padding: "2px 10px", borderRadius: 4, display: "inline-block" }}>
      {children}
    </span>
  );
}

function Toast({ msg, onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 3500); return () => clearTimeout(t); }, []);
  return (
    <div style={{ position: "fixed", bottom: 24, right: 24, background: T.ink, color: T.goldLight, padding: "12px 20px", borderRadius: G.radius, fontSize: 13, fontWeight: 500, zIndex: 999, boxShadow: "0 4px 20px rgba(0,0,0,0.25)", display: "flex", alignItems: "center", gap: 10, animation: "fadeUp 0.3s ease" }}>
      ✓ {msg}
    </div>
  );
}

function ProcessingBadge({ status }) {
  if (!status) return null;
  const map = {
    reading: { label: "讀取中...", color: T.blue, bg: T.bluePale },
    done: { label: "✓ 完成", color: T.green, bg: T.greenPale },
    error: { label: "⚠ 失敗", color: T.red, bg: T.redPale },
  };
  const s = map[status] || map.reading;
  return (
    <span style={{ fontSize: 10, padding: "1px 7px", borderRadius: 10, background: s.bg, color: s.color, fontWeight: 600 }}>
      {s.label}
    </span>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function HeadhunterScreener() {
  const [positions, setPositions] = useState(() => loadPositions());
  const [activeId, setActiveId] = useState(() => loadPositions()[0]?.id || 1);
  const [nextId, setNextId] = useState(() => Math.max(...loadPositions().map(p => p.id)) + 1);
  const [tab, setTab] = useState("setup");
  const [toast, setToast] = useState(null);
  const [fileStatuses, setFileStatuses] = useState({});
  const dropRef = useRef();

  const activePos = positions.find(p => p.id === activeId);
  useEffect(() => { savePositions(positions); }, [positions]);

  const showToast = msg => setToast(msg);
  const updatePos = useCallback((id, patch) =>
    setPositions(prev => prev.map(p => p.id === id ? { ...p, ...patch } : p)), []);

  const addPosition = () => {
    const id = nextId; setNextId(id + 1);
    setPositions(prev => [...prev, {
      id, title: `新職位 ${id}`, jd: "", resumes: [],
      analyzing: false, results: null, error: null, savedAt: null,
    }]);
    setActiveId(id);
  };

  const removePosition = id => {
    setPositions(prev => {
      const next = prev.filter(p => p.id !== id);
      if (activeId === id && next.length) setActiveId(next[0].id);
      return next;
    });
  };

  const handleFiles = async (files) => {
    const newItems = files.map(f => ({ filename: f.name, content: "", id: Math.random(), loading: true }));
    updatePos(activeId, { resumes: [...(activePos?.resumes || []), ...newItems] });

    for (const [idx, file] of files.entries()) {
      const item = newItems[idx];
      setFileStatuses(prev => ({ ...prev, [item.id]: "reading" }));
      try {
        const content = await readFileText(file);
        setPositions(prev => prev.map(p => {
          if (p.id !== activeId) return p;
          return { ...p, resumes: p.resumes.map(r => r.id === item.id ? { ...r, content, loading: false } : r) };
        }));
        setFileStatuses(prev => ({ ...prev, [item.id]: "done" }));
      } catch (e) {
        setPositions(prev => prev.map(p => {
          if (p.id !== activeId) return p;
          return { ...p, resumes: p.resumes.map(r => r.id === item.id ? { ...r, content: `[讀取失敗：${e.message}]`, loading: false } : r) };
        }));
        setFileStatuses(prev => ({ ...prev, [item.id]: "error" }));
      }
    }
  };

  const analyze = async () => {
    if (!activePos || activePos.resumes.length === 0 || !activePos.jd.trim()) return;
    if (activePos.resumes.some(r => r.loading)) { showToast("請等待所有檔案讀取完成"); return; }
    updatePos(activePos.id, { analyzing: true, error: null });
    try {
      const result = await analyzePosition(activePos, positions.map(p => p.title));
      const now = new Date().toLocaleString("zh-TW");
      updatePos(activePos.id, { analyzing: false, results: result, savedAt: now });
      autoDownloadHTML({ ...activePos, results: result });
      showToast(`「${activePos.title}」分析完成，報告已自動下載`);
      setTab("results");
    } catch (e) {
      updatePos(activePos.id, { analyzing: false, error: "分析失敗：" + e.message });
    }
  };

  const analyzeAll = async () => {
    const allTitles = positions.map(p => p.title);
    for (const pos of positions) {
      if (pos.resumes.length === 0 || !pos.jd.trim() || pos.resumes.some(r => r.loading)) continue;
      updatePos(pos.id, { analyzing: true, error: null });
      try {
        const result = await analyzePosition(pos, allTitles);
        const now = new Date().toLocaleString("zh-TW");
        updatePos(pos.id, { analyzing: false, results: result, savedAt: now });
        autoDownloadHTML({ ...pos, results: result });
      } catch { updatePos(pos.id, { analyzing: false, error: "分析失敗" }); }
    }
    showToast("全部分析完成，報告已自動下載");
    setTab("results");
  };

  const hasAnyResults = positions.some(p => p.results);
  const isLoading = activePos?.resumes.some(r => r.loading);

  return (
    <div style={{ minHeight: "100vh", background: T.bg, fontFamily: G.fontBody, color: T.ink }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=DM+Sans:wght@400;500;600&family=JetBrains+Mono:wght@500;700&display=swap');
        *{box-sizing:border-box;margin:0;padding:0} textarea,input{font-family:inherit} button{font-family:inherit;cursor:pointer}
        @keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        @keyframes spin{to{transform:rotate(360deg)}}
        .res-card{transition:box-shadow 0.2s} .res-card:hover{box-shadow:0 4px 20px rgba(26,23,20,0.12)!important}
        .pos-tab:hover{background:${T.goldPale}!important}
        .btn-primary:hover:not(:disabled){background:#9a7a20!important}
        .drop-zone:hover{border-color:${T.gold}!important;background:${T.goldPale}44!important}
        ::-webkit-scrollbar{width:6px} ::-webkit-scrollbar-thumb{background:${T.border};border-radius:3px}
      `}</style>

      {/* Header */}
      <header style={{ background: T.ink, padding: "0 40px", display: "flex", alignItems: "center", height: 60, gap: 20 }}>
        <div style={{ fontFamily: G.fontDisplay, fontSize: 20, color: T.goldLight, flexShrink: 0 }}>◈ Headhunter Pro</div>
        {/* Gemini badge */}
        <div style={{ fontSize: 10, padding: "3px 10px", borderRadius: 20, background: "#1a3a2a", color: "#4ade80", border: "1px solid #2d6a4f", fontWeight: 600, letterSpacing: "0.1em" }}>
          ✦ Gemini 2.0 Flash
        </div>
        <div style={{ flex: 1 }} />
        {["setup", "results"].map(t => (
          <button key={t} onClick={() => setTab(t)}
            style={{ background: tab===t ? T.goldPale : "transparent", color: tab===t ? T.ink : T.surface, border: "none", padding: "6px 16px", borderRadius: G.radius, fontSize: 13, fontWeight: 500, transition: "background 0.2s" }}>
            {t === "setup" ? "設定職位 & 上傳" : `分析結果 ${hasAnyResults ? "●" : ""}`}
          </button>
        ))}
      </header>

      {tab === "setup" && (
        <div style={{ display: "flex", height: "calc(100vh - 60px)" }}>
          {/* Sidebar */}
          <aside style={{ width: 230, background: T.surface, borderRight: `1px solid ${T.border}`, display: "flex", flexDirection: "column", flexShrink: 0 }}>
            <div style={{ padding: "14px 14px 6px", fontSize: 10, letterSpacing: "0.15em", color: T.inkLight, textTransform: "uppercase" }}>職位管理</div>
            <div style={{ margin: "0 8px 6px", padding: "6px 10px", background: `${T.gold}15`, border: `1px solid ${T.goldLight}44`, borderRadius: 4, fontSize: 11, color: T.amber }}>
              💾 職缺資訊自動記住，重開網頁仍在
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "0 8px" }}>
              {positions.map(pos => (
                <div key={pos.id} className="pos-tab" onClick={() => setActiveId(pos.id)}
                  style={{ padding: "10px 12px", borderRadius: G.radius, marginBottom: 2, cursor: "pointer", background: pos.id===activeId ? T.goldPale : "transparent", display: "flex", alignItems: "center", gap: 8, transition: "background 0.15s" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: pos.id===activeId ? T.ink : T.inkMid }}>{pos.title}</div>
                    <div style={{ fontSize: 11, color: T.inkLight }}>
                      {pos.analyzing ? "⟳ 分析中..." : pos.results ? `✓ ${pos.savedAt || "已分析"}` : `${pos.resumes.length} 份履歷`}
                    </div>
                  </div>
                  {positions.length > 1 && (
                    <button onClick={e => { e.stopPropagation(); removePosition(pos.id); }}
                      style={{ background: "none", border: "none", color: T.inkLight, fontSize: 14, padding: "0 2px", lineHeight: 1 }}>✕</button>
                  )}
                </div>
              ))}
            </div>
            <div style={{ padding: 10, borderTop: `1px solid ${T.border}` }}>
              <button onClick={addPosition}
                style={{ width: "100%", padding: "8px", background: "transparent", border: `1px dashed ${T.borderDark}`, borderRadius: G.radius, color: T.inkMid, fontSize: 12 }}>
                + 新增職位
              </button>
            </div>
          </aside>

          {/* Main */}
          {activePos && (
            <main style={{ flex: 1, overflowY: "auto", padding: 32 }}>
              <div style={{ maxWidth: 720 }}>
                {/* Title */}
                <div style={{ marginBottom: 20 }}>
                  <label style={{ fontSize: 11, letterSpacing: "0.15em", color: T.inkLight, textTransform: "uppercase", display: "block", marginBottom: 6 }}>職位名稱</label>
                  <input value={activePos.title} onChange={e => updatePos(activePos.id, { title: e.target.value })}
                    style={{ width: "100%", padding: "10px 14px", background: T.card, border: `1px solid ${T.border}`, borderRadius: G.radius, fontSize: 16, fontFamily: G.fontDisplay, fontWeight: 600, color: T.ink, outline: "none" }} />
                </div>

                {/* JD */}
                <div style={{ marginBottom: 20 }}>
                  <label style={{ fontSize: 11, letterSpacing: "0.15em", color: T.inkLight, textTransform: "uppercase", display: "block", marginBottom: 6 }}>職位說明 JD</label>
                  <textarea value={activePos.jd} onChange={e => updatePos(activePos.id, { jd: e.target.value })}
                    placeholder="貼上職位需求，包含必要條件、加分條件..."
                    style={{ width: "100%", minHeight: 150, padding: "12px 14px", background: T.card, border: `1px solid ${T.border}`, borderRadius: G.radius, fontSize: 14, lineHeight: 1.7, color: T.ink, resize: "vertical", outline: "none" }} />
                  <div style={{ fontSize: 11, color: T.inkLight, marginTop: 4 }}>✓ 職位名稱與說明會自動儲存</div>
                </div>

                {/* Upload */}
                <div style={{ marginBottom: 20 }}>
                  <label style={{ fontSize: 11, letterSpacing: "0.15em", color: T.inkLight, textTransform: "uppercase", display: "block", marginBottom: 8 }}>
                    上傳履歷 — {activePos.resumes.length} 份
                  </label>
                  <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                    {[
                      { label: "📕 PDF", color: T.red, bg: T.redPale },
                      { label: "🌐 HTML / HTM", color: T.blue, bg: T.bluePale },
                      { label: "📄 TXT / MD", color: T.inkMid, bg: T.surface },
                    ].map(b => (
                      <span key={b.label} style={{ fontSize: 11, padding: "3px 10px", borderRadius: 20, background: b.bg, color: b.color, border: `1px solid ${b.color}33`, fontWeight: 500 }}>{b.label}</span>
                    ))}
                  </div>

                  <div className="drop-zone" ref={dropRef}
                    onDragOver={e => e.preventDefault()}
                    onDrop={e => { e.preventDefault(); handleFiles(Array.from(e.dataTransfer.files)); }}
                    onClick={() => {
                      const i = document.createElement("input");
                      i.type = "file"; i.multiple = true; i.accept = ".pdf,.txt,.md,.html,.htm";
                      i.onchange = e => handleFiles(Array.from(e.target.files));
                      i.click();
                    }}
                    style={{ border: `2px dashed ${T.border}`, borderRadius: G.radius, padding: "28px 20px", textAlign: "center", cursor: "pointer", background: T.card, transition: "border-color 0.2s, background 0.2s" }}>
                    <div style={{ fontSize: 28, marginBottom: 8 }}>⊕</div>
                    <div style={{ color: T.inkMid, fontSize: 14, fontWeight: 500 }}>拖曳或點擊上傳履歷</div>
                    <div style={{ color: T.inkLight, fontSize: 12, marginTop: 4 }}>支援 PDF · HTML · HTM · TXT · MD，可一次多選</div>
                    {isLoading && <div style={{ marginTop: 10, color: T.amber, fontSize: 12 }}>⟳ 正在讀取檔案...</div>}
                  </div>

                  {activePos.resumes.length > 0 && (
                    <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {activePos.resumes.map(r => {
                        const badge = fileTypeBadge(r.filename);
                        const status = fileStatuses[r.id];
                        return (
                          <div key={r.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px 4px 8px", background: T.card, border: `1px solid ${badge.color}44`, borderRadius: 20, fontSize: 12, color: T.inkMid }}>
                            <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 8, background: badge.bg, color: badge.color, fontWeight: 600 }}>{badge.label}</span>
                            {fileTypeIcon(r.filename)} {r.filename.length > 22 ? r.filename.slice(0, 20) + "…" : r.filename}
                            <ProcessingBadge status={status} />
                            <button onClick={() => updatePos(activePos.id, { resumes: activePos.resumes.filter(x => x.id !== r.id) })}
                              style={{ background: "none", border: "none", color: T.inkLight, fontSize: 13, padding: 0, lineHeight: 1, marginLeft: 2 }}>✕</button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: T.inkLight, marginTop: 8 }}>
                    履歷不會儲存至伺服器，分析後自動清除以保護個資
                  </div>
                </div>

                {/* Notice */}
                <div style={{ background: T.greenPale, border: `1px solid ${T.green}44`, borderLeft: `3px solid ${T.green}`, borderRadius: G.radius, padding: "10px 14px", fontSize: 13, color: T.green, marginBottom: 16, lineHeight: 1.6 }}>
                  ↓ 分析完成後，HTML 報告<strong>自動下載</strong>到你的下載資料夾<br/>
                  <span style={{ fontSize: 11, opacity: 0.8 }}>檔名格式：【職位名稱】獵頭報告_日期.html</span>
                </div>

                {activePos.error && (
                  <div style={{ background: T.redPale, border: `1px solid ${T.red}44`, borderRadius: G.radius, padding: "12px 16px", color: T.red, fontSize: 13, marginBottom: 16 }}>
                    ⚠ {activePos.error}
                  </div>
                )}

                <div style={{ display: "flex", gap: 12 }}>
                  <button className="btn-primary" onClick={analyze}
                    disabled={activePos.analyzing || activePos.resumes.length === 0 || !activePos.jd.trim() || isLoading}
                    style={{ flex: 1, padding: "13px", background: T.gold, border: "none", borderRadius: G.radius, color: "#fff", fontWeight: 600, fontSize: 14, opacity: (activePos.analyzing || activePos.resumes.length === 0 || !activePos.jd.trim() || isLoading) ? 0.45 : 1, transition: "background 0.2s" }}>
                    {isLoading ? "⟳ 等待檔案讀取..." : activePos.analyzing ? "⟳ Gemini 分析中..." : `▶ 分析「${activePos.title}」`}
                  </button>
                  {positions.length > 1 && (
                    <button onClick={analyzeAll}
                      style={{ padding: "13px 20px", background: T.ink, border: "none", borderRadius: G.radius, color: T.goldLight, fontWeight: 600, fontSize: 14 }}>
                      ▶▶ 全部分析
                    </button>
                  )}
                </div>
              </div>
            </main>
          )}
        </div>
      )}

      {tab === "results" && (
        <div style={{ maxWidth: 900, margin: "0 auto", padding: "32px 24px" }}>
          {!hasAnyResults ? (
            <div style={{ textAlign: "center", padding: "80px 20px", color: T.inkLight }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>◎</div>
              <div style={{ fontSize: 16 }}>尚未有分析結果</div>
              <button onClick={() => setTab("setup")}
                style={{ marginTop: 16, padding: "10px 24px", background: T.gold, border: "none", borderRadius: G.radius, color: "#fff", fontWeight: 600 }}>
                前往設定
              </button>
            </div>
          ) : positions.filter(p => p.results).map(pos => {
            const r = pos.results;
            const ranked = r.results?.filter(x => !x.excluded) || [];
            const excluded = r.results?.filter(x => x.excluded) || [];
            return (
              <div key={pos.id} style={{ marginBottom: 48, animation: "fadeUp 0.4s ease" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 16, marginBottom: 20, paddingBottom: 16, borderBottom: `2px solid ${T.gold}` }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: G.fontDisplay, fontSize: 24, fontWeight: 700, color: T.ink, marginBottom: 2 }}>{pos.title}</div>
                    <div style={{ color: T.inkLight, fontSize: 12 }}>分析時間：{pos.savedAt}</div>
                    <div style={{ color: T.inkLight, fontSize: 13, marginTop: 4 }}>{r.positionSummary}</div>
                  </div>
                  <div style={{ display: "flex", gap: 10, flexShrink: 0, alignItems: "center" }}>
                    {[{ n: r.qualified, label: "推薦", c: T.green, bg: T.greenPale }, { n: r.excluded, label: "排除", c: T.red, bg: T.redPale }].map(s => (
                      <div key={s.label} style={{ textAlign: "center", padding: "8px 14px", background: s.bg, borderRadius: G.radius }}>
                        <div style={{ fontSize: 20, fontWeight: 700, color: s.c, fontFamily: G.fontMono }}>{s.n}</div>
                        <div style={{ fontSize: 10, color: T.inkLight, letterSpacing: "0.1em" }}>{s.label}</div>
                      </div>
                    ))}
                    <button onClick={() => { autoDownloadHTML(pos); showToast("報告已重新下載"); }}
                      style={{ padding: "8px 14px", background: T.ink, border: "none", borderRadius: G.radius, color: T.goldLight, fontSize: 12, fontWeight: 500 }}>
                      ↓ 重新下載
                    </button>
                  </div>
                </div>

                {r.headhunterOverallNote && (
                  <div style={{ background: T.goldPale, border: `1px solid ${T.goldLight}`, borderLeft: `3px solid ${T.gold}`, borderRadius: G.radius, padding: "16px 20px", marginBottom: 24, fontSize: 14, lineHeight: 1.7, color: T.inkMid }}>
                    <div style={{ fontSize: 10, letterSpacing: "0.15em", color: T.gold, textTransform: "uppercase", marginBottom: 6, fontWeight: 600 }}>◈ 獵頭綜合建議</div>
                    {r.headhunterOverallNote}
                  </div>
                )}

                <div style={{ marginBottom: 24 }}>
                  <div style={{ fontSize: 10, letterSpacing: "0.15em", color: T.inkLight, textTransform: "uppercase", marginBottom: 12 }}>推薦人選排序</div>
                  {ranked.map((c, i) => (
                    <div key={i} className="res-card"
                      style={{ background: T.card, border: `1px solid ${i===0 ? T.gold : T.border}`, borderRadius: G.radius, padding: "20px 24px", marginBottom: 10, boxShadow: i===0 ? `0 0 0 1px ${T.goldLight}` : G.shadow }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
                        <div style={{ width: 32, height: 32, background: i===0 ? T.gold : T.surface, border: `1px solid ${i===0 ? T.gold : T.border}`, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: G.fontMono, fontWeight: 700, fontSize: 14, color: i===0 ? "#fff" : T.inkMid, flexShrink: 0 }}>
                          {i+1}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 16, fontWeight: 600, color: T.ink }}>{c.name || c.filename}</div>
                          {c.name && <div style={{ fontSize: 11, color: T.inkLight }}>{c.filename}</div>}
                        </div>
                        <ScoreBadge score={c.score} />
                        <RecommendBadge text={c.recommendation} />
                      </div>
                      <div style={{ fontSize: 13, lineHeight: 1.8, color: T.inkMid, marginBottom: 12, paddingLeft: 44 }}>{c.headhunterNote}</div>
                      <div style={{ paddingLeft: 44, display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {(c.strengths || []).map((s, j) => <Tag key={j} variant="green">✓ {s}</Tag>)}
                        {(c.weaknesses || []).map((w, j) => <Tag key={j} variant="red">△ {w}</Tag>)}
                        {(c.crossMatch || []).map((m, j) => <Tag key={j} variant="blue">↗ {m}</Tag>)}
                      </div>
                    </div>
                  ))}
                </div>

                {excluded.length > 0 && (
                  <div>
                    <div style={{ fontSize: 10, letterSpacing: "0.15em", color: T.inkLight, textTransform: "uppercase", marginBottom: 12 }}>
                      排除人選（{excluded.length}）
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 8 }}>
                      {excluded.map((c, i) => (
                        <div key={i} style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: G.radius, padding: "14px 16px", opacity: 0.85 }}>
                          <div style={{ fontSize: 14, fontWeight: 600, color: T.inkMid, marginBottom: 6 }}>{c.name || c.filename}</div>
                          <div style={{ fontSize: 12, color: T.red, marginBottom: c.crossMatch?.length ? 6 : 0 }}>⊘ {c.excludeReason}</div>
                          {c.crossMatch?.length > 0 && (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                              {c.crossMatch.map((m, j) => <Tag key={j} variant="blue">↗ {m}</Tag>)}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}
    </div>
  );
}
