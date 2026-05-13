# ◈ Headhunter Pro — 部署說明

> Gemini 2.0 Flash + Vercel 後端中轉版本  
> API Key 存放在 Vercel 環境變數，不暴露給前端，可安全分享網址給同仁使用。

---

## 📁 專案結構

```
headhunter-pro/
├── api/
│   └── analyze.js          ← Vercel Serverless Function（後端中轉）
├── src/
│   ├── main.jsx            ← React 入口
│   └── HeadhunterScreener.jsx  ← 主元件（已改為呼叫 /api/analyze）
├── index.html
├── vite.config.js
├── vercel.json             ← Vercel 路由設定
├── package.json
└── README.md
```

---

## 🚀 部署步驟（約 5 分鐘）

### 第一步：取得 Gemini API Key

1. 前往 [Google AI Studio](https://aistudio.google.com/app/apikey)
2. 點選 **「Create API Key」**
3. 複製產生的 Key（格式：`AIza...`）

---

### 第二步：上傳到 GitHub

```bash
# 在本機執行
cd headhunter-pro
git init
git add .
git commit -m "init: Headhunter Pro with Gemini backend"

# 到 github.com 新建一個 Repository（建議設為 Private）
git remote add origin https://github.com/你的帳號/headhunter-pro.git
git push -u origin main
```

---

### 第三步：部署到 Vercel

1. 前往 [vercel.com](https://vercel.com) 並登入（可用 GitHub 帳號）
2. 點選 **「Add New Project」** → 選擇剛才建立的 Repository
3. Framework Preset 選 **Vite**
4. 點選 **「Deploy」**（先讓它跑，設定 Key 在下一步）

---

### 第四步：設定 Gemini API Key（關鍵！）

1. 部署完成後，進入 Vercel Project 頁面
2. 點選上方 **「Settings」** 分頁
3. 左側選單點 **「Environment Variables」**
4. 新增一筆：
   - **Name**：`GEMINI_API_KEY`
   - **Value**：貼上你的 `AIza...` Key
   - **Environment**：勾選 Production、Preview、Development 三個
5. 點選 **「Save」**
6. 回到 **「Deployments」** 分頁，點選最新那筆右側的 **「⋯」→「Redeploy」**

完成！你的網址會是 `https://headhunter-pro-xxx.vercel.app`

---

## 🖥️ 本地開發（選用）

```bash
# 安裝套件
npm install

# 建立 .env.local（本地用，不要 commit）
echo "GEMINI_API_KEY=AIza你的Key" > .env.local

# 啟動（需同時啟動 Vercel Dev + Vite）
npx vercel dev
# 或分開啟動：
# Terminal 1: npx vercel dev --listen 3000
# Terminal 2: npm run dev
```

---

## 🔒 安全說明

| 項目 | 說明 |
|------|------|
| API Key 位置 | 只存在 Vercel 環境變數，前端程式碼完全看不到 |
| 履歷資料 | 前端直接讀取 PDF/HTML，文字傳到後端後不儲存 |
| 分享網址 | 可安全分享給同仁，他們不需要自己的 API Key |
| 防火牆 | 所有請求走 `你的網域/api/analyze`，不直接連 Google API |

---

## ❓ 常見問題

**Q：同仁打開網址後出現「伺服器未設定 GEMINI_API_KEY」**  
A：請確認第四步的環境變數有設定，並重新部署（Redeploy）。

**Q：分析時出現「Gemini API 錯誤 (429)」**  
A：超過免費額度速率限制，稍後再試，或升級 Google AI Studio 方案。

**Q：想限制只有公司同仁能使用**  
A：在 Vercel Settings → Password Protection 設定存取密碼（需 Pro 方案）。  
或在 `api/analyze.js` 加上自訂的 Token 驗證邏輯。

**Q：想換回 Claude API**  
A：修改 `api/analyze.js`，將 fetch 目標改回 `https://api.anthropic.com/v1/messages`，並將環境變數改為 `ANTHROPIC_API_KEY`。

---

## 📊 Gemini 2.0 Flash 費用參考

- **免費額度**：每分鐘 15 requests，每天 1,500 requests（足夠日常使用）
- **付費**：輸入 $0.075 / 1M tokens，輸出 $0.30 / 1M tokens（非常便宜）
- 一次分析 10 份履歷約使用 5,000–10,000 tokens，費用不到 NT$0.1

詳見：[Google AI pricing](https://ai.google.dev/pricing)
