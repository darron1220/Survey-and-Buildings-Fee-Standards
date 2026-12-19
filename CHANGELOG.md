# 更新日誌

## 2026-12-20（地號輸入便民化）

### 更新原因

民眾慣以子母號寫法表示地號（如 312-3），原欄位只接受 8 碼數字、需自行補零。改為自動正規化補齊 8 碼，減少輸入錯誤。

### 變動內容

- script.js：新增 normalizeLandNumber()，支援 312-3、1-17、66-9、312（無子號）、03120003（已 8 碼），母號／子號各自靠右補零至 4 碼；全形數字與全形連字號自動轉半形、空白忽略；母號或子號超過 4 碼、非數字或格式錯誤時顯示「地號格式不正確，請輸入如 312-3 或 03120003」，不靜默計算。查詢前先正規化並回填欄位，結果明細顯示正規化後 8 碼（與原輸入不同時加註原輸入），查無資料訊息含正規化地號。
- index.html：地號欄位移除 8 碼 pattern 限制（否則瀏覽器會擋下連字號）；原提示文字保留，僅在 placeholder 末尾加短句「子母號可直接輸入如312-3」，補零功能不改變原樣式。
- 建物分頁地號識別欄位同步正規化：填子母號自動補齊 8 碼回填並顯示於結果，格式錯誤僅提醒、不擋建物計算，空白照常計算；原提示保留，placeholder 末尾加短句。
- 金額與計費邏輯未變。

## 2026-12-20

### 更新原因

建立整合倉庫。原土地複丈與建物測量因需求先後追加而分屬兩個倉庫（Survey-Fee-Standards、Buildings-Survey-Fee），現整合為單一網站，功能與金額口徑與原兩站一致，未調整費額。

### 變動內容

- 新建倉庫 Survey-and-Buildings-Fee-Standards，單一 index.html 以分頁切換「土地複丈｜建物測量」，共用 styles.css。
- district_data.json 共用一份；fee_standards.json 合併土地鑑界／分割、建物第一次測量、建物複丈四組，金額與單位備註照原兩站現行版。
- script.js 合併兩邊邏輯：鑑界指定鑑定點數、分割線段＋確定界址點加繳、282 整棟／面積單位、282-1 建號轉繪、282-2 核對＋數值化勾選、未檢附測繪資料勾選加繳、建物複丈面積單位／轉繪建號／勘查建號，明細拆解與驗證防呆不變。
- 路竹新園段、中華段面積資料檔（2802_Luzhu_Xinyuan_data.json、2833_Luzhu_Zhonghua_data.json）自原土地倉庫原樣帶入。
- 頁尾新增法規依據與全國法規資料庫連結、試算免責、成果圖工本費說明、土地面積查詢僅支援路竹新園／中華段說明。
- 新增 README.md。

### 原兩倉庫 2026-12-19 修正摘要

- 土地：[Survey-Fee-Standards CHANGELOG](https://github.com/darron1220/Survey-Fee-Standards/blob/main/CHANGELOG.md)（PR #1 JS 驗證／鑑界計費修正、PR #2 附表一全面查察）
- 建物：[Buildings-Survey-Fee CHANGELOG](https://github.com/darron1220/Buildings-Survey-Fee/blob/main/CHANGELOG.md)（PR #1 費用查詢／驗證修正、PR #2 附表二／三單位口徑查察）
