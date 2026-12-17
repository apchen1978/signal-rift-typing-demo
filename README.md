# Jumpverse · Lil Matt's Gaming World

Lil Matt's Gaming World 旗下三個獨立遊戲入口：

- **Jumpverse**（`jumpverse.html`）— 平台冒險。**First Signal = Level 1**。
- **WordForge**（`wordforge.html`）— 遊戲化英語學習。**Typing Challenge = 目前第一個模式**。
- **Waste Time**（[獨立遊戲站](https://apchen1978.github.io/wastetime/)）— 點擊／放置小遊戲；從 Gaming World hub 前往，原站與遊戲進度維持獨立。

入口總覽頁：`index.html`（Gaming World hub，三個 [Play] 入口）。

Jumpverse 是原創的高難度節奏平台遊戲 MVP：角色自動向右前進，玩家以精準輸入穿越幾何危險、模式傳送門與重力變化。所有關卡名稱、介面、幾何圖形、音效回饋與程式碼均為本專案原創，未使用 Geometry Dash 的素材或關卡。

> 註：`signal-rift` 為內部／歷史 repo 身份；使用者面向品牌為 **Lil Matt's Gaming World**，集合 Jumpverse、WordForge 與 Waste Time 三款獨立遊戲。

## 技術與安裝

- Vite + TypeScript
- 原生 Canvas 2D 遊戲迴圈與 DOM UI
- localStorage 儲存進度與自製關卡

```bash
npm install
npm run dev
```

開啟終端機顯示的本機 URL；正式建置使用 `npm run build`，預覽使用 `npm run preview`。

- **回作品集**：Jumpverse 每一頁 topbar 都有一個「← 回 Paul's Tradecraft 作品集」標籤（手機顯示「← 作品集」），連到 `https://paulstradecraft.com/#garage-branch-light-tech`（作品集 Digital Garage 的輕科技玩具／Jumpverse 卡所在位置）。

## 操作方式

桌面使用 Space、上方向鍵或滑鼠點擊；手機使用觸控 Canvas。持續按住會依模式產生不同動作。遊戲內可快速 Restart，Practice 可手動設定 checkpoint。

- **要放手的位（2026-12-17）**：First Signal 有兩道懸空尖刺（hang gate）— 要放開、貼地滑過去；一直按住跳會撞到。飛行模式（Ship／Wave／UFO）也夾在軌道（天花板／地板）之內，按住向上飛不會再穿出關卡。
- **Settings（右上）**：SOUND（跳躍、傳送門、checkpoint、過關提示音）與 MUSIC 各自開關、存的 localStorage；**TRACK** 可選背景音樂：預設 **Late-Night Game《夜戰》**（808／電競，41 秒 loop）、**First Train After Rain《雨霽首班車》**（暖銅＋尼龍弦，61.5 秒 loop，與 Music Lounge 同一份正式音源）、或原本的 **Signal loop**（WebAudio，跟每關 BPM 走）。兩首錄音只在遊戲進行中才載入，離開遊戲即釋放；載入／播放失敗會自動退回 Signal loop。RESET PROGRESS 需按兩次確認；遊戲中開 Settings 會暫停該局、關掉後續跑。SETTINGS 內另有 `HOW TO PLAY` 可重看教學。
- **過關成績與分享（2026-12-17）**：CLEAN SIGNAL 卡多了 TIME／ATTEMPTS／DEATHS（0 死＋第一次就過有 `FIRST TRY` 徽章）；`COPY RESULT` 複製一段成績文字（支援 Web Share 的瀏覽器多一個 `SHARE`）；一按 COPY／SHARE 就會停止 4 秒自動接關；最快時間與 0 死紀錄寫入 localStorage，Level Select 卡顯示 `COMPLETED · m:ss.s · NO-DEATH`。NOCLIP／PRACTICE 不計 best time。
- **第一次玩的 HOW TO PLAY（2026-12-17）**：第一次 normal run（官方關）會先出 3 格教學（JUMP／HOLD／RELEASE）＋ START；SPACE／ENTER／ESC 或 `GOT IT — START` 開始；之後可從 Settings → `HOW TO PLAY` 再開；RESET PROGRESS 會一併重設教學旗標。
- 音效與 Signal loop 由 WebAudio 即時合成（`src/jumpverse-audio.ts`）；兩首背景音樂**不複製檔案、不重新壓縮**，直接串流 `paulstradecraft.com` 的 Music Lounge 正式音源（`https://paulstradecraft.com/mg-mini-demo/assets/mg-late-night-game.mp3`、`https://paulstradecraft.com/music-lounge/first-train.m4a?v=ec76cfb913`），所以 repo／bundle 大小不變，第一次繪製亦不會預載。`?bot` 會把 engine 與 audio state 掛到 `window.__jumpverse`／`window.__jumpverseAudio`（audioState 多了 `track`／`recording`／`fallback`／`position`），方便自動化測試。

## English Typing Challenge

英文打字挑戰已拆分為獨立入口 **WordForge**（`wordforge.html`，`src/wordforge-main.ts`）。正確字元顯示綠色，錯誤字元顯示紅色；可使用 Backspace 刪除後重打。完成後顯示準確率與調整後 WPM，計算方式為「原始 WPM × 準確率」。

- Easy / Normal / Hard：依句長、常用字彙、自然片語與句型分級。
- 32 篇 curated learning passages 在完成後提供 2–4 個英文解釋、繁體中文意思與自然例句；輸入期間不會干擾。
- 既有 70 篇 legacy passages 仍可在 Normal practice pool 抽到，維持無 metadata 的純打字練習；後續會逐篇補上高品質 learning notes，而不以自動產生內容取代。
- localStorage 保存最近 50 次的 WPM、accuracy、max combo、完成時間與錯誤模式；畫面顯示最近 10 次平均與 Personal Best。
- 每日挑戰使用固定當日題目、accuracy + combo 任務與連續完成天數；適應式建議優先保護 accuracy。
- 完成後可查看常錯字母、單字、字母組合，並一鍵產生短的弱點練習。

## 模式

Cube、Ship、Ball、UFO、Wave、Swing 已納入同一套 player state machine；關卡物件可觸發 Mode、Gravity、Speed、Mini、Dual portals。Normal 會死亡重開，Practice 從 checkpoint 重生，Noclip 保留危險碰撞判斷但忽略死亡。

## 官方關卡

目前有 11 個獨立命名、獨立難度標示的短版 playable prototypes，從 Chill 逐步展示飛行、重力、Wave、Mini、Dual 與混合模式，最後一關是 Apex 方向的短版展示。每關的 Best%、完成狀態與模式入口都在 Level Select。First Signal 的節奏由單一地面障礙與兩道懸空尖刺（要放開滑過）組成，不再可以全程按住跳過關。

## Editor

Level Editor 直接編輯 `LevelData` JSON。可新增 Ground、Platform、Spike、Saw、Chain Saw、Decoration、Jump Pad、Jump Orb、Mode / Gravity / Speed / Mini / Dual portals 與 Start Position；支援選取、刪除、複製、箭頭移動、Grid / Snap、Undo / Redo、Save、New、Test Play。自製關卡會保存到 localStorage，之後可在 Level Select 以一般關卡方式遊玩。

## 專案架構

`src/types.ts` 資料契約；`src/game.ts` loop、physics、collision、render 與 portals；`src/levels.ts` 官方關卡生成與物件；`src/editor.ts` 編輯器資料操作；`src/typing.ts` 英文打字狀態、輸入與評分；`src/storage.ts` localStorage；`src/main.ts` Jumpverse UI 與畫面路由；`src/jumpverse-audio.ts` 音效、原創 128 BPM loop 與音效設定；`src/jumpverse.css` Jumpverse 專用樣式；`src/gaming-world-main.ts` Gaming World hub 入口；`src/wordforge-main.ts` WordForge 入口；`src/styles.css` 原創介面系統。

## 下一階段

可加入更完整的音樂編排（多段 loop、過門、跟關卡段落變化）、可視化編輯器拖曳／旋轉／縮放／顏色面板、真正的雙角色碰撞、完整關卡播放時間軸、更多障礙物 variant、replay／ghost、可匯入匯出 JSON，以及更完整的手機手勢與無障礙設定。
