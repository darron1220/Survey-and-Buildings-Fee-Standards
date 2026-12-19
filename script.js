'use strict';

// 土地複丈費及建築改良物測量費試算（整合版）
// 依《土地複丈費及建築改良物測量費收費標準》112 年版附表一、附表二、附表三。
// 金額一律讀 fee_standards.json；原土地站與建物站邏輯合併，功能一致。

const $ = (id) => document.getElementById(id);

// 快取：同一份 JSON 只抓一次
const jsonCache = new Map();
async function fetchJson(url) {
  if (!jsonCache.has(url)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}：${url}`);
    jsonCache.set(url, await response.json());
  }
  return jsonCache.get(url);
}

function fillOptions(select, entries, placeholder) {
  select.replaceChildren(new Option(placeholder, ''));
  for (const [value, label] of entries) select.add(new Option(label, value));
}

function readIntAtLeast(id, label, min) {
  const raw = $(id)?.value.trim() ?? '';
  const value = Number(raw);
  if (raw === '' || !Number.isInteger(value) || value < min) {
    throw new Error(`${label}必須是 ${min} 以上的整數`);
  }
  return value;
}

// 地號正規化：台灣地號 8 碼＝母號 4 碼＋子號 4 碼，各自靠右補零。
// 支援民眾慣用寫法：312-3、1-17、66-9、312（無子號）、03120003（已 8 碼）；
// 全形數字／全形連字號自動轉半形，空白忽略。格式錯誤直接丟錯，不靜默算錯。
function normalizeLandNumber(rawInput) {
  const cleaned = String(rawInput ?? '')
    .replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10))
    .replace(/－/g, '-')
    .replace(/\s+/g, '');
  if (/^\d{8}$/.test(cleaned)) return cleaned;
  const match = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(cleaned);
  if (!match) {
    throw new Error('地號格式不正確，請輸入如 312-3 或 03120003');
  }
  const mother = match[1].padStart(4, '0');
  const sub = (match[2] ?? '0').padStart(4, '0');
  return mother + sub;
}

// ---------- 分頁切換 ----------
const tabLand = $('tab-land');
const tabBuilding = $('tab-building');
const panelLand = $('panel-land');
const panelBuilding = $('panel-building');
function selectTab(which) {
  const land = which === 'land';
  tabLand.setAttribute('aria-selected', String(land));
  tabBuilding.setAttribute('aria-selected', String(!land));
  panelLand.style.display = land ? 'block' : 'none';
  panelBuilding.style.display = land ? 'none' : 'block';
}
tabLand.addEventListener('click', () => selectTab('land'));
tabBuilding.addEventListener('click', () => selectTab('building'));

// ---------- 共用行政區／地段 ----------
async function initDistrictPair(districtSelect, sectionSelect, onError) {
  try {
    const data = await fetchJson('district_data.json');
    fillOptions(districtSelect, Object.keys(data).map((d) => [d, d]), '請選擇行政區');
    districtSelect.addEventListener('change', () => {
      const sections = data[districtSelect.value];
      if (sections) {
        fillOptions(sectionSelect, sections.map((s) => [s, s]), '請選擇地段');
        sectionSelect.disabled = false;
      } else {
        fillOptions(sectionSelect, [], '請先選擇行政區');
        sectionSelect.disabled = true;
      }
    });
  } catch (error) {
    console.error('Error loading district data:', error);
    onError();
  }
}

// ---------- 土地複丈（附表一：鑑界、分割） ----------
const sectionMapping = {
  '新園段': { file: '2802_Luzhu_Xinyuan_data.json', code: 2802 },
  '中華段': { file: '2833_Luzhu_Zhonghua_data.json', code: 2833 },
};
const landDistrict = $('land-district');
const landSection = $('land-section');
const landCaseType = $('land-case-type');
const partitionFields = $('partition-fields');
const appraisalFields = $('appraisal-fields');
const landResultBox = $('land-result');
const landResultText = $('land-result-text');
const resetBtn = $('reset-btn');

function showLandResult(message) {
  landResultText.textContent = message;
  landResultBox.style.display = 'block';
  resetBtn.style.display = 'inline-block';
}

initDistrictPair(landDistrict, landSection, () => showLandResult('行政區資料讀取錯誤，請重新整理頁面'));

// 依案件類型顯示專用欄位：鑑界→鑑定點數；分割→分割線段／確認點數
landCaseType.addEventListener('change', () => {
  appraisalFields.style.display = landCaseType.value === '鑑界案件' ? 'block' : 'none';
  partitionFields.style.display = landCaseType.value === '分割案件' ? 'block' : 'none';
});

function getTier(area, tiers) {
  const tier = tiers.find((t) => area >= t.min && (t.max === null || area < t.max));
  if (!tier) throw new Error(`面積 ${area} 不在收費級距內`);
  return tier;
}

async function calculateLandFee(landData, caseType, inputs, landNumberInfo) {
  const area = Number(landData.登記面積 ?? landData.面積);
  if (!Number.isFinite(area) || area < 0) throw new Error('此地號的登記面積資料異常');

  const feeData = await fetchJson('fee_standards.json');
  const feeStandard = feeData.find((item) => item['案件類型'] === caseType);
  if (!feeStandard) throw new Error('費用資料錯誤：找不到案件類型');

  const tier = getTier(area, feeStandard.tiers);
  const baseFee = tier.baseFee;
  const lines = [
    `地號：${landNumberInfo.normalized}${landNumberInfo.raw !== landNumberInfo.normalized ? `（原輸入：${landNumberInfo.raw}）` : ''}`,
    `登記面積：${area} 平方公尺（${caseType === '分割案件' ? '分割前每筆地號' : '每筆地號'}）`,
    `基本費級距：${tier.級距 ?? ''}，基本費 ${baseFee} 元`,
  ];
  let extraFee = 0;
  if (caseType === '鑑界案件') {
    // 附表一：每 5 個指定鑑定界址點 1 單位，不足 5 點以 5 點計
    const { pointsPerUnit, unitFee } = feeStandard.survey;
    const units = Math.ceil(inputs.appraisalPoints / pointsPerUnit);
    extraFee = units * unitFee;
    lines.push(`施測費：鑑定 ${inputs.appraisalPoints} 點 ÷ ${pointsPerUnit} 點/單位 = ${units} 單位 × ${unitFee} 元 = ${extraFee} 元（含界標成本）`);
  } else if (caseType === '分割案件') {
    const lineFeeTotal = inputs.partitionLines * feeStandard.lineFee;
    const confirmationTotal = inputs.confirmationPoints * feeStandard.confirmationFee;
    extraFee = lineFeeTotal + confirmationTotal;
    lines.push(`施測費：${inputs.partitionLines} 線段 × ${feeStandard.lineFee} 元 = ${lineFeeTotal} 元（含界標成本；圖幅切分線段不重複計）`);
    if (inputs.confirmationPoints > 0) {
      lines.push(`確定界址點加繳：${inputs.confirmationPoints} 點 × ${feeStandard.confirmationFee} 元 = ${confirmationTotal} 元（未能埋設界標一併申請）`);
    }
  }
  lines.push(`總費用：${baseFee + extraFee} 元（基本費 ${baseFee} + 施測費等 ${extraFee}）`);
  showLandResult(lines.join('\n'));
}

$('land-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const district = landDistrict.value;
  const section = landSection.value;
  const rawLandNumber = $('land-number').value.trim();
  const caseType = landCaseType.value;

  if (!district || !section || !rawLandNumber || !caseType) {
    showLandResult('請完整填寫表單');
    return;
  }
  let landNumber;
  try {
    landNumber = normalizeLandNumber(rawLandNumber);
  } catch (error) {
    showLandResult(error.message);
    return;
  }
  $('land-number').value = landNumber;
  const mapping = sectionMapping[section];
  if (!mapping) {
    showLandResult('目前僅支援『新園段』與『中華段』的查詢');
    return;
  }

  try {
    const inputs = caseType === '鑑界案件'
      ? { appraisalPoints: readIntAtLeast('appraisal-points', '指定鑑定界址點數', 1) }
      : {
          partitionLines: readIntAtLeast('partition-lines', '分割線段數', 1),
          confirmationPoints: readIntAtLeast('confirmation-points', '確定界址點數', 0),
        };
    const data = await fetchJson(mapping.file);
    const landData = data.find(
      (item) => Number(item.地段) === mapping.code && Number(item.地號) === Number(landNumber),
    );
    if (!landData) {
      showLandResult(`未找到地號 ${landNumber} 的資料，請確認行政區、地段與地號`);
      return;
    }
    await calculateLandFee(landData, caseType, inputs, { raw: rawLandNumber, normalized: landNumber });
  } catch (error) {
    console.error(error);
    showLandResult(error.message || '資料讀取錯誤');
  }
});

resetBtn.addEventListener('click', () => {
  $('land-form').reset();
  landResultBox.style.display = 'none';
  landResultText.textContent = '';
  resetBtn.style.display = 'none';
  fillOptions(landSection, [], '請先選擇行政區');
  landSection.disabled = true;
  appraisalFields.style.display = 'none';
  partitionFields.style.display = 'none';
});

// ---------- 建物測量（附表二、附表三） ----------
// 此處只定義案件結構與計費單位口徑，金額讀 fee_standards.json。
const AREA_UNIT_NOTE = '面積單位換算：每建號每層每 50 平方公尺為 1 單位，不足 50 平方公尺以 1 單位計；樓房分層、區分所有分別計算後加總單位數再填入。';

const DETAIL_DEFS = {
  '建物第一次測量': {
    '282': {
      label: '依地籍測量實施規則第二百八十二條辦理',
      fields: [
        { id: 'building-count', label: '整棟數（建物位置圖測量費，以整棟為單位）', feeKey: '位置圖測量費', unit: '棟' },
        { id: 'floor-area-units', label: '建物平面圖測量面積單位數', feeKey: '建物平面圖測量費', unit: '單位', note: AREA_UNIT_NOTE },
      ],
    },
    '282-1': {
      label: '依地籍測量實施規則第二百八十二條之一辦理',
      fields: [
        { id: 'unit-count', label: '建號數（位置圖轉繪 200 元/建號＋平面圖轉繪 800 元/建號）', feeKeys: ['建物位置圖轉繪費', '建物平面圖轉繪費'], unit: '建號' },
      ],
      noSurveyData: true,
    },
    '282-2': {
      label: '依地籍測量實施規則第二百八十二條之二辦理',
      fields: [
        { id: 'unit-count', label: '建號數（建物測量成果圖核對費，以每建號為單位）', feeKey: '建物測量成果圖核對費', unit: '建號' },
      ],
      digitizeOption: true,
      noSurveyData: true,
    },
  },
  '建物複丈': {
    '建物合併': {
      feeTypes: {
        '複丈費': { feeKey: '建物合併複丈費', input: 'area-units', label: '合併前各建號面積單位數合計', note: AREA_UNIT_NOTE },
        '轉繪費': { feeKey: '建物合併轉繪費', input: 'unit-count', label: '合併前建號數' },
      },
    },
    '建物分割': {
      feeTypes: {
        '複丈費': { feeKey: '建物分割複丈費', input: 'area-units', label: '分割後各建號面積單位數合計', note: AREA_UNIT_NOTE },
        '轉繪費': { feeKey: '建物分割轉繪費', input: 'unit-count', label: '分割後建號數' },
      },
    },
    '建物部分滅失': {
      feeTypes: {
        '測量費': { feeKey: '建物部分滅失測量費', input: 'area-units', label: '滅失後存餘建物面積單位數', note: AREA_UNIT_NOTE },
        '轉繪費': { feeKey: '建物部分滅失轉繪費', input: 'unit-count', label: '建號數' },
      },
    },
    '建物基地號或建物門牌號勘查': { feeKey: '建物基地號門牌號勘查費', label: '建號數' },
    '建物或特別建物各棟次之全部滅失勘查': { feeKey: '全部滅失勘查費', label: '建號數' },
  },
};

const buildingDistrict = $('building-district');
const buildingSection = $('building-section');
const buildingCaseType = $('building-case-type');
const detailTypeSelect = $('detail-type');
const detailField = $('detail-field');
const dynamicInputs = $('dynamic-inputs');
const buildingResultBox = $('building-result');
const buildingResultText = $('building-result-text');

function showBuildingResult(message) {
  buildingResultText.textContent = message;
  buildingResultBox.style.display = 'block';
}

// 行政區／地段／地號僅作案件識別，不參與費用計算
initDistrictPair(buildingDistrict, buildingSection, () => showBuildingResult('行政區資料讀取錯誤，請重新整理頁面'));

const numberField = (id, label, min = 1) => {
  const wrapper = document.createElement('div');
  const labelEl = document.createElement('label');
  labelEl.htmlFor = id;
  labelEl.textContent = `${label}：`;
  const input = document.createElement('input');
  Object.assign(input, { type: 'number', id, min: String(min), step: '1', required: true, inputMode: 'numeric' });
  wrapper.append(labelEl, input);
  return wrapper;
};
const noteEl = (text) => {
  const p = document.createElement('p');
  p.className = 'hint';
  p.textContent = text;
  return p;
};
const checkboxField = (id, label) => {
  const wrapper = document.createElement('label');
  wrapper.className = 'checkbox-row';
  const input = document.createElement('input');
  Object.assign(input, { type: 'checkbox', id });
  wrapper.append(input, document.createTextNode(label));
  return wrapper;
};

function renderDetailInputs() {
  dynamicInputs.replaceChildren();
  const def = DETAIL_DEFS[buildingCaseType.value]?.[detailTypeSelect.value];
  if (!def) return;
  if (def.fields) {
    for (const field of def.fields) {
      dynamicInputs.append(numberField(field.id, field.label));
      if (field.note) dynamicInputs.append(noteEl(field.note));
    }
    if (def.digitizeOption) {
      dynamicInputs.append(checkboxField('no-electronic-file', '未能檢附電子檔（加繳平面圖及位置圖數值化作業費 600 元/建號）'));
    }
    if (def.noSurveyData) {
      dynamicInputs.append(checkboxField('no-survey-data', '未能檢附建物地籍測繪資料（加繳建物位置圖測量費 4,000 元/整棟）'));
      const countField = numberField('no-survey-building-count', '加繳位置圖測量之整棟數', 1);
      countField.style.display = 'none';
      dynamicInputs.append(countField);
      dynamicInputs.querySelector('#no-survey-data').addEventListener('change', (e) => {
        countField.style.display = e.target.checked ? 'block' : 'none';
        countField.querySelector('input').required = e.target.checked;
      });
    }
  } else if (def.feeTypes) {
    const wrapper = document.createElement('div');
    const labelEl = document.createElement('label');
    labelEl.htmlFor = 'fee-type';
    labelEl.textContent = '費用類型（複丈費與轉繪費二選一，以轉繪辦理者收轉繪費）：';
    const select = document.createElement('select');
    select.id = 'fee-type';
    select.required = true;
    fillOptions(select, Object.keys(def.feeTypes).map((t) => [t, t]), '請選擇');
    wrapper.append(labelEl, select);
    const amountSlot = document.createElement('div');
    dynamicInputs.append(wrapper, amountSlot);
    select.addEventListener('change', () => {
      amountSlot.replaceChildren();
      const ft = def.feeTypes[select.value];
      if (!ft) return;
      amountSlot.append(numberField(ft.input, ft.label));
      if (ft.note) amountSlot.append(noteEl(ft.note));
    });
  } else {
    dynamicInputs.append(numberField('unit-count', def.label));
  }
}

buildingCaseType.addEventListener('change', () => {
  dynamicInputs.replaceChildren();
  const defs = DETAIL_DEFS[buildingCaseType.value];
  if (!defs) {
    detailField.style.display = 'none';
    fillOptions(detailTypeSelect, [], '請選擇詳細項目');
    return;
  }
  fillOptions(detailTypeSelect, Object.entries(defs).map(([v, d]) => [v, d.label ?? v]), '請選擇詳細項目');
  detailField.style.display = 'block';
});
detailTypeSelect.addEventListener('change', renderDetailInputs);

$('building-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  // 地號僅供識別：填了就正規化補齊 8 碼顯示，格式錯誤只提醒、不擋計算；空白照常計算
  const rawBuildingLandNumber = $('building-land-number').value.trim();
  let landNumberNote = '';
  if (rawBuildingLandNumber) {
    try {
      const normalized = normalizeLandNumber(rawBuildingLandNumber);
      $('building-land-number').value = normalized;
      landNumberNote = `地號：${normalized}${rawBuildingLandNumber !== normalized ? `（原輸入：${rawBuildingLandNumber}）` : ''}`;
    } catch {
      landNumberNote = '提醒：地號格式不正確，請輸入如 312-3 或 03120003（地號僅供識別，已照常計算）';
    }
  }
  const caseType = buildingCaseType.value;
  const def = DETAIL_DEFS[caseType]?.[detailTypeSelect.value];
  if (!def) { showBuildingResult('請選擇案件類型與詳細項目'); return; }

  try {
    const fees = await fetchJson('fee_standards.json');
    const feeStandard = fees.find((item) => item.案件類型 === caseType)?.費用明細;
    if (!feeStandard) throw new Error('費用資料錯誤：找不到案件類型');
    const feeOf = (key) => {
      const v = feeStandard[key];
      if (!Number.isFinite(v)) throw new Error(`費用資料缺少「${key}」`);
      return v;
    };
    const lines = landNumberNote ? [landNumberNote] : [];
    let totalFee = 0;
    const addLine = (name, qty, unit, unitFee) => {
      totalFee += qty * unitFee;
      lines.push(`${name}：${qty} ${unit} × ${unitFee} 元 = ${qty * unitFee} 元`);
    };

    if (def.fields) {
      for (const field of def.fields) {
        const qty = readIntAtLeast(field.id, field.label, 1);
        for (const key of field.feeKeys ?? [field.feeKey]) addLine(key, qty, field.unit, feeOf(key));
      }
      if (def.digitizeOption && $('no-electronic-file')?.checked) {
        addLine('數值化作業費（未能檢附電子檔加繳）', readIntAtLeast('unit-count', '建號數', 1), '建號', feeOf('數值化作業費'));
      }
      if (def.noSurveyData && $('no-survey-data')?.checked) {
        addLine('建物位置圖測量費（未能檢附測繪資料加繳）', readIntAtLeast('no-survey-building-count', '整棟數', 1), '棟', feeOf('位置圖測量費'));
      }
    } else if (def.feeTypes) {
      const feeType = $('fee-type')?.value;
      const ft = def.feeTypes[feeType];
      if (!ft) throw new Error('請選擇費用類型');
      const qty = readIntAtLeast(ft.input, ft.label, 1);
      addLine(`${detailTypeSelect.value}${feeType}`, qty, ft.input === 'area-units' ? '單位' : '建號', feeOf(ft.feeKey));
    } else {
      addLine(detailTypeSelect.value, readIntAtLeast('unit-count', def.label, 1), '建號', feeOf(def.feeKey));
    }
    lines.push(`總費用：${totalFee} 元`);
    showBuildingResult(lines.join('\n'));
  } catch (error) {
    console.error(error);
    showBuildingResult(`${landNumberNote ? `${landNumberNote}\n` : ''}${error.message || '費用資料讀取錯誤'}`);
  }
});
