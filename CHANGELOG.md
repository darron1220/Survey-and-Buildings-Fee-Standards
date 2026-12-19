# 更新日誌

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
