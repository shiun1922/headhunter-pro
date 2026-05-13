// api/analyze.js — Vercel Serverless Function
// 作為前端與 Gemini API 之間的中轉層，隱藏 API Key

export const config = {
  maxDuration: 60, // 最長執行 60 秒
};

export default async function handler(req, res) {
  // CORS headers — 允許你的 Vercel 前端域名呼叫
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "伺服器未設定 GEMINI_API_KEY" });
  }

  const { prompt } = req.body;
  if (!prompt) {
    return res.status(400).json({ error: "缺少 prompt 欄位" });
  }

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 4096,
            responseMimeType: "application/json", // 直接要求 JSON 回應
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      console.error("Gemini API error:", errText);
      return res.status(geminiRes.status).json({
        error: `Gemini API 錯誤 (${geminiRes.status})`,
        detail: errText,
      });
    }

    const data = await geminiRes.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";

    // 嘗試解析 JSON，若失敗回傳原始 text 讓前端處理
    try {
      const parsed = JSON.parse(text.replace(/```json|```/g, "").trim());
      return res.status(200).json({ result: parsed });
    } catch {
      return res.status(200).json({ raw: text });
    }
  } catch (err) {
    console.error("Handler error:", err);
    return res.status(500).json({ error: "伺服器內部錯誤：" + err.message });
  }
}
