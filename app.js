(() => {
  'use strict';

  const STORAGE_KEY = 'highschool_cutscore_v4';
  const GRADES = ['A', 'B', 'C', 'D', 'E'];
  const FIXED_RATES = { A: 90, B: 80, C: 70, D: 60, E: 40 };

  const EXAM_TYPES = [
    { key: 'objective', label: '객관식' },
    { key: 'subjective', label: '서술형' },
  ];

  const DIFFICULTIES = [
    { key: 'low', label: '하(쉬움)' },
    { key: 'mid', label: '중(보통)' },
    { key: 'high', label: '상(어려움)' },
  ];

  function createId() {
    return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function createDefaultExamData() {
    return {
      objective: {
        low: { points: 20, rates: { A: 95, B: 90, C: 80, D: 70, E: 50 } },
        mid: { points: 35, rates: { A: 90, B: 80, C: 65, D: 50, E: 30 } },
        high: { points: 15, rates: { A: 80, B: 65, C: 50, D: 35, E: 20 } },
      },
      subjective: {
        low: { points: 10, rates: { A: 95, B: 90, C: 80, D: 70, E: 50 } },
        mid: { points: 15, rates: { A: 90, B: 80, C: 65, D: 50, E: 30 } },
        high: { points: 5, rates: { A: 80, B: 65, C: 50, D: 35, E: 20 } },
      },
    };
  }

  function computeFixedPerfScores(maxScore) {
    const safeMax = Number(maxScore) > 0 ? Number(maxScore) : 100;
    const scores = {};
    GRADES.forEach((g) => {
      scores[g] = roundTo((safeMax * FIXED_RATES[g]) / 100, 2);
    });
    return scores;
  }

  function createPerfItem(index, mode = 'fixed', ratio = 20, maxScore = 100) {
    return {
      id: `perf-${index + 1}`,
      name: `수행평가 ${index + 1}`,
      mode, // 'fixed' | 'estimated' (기본값: 'fixed')
      locked: false,
      ratio,
      maxScore,
      scores: computeFixedPerfScores(maxScore),
    };
  }

  function createDefaultTabState(schoolYear = '2026학년도') {
    return {
      id: createId(),
      schoolYear,
      subjectName: '',
      roundingDigits: 1,
      exam1Enabled: true,
      exam1Mode: 'estimated', // 정기시험 기본값: 'estimated'
      exam1Locked: false,
      exam1Ratio: 30,
      exam2Enabled: true,
      exam2Mode: 'estimated', // 정기시험 기본값: 'estimated'
      exam2Locked: false,
      exam2Ratio: 30,
      exam2Pending: false,
      perfCount: 2,
      exam1: createDefaultExamData(),
      exam2: createDefaultExamData(),
      performances: [
        createPerfItem(0, 'fixed', 20, 100),
        createPerfItem(1, 'fixed', 20, 100),
      ],
    };
  }

  function createDefaultAppState() {
    const firstTab = createDefaultTabState('2026학년도');
    return {
      activeTabId: firstTab.id,
      tabs: [firstTab],
    };
  }

  function normalizeTab(rawTab) {
    const base = createDefaultTabState(rawTab?.schoolYear || '2026학년도');
    return {
      ...base,
      ...rawTab,
      id: rawTab?.id || base.id,
      exam1: rawTab?.exam1 ? { ...createDefaultExamData(), ...rawTab.exam1 } : base.exam1,
      exam2: rawTab?.exam2 ? { ...createDefaultExamData(), ...rawTab.exam2 } : base.exam2,
      performances: Array.isArray(rawTab?.performances) && rawTab.performances.length > 0
        ? rawTab.performances
        : base.performances,
    };
  }

  function loadAppState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultAppState();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed?.tabs) || parsed.tabs.length === 0) {
        return createDefaultAppState();
      }
      const tabs = parsed.tabs.map(normalizeTab);
      const hasActive = tabs.some((t) => t.id === parsed.activeTabId);
      return {
        activeTabId: hasActive ? parsed.activeTabId : tabs[0].id,
        tabs,
      };
    } catch {
      return createDefaultAppState();
    }
  }

  let appState = loadAppState();

  function getState() {
    let tab = appState.tabs.find((t) => t.id === appState.activeTabId);
    if (!tab) {
      tab = appState.tabs[0];
      appState.activeTabId = tab.id;
    }
    return tab;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    } catch {
      // Ignore storage errors (e.g., private mode)
    }
  }

  function roundTo(val, digits) {
    const num = Number(val);
    if (!Number.isFinite(num)) return 0;
    const factor = Math.pow(10, digits);
    return Math.round((num + Number.EPSILON) * factor) / factor;
  }

  function formatNum(val, digits = 1) {
    return roundTo(val, digits).toFixed(digits);
  }

  function clamp(val, min, max) {
    if (!Number.isFinite(val)) return min;
    return Math.min(max, Math.max(min, val));
  }

  function getGapWarningFlags(values) {
    const flags = new Array(values.length).fill(false);
    for (let i = 0; i < values.length - 1; i++) {
      if (Math.abs(values[i] - values[i + 1]) >= 20) {
        flags[i] = true;
        flags[i + 1] = true;
      }
    }
    return flags;
  }

  function getTabLabel(tab, index) {
    const year = (tab.schoolYear || '').trim();
    const subj = (tab.subjectName || '').trim();
    if (subj) {
      return year ? `${year} ${subj}` : subj;
    }
    return year ? `${year} 과목 ${index + 1}` : `과목 ${index + 1}`;
  }

  function getEffectiveExam2Data(state) {
    return state.exam2Pending ? state.exam1 : state.exam2;
  }

  function getEffectiveExam2Mode(state) {
    return state.exam2Pending ? state.exam1Mode : state.exam2Mode;
  }

  function getExamTotalPoints(examData) {
    let total = 0;
    EXAM_TYPES.forEach(({ key: typeKey }) => {
      DIFFICULTIES.forEach(({ key: diffKey }) => {
        total += Math.max(0, Number(examData[typeKey]?.[diffKey]?.points) || 0);
      });
    });
    return roundTo(total, 1);
  }

  function calcExamSummary(examData, mode) {
    let totalPoints = 0;
    const rawCuts = { A: 0, B: 0, C: 0, D: 0, E: 0 };

    EXAM_TYPES.forEach(({ key: typeKey }) => {
      DIFFICULTIES.forEach(({ key: diffKey }) => {
        const row = examData[typeKey][diffKey];
        const pts = Math.max(0, Number(row.points) || 0);
        totalPoints += pts;
        GRADES.forEach((g) => {
          const rate = mode === 'fixed'
            ? FIXED_RATES[g]
            : clamp(Number(row.rates[g]) || 0, 0, 100);
          rawCuts[g] += pts * (rate / 100);
        });
      });
    });

    const scaledCuts = {};
    GRADES.forEach((g) => {
      if (mode === 'fixed') {
        scaledCuts[g] = FIXED_RATES[g];
      } else {
        scaledCuts[g] = totalPoints > 0 ? (rawCuts[g] / totalPoints) * 100 : 0;
      }
    });

    return { totalPoints, rawCuts, scaledCuts };
  }

  function calcPerfScaled(perf) {
    const maxScore = Math.max(1, Number(perf.maxScore) || 100);
    const scaled = {};
    GRADES.forEach((g) => {
      const score = perf.mode === 'fixed'
        ? (maxScore * FIXED_RATES[g]) / 100
        : clamp(Number(perf.scores[g]) || 0, 0, maxScore);
      scaled[g] = (score / maxScore) * 100;
    });
    return scaled;
  }

  function getTotalRatio(state) {
    let sum = 0;
    if (state.exam1Enabled) sum += Number(state.exam1Ratio) || 0;
    if (state.exam2Enabled) sum += Number(state.exam2Ratio) || 0;
    for (let i = 0; i < state.perfCount; i++) {
      sum += Number(state.performances[i]?.ratio) || 0;
    }
    return roundTo(sum, 2);
  }

  // DOM References
  const elSubjectTabs = document.getElementById('subject-tabs');
  const elBtnAddTab = document.getElementById('btn-add-tab');

  const elSchoolYear = document.getElementById('school-year');
  const elSubjectName = document.getElementById('subject-name');
  const elRoundingMode = document.getElementById('rounding-mode');
  const elChkExam1 = document.getElementById('chk-exam1');
  const elChkExam2 = document.getElementById('chk-exam2');
  const elPerfCount = document.getElementById('perf-count');
  const elAssessmentConfigList = document.getElementById('assessment-config-list');
  const elRatioStatus = document.getElementById('ratio-status');

  const elSectionExam1 = document.getElementById('section-exam1');
  const elExam1Container = document.getElementById('exam1-table-container');
  const elBtnLoadExam1 = document.getElementById('btn-load-exam1');
  const elBtnResetExam1 = document.getElementById('btn-reset-exam1');
  const elBtnLockExam1 = document.getElementById('btn-lock-exam1');
  const elBadgeExam1Mode = document.getElementById('badge-exam1-mode');

  const elSectionExam2 = document.getElementById('section-exam2');
  const elExam2Container = document.getElementById('exam2-table-container');
  const elBtnLoadExam2 = document.getElementById('btn-load-exam2');
  const elBtnResetExam2 = document.getElementById('btn-reset-exam2');
  const elBtnLockExam2 = document.getElementById('btn-lock-exam2');
  const elBadgeExam2Mode = document.getElementById('badge-exam2-mode');
  const elChkExam2Pending = document.getElementById('chk-exam2-pending');
  const elBadgeExam2Pending = document.getElementById('badge-exam2-pending');

  const elSectionPerf = document.getElementById('section-perf');
  const elPerfInputsContainer = document.getElementById('perf-inputs-container');

  const elValidationAlerts = document.getElementById('validation-alerts');
  const elFinalGradesGrid = document.getElementById('final-grades-grid');
  const elBreakdownTbody = document.getElementById('breakdown-tbody');

  const elToast = document.getElementById('toast');
  let toastTimer = null;

  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elToast.classList.add('hidden');
    }, 2400);
  }

  function ensurePerformanceCount(state, count) {
    while (state.performances.length < count) {
      state.performances.push(createPerfItem(state.performances.length, 'fixed', 10, 100));
    }
  }

  // Render Tabs Bar
  function renderTabs() {
    elSubjectTabs.innerHTML = '';
    const activeId = getState().id;

    appState.tabs.forEach((tab, index) => {
      const btn = document.createElement('div');
      btn.className = `subject-tab${tab.id === activeId ? ' active' : ''}`;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', tab.id === activeId ? 'true' : 'false');
      btn.tabIndex = 0;

      const titleSpan = document.createElement('span');
      titleSpan.className = 'subject-tab-title';
      titleSpan.dataset.tabTitleId = tab.id;
      titleSpan.textContent = getTabLabel(tab, index);
      btn.appendChild(titleSpan);

      if (appState.tabs.length > 1) {
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'subject-tab-close';
        closeBtn.title = '과목 탭 닫기';
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const label = getTabLabel(tab, index);
          if (tab.subjectName.trim() && !confirm(`"${label}" 탭을 삭제하시겠습니까?`)) {
            return;
          }
          const removeIdx = appState.tabs.findIndex((t) => t.id === tab.id);
          appState.tabs.splice(removeIdx, 1);
          if (appState.activeTabId === tab.id) {
            const nextTab = appState.tabs[Math.min(removeIdx, appState.tabs.length - 1)];
            appState.activeTabId = nextTab.id;
          }
          saveState();
          renderAll();
        });
        btn.appendChild(closeBtn);
      }

      btn.addEventListener('click', () => {
        if (appState.activeTabId === tab.id) return;
        appState.activeTabId = tab.id;
        saveState();
        renderAll();
      });

      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          btn.click();
        }
      });

      elSubjectTabs.appendChild(btn);
    });
  }

  function syncActiveTabLabel() {
    const state = getState();
    const index = appState.tabs.findIndex((t) => t.id === state.id);
    const titleSpan = elSubjectTabs.querySelector(`[data-tab-title-id="${state.id}"]`);
    if (titleSpan) {
      titleSpan.textContent = getTabLabel(state, index);
    }
  }

  function createModeToggle(currentMode, onChange) {
    const modeToggle = document.createElement('div');
    modeToggle.className = 'segmented-toggle';

    const btnFixed = document.createElement('button');
    btnFixed.type = 'button';
    btnFixed.textContent = '고정';
    btnFixed.className = currentMode === 'fixed' ? 'active' : '';

    const btnEst = document.createElement('button');
    btnEst.type = 'button';
    btnEst.textContent = '추정';
    btnEst.className = currentMode === 'estimated' ? 'active is-est' : '';

    btnFixed.addEventListener('click', () => {
      if (currentMode === 'fixed') return;
      onChange('fixed');
    });

    btnEst.addEventListener('click', () => {
      if (currentMode === 'estimated') return;
      onChange('estimated');
    });

    modeToggle.append(btnFixed, btnEst);
    return modeToggle;
  }

  function buildExamConfigRow(state, examKey, label) {
    const isExam2 = examKey === 'exam2';
    const mode = isExam2 ? state.exam2Mode : state.exam1Mode;
    const ratio = isExam2 ? state.exam2Ratio : state.exam1Ratio;
    const totalPts = getExamTotalPoints(isExam2 ? getEffectiveExam2Data(state) : state.exam1);

    const row = document.createElement('div');
    row.className = 'perf-config-item';

    const nameLabel = document.createElement('div');
    nameLabel.className = 'assessment-name-label';
    nameLabel.textContent = label;

    const modeToggle = createModeToggle(mode, (newMode) => {
      if (isExam2) {
        state.exam2Mode = newMode;
        if (newMode === 'fixed') state.exam2Locked = false;
      } else {
        state.exam1Mode = newMode;
        if (newMode === 'fixed') state.exam1Locked = false;
      }
      saveState();
      renderConfig();
      renderExamTable('exam1');
      renderExamTable('exam2');
      renderResults();
    });

    const maxGroup = document.createElement('div');
    maxGroup.className = 'inline-input-group';
    maxGroup.innerHTML = '<span>만점</span>';
    const maxInput = document.createElement('input');
    maxInput.type = 'number';
    maxInput.value = totalPts;
    maxInput.readOnly = true;
    maxInput.title = '객관식·서술형 배점 합계로 자동 계산됩니다.';
    maxInput.dataset.examConfigMax = examKey;
    maxGroup.append(maxInput, document.createTextNode('점'));

    const ratioGroup = document.createElement('div');
    ratioGroup.className = 'inline-input-group';
    ratioGroup.innerHTML = '<span>비율</span>';
    const ratioInput = document.createElement('input');
    ratioInput.type = 'number';
    ratioInput.min = '0';
    ratioInput.max = '100';
    ratioInput.step = '1';
    ratioInput.value = ratio;
    ratioInput.addEventListener('input', (e) => {
      const val = clamp(Number(e.target.value) || 0, 0, 100);
      if (isExam2) {
        state.exam2Ratio = val;
      } else {
        state.exam1Ratio = val;
      }
      saveState();
      updateRatioBadge();
      renderResults();
    });
    ratioGroup.append(ratioInput, document.createTextNode('%'));

    row.append(nameLabel, modeToggle, maxGroup, ratioGroup);
    return row;
  }

  // Render Config Section
  function renderConfig() {
    const state = getState();
    elSchoolYear.value = state.schoolYear;
    elSubjectName.value = state.subjectName;
    elRoundingMode.value = String(state.roundingDigits);

    elChkExam1.checked = state.exam1Enabled;
    elChkExam2.checked = state.exam2Enabled;
    elPerfCount.value = String(state.perfCount);
    ensurePerformanceCount(state, state.perfCount);

    elAssessmentConfigList.innerHTML = '';

    if (state.exam1Enabled) {
      elAssessmentConfigList.appendChild(buildExamConfigRow(state, 'exam1', '1차 정기시험'));
    }

    if (state.exam2Enabled) {
      elAssessmentConfigList.appendChild(buildExamConfigRow(state, 'exam2', '2차 정기시험'));
    }

    for (let i = 0; i < state.perfCount; i++) {
      const perf = state.performances[i];
      const row = document.createElement('div');
      row.className = 'perf-config-item';

      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.value = perf.name;
      nameInput.placeholder = `수행평가 ${i + 1}`;
      nameInput.addEventListener('input', (e) => {
        perf.name = e.target.value || `수행평가 ${i + 1}`;
        saveState();
        updatePerfCardTitles();
        renderResults();
      });

      const modeToggle = createModeToggle(perf.mode, (newMode) => {
        perf.mode = newMode;
        if (newMode === 'fixed') perf.locked = false;
        perf.scores = computeFixedPerfScores(perf.maxScore);
        saveState();
        renderConfig();
        renderPerformances();
        renderResults();
      });

      const maxGroup = document.createElement('div');
      maxGroup.className = 'inline-input-group';
      maxGroup.innerHTML = '<span>만점</span>';
      const maxInput = document.createElement('input');
      maxInput.type = 'number';
      maxInput.min = '1';
      maxInput.max = '1000';
      maxInput.step = '1';
      maxInput.value = perf.maxScore;
      maxInput.addEventListener('input', (e) => {
        const val = Math.max(1, Number(e.target.value) || 1);
        perf.maxScore = val;
        if (perf.mode === 'fixed') {
          perf.scores = computeFixedPerfScores(val);
        }
        saveState();
        renderPerformances();
        renderResults();
      });
      maxGroup.append(maxInput, document.createTextNode('점'));

      const ratioGroup = document.createElement('div');
      ratioGroup.className = 'inline-input-group';
      ratioGroup.innerHTML = '<span>비율</span>';
      const ratioInput = document.createElement('input');
      ratioInput.type = 'number';
      ratioInput.min = '0';
      ratioInput.max = '100';
      ratioInput.step = '1';
      ratioInput.value = perf.ratio;
      ratioInput.addEventListener('input', (e) => {
        perf.ratio = clamp(Number(e.target.value) || 0, 0, 100);
        saveState();
        updateRatioBadge();
        renderResults();
      });
      ratioGroup.append(ratioInput, document.createTextNode('%'));

      row.append(nameInput, modeToggle, maxGroup, ratioGroup);
      elAssessmentConfigList.appendChild(row);
    }

    updateRatioBadge();
  }

  function updatePerfCardTitles() {
    const state = getState();
    const cards = elPerfInputsContainer.querySelectorAll('[data-perf-title]');
    cards.forEach((el) => {
      const idx = Number(el.dataset.perfIndex);
      if (state.performances[idx]) {
        el.textContent = state.performances[idx].name;
      }
    });
  }

  function updateRatioBadge() {
    const state = getState();
    const total = getTotalRatio(state);
    const isValid = Math.abs(total - 100) < 0.01;
    elRatioStatus.innerHTML = `반영비율 합계: <strong>${total}%</strong>${isValid ? '' : ' (100% 필요)'}`;
    elRatioStatus.classList.toggle('is-invalid', !isValid);
  }

  function syncExamConfigMaxDisplay(examKey) {
    const state = getState();
    const input = document.querySelector(`[data-exam-config-max="${examKey}"]`);
    if (!input) return;
    const data = examKey === 'exam2' ? getEffectiveExam2Data(state) : state[examKey];
    input.value = getExamTotalPoints(data);
  }

  // Render Exam Table (1차 or 2차)
  function renderExamTable(examKey) {
    const state = getState();
    const isExam2 = examKey === 'exam2';
    const isEnabled = isExam2 ? state.exam2Enabled : state.exam1Enabled;
    const section = isExam2 ? elSectionExam2 : elSectionExam1;
    const container = isExam2 ? elExam2Container : elExam1Container;

    section.classList.toggle('hidden', !isEnabled);
    if (!isEnabled) return;

    const isPending = isExam2 && state.exam2Pending;
    const data = isPending ? state.exam1 : state[examKey];
    const mode = isPending ? state.exam1Mode : (isExam2 ? state.exam2Mode : state.exam1Mode);
    const isFixed = mode === 'fixed';
    const isLocked = !isPending && !isFixed && (isExam2 ? !!state.exam2Locked : !!state.exam1Locked);

    const modeBadge = isExam2 ? elBadgeExam2Mode : elBadgeExam1Mode;
    modeBadge.className = `mode-badge ${isFixed ? 'is-fixed' : 'is-est'}`;
    if (isFixed) {
      modeBadge.textContent = '고정 (90/80/70/60/40 자동)';
    } else if (isLocked) {
      modeBadge.textContent = '추정 · 확정됨';
    } else {
      modeBadge.textContent = '추정';
    }

    const btnLoad = isExam2 ? elBtnLoadExam2 : elBtnLoadExam1;
    const btnReset = isExam2 ? elBtnResetExam2 : elBtnResetExam1;
    const btnLock = isExam2 ? elBtnLockExam2 : elBtnLockExam1;

    btnLoad.disabled = isPending || isLocked;
    btnReset.disabled = isPending || isLocked;
    btnLock.classList.toggle('hidden', isPending || isFixed);
    btnLock.classList.toggle('is-locked', isLocked);
    btnLock.textContent = isLocked ? '확정됨' : '확정';

    if (isExam2) {
      elChkExam2Pending.disabled = isLocked;
      elBadgeExam2Pending.classList.toggle('hidden', !isPending);
      section.classList.toggle('exam-pending-state', isPending);
    }

    const table = document.createElement('table');
    table.className = 'cut-table';

    const thead = document.createElement('thead');
    thead.innerHTML = `
      <tr>
        <th class="col-type">구분</th>
        <th class="col-diff">난이도</th>
        <th class="col-points">배점 합</th>
        ${GRADES.map((g) => `<th>${g} <span class="unit-hint">예상정답률(%)</span></th>`).join('')}
      </tr>
    `;
    table.appendChild(thead);

    const tbody = document.createElement('tbody');

    EXAM_TYPES.forEach(({ key: typeKey, label: typeLabel }, typeIdx) => {
      DIFFICULTIES.forEach(({ key: diffKey, label: diffLabel }, diffIdx) => {
        const rowData = data[typeKey][diffKey];
        const tr = document.createElement('tr');
        if (typeIdx > 0 && diffIdx === 0) {
          tr.className = 'group-start';
        }

        if (diffIdx === 0) {
          const tdType = document.createElement('td');
          tdType.className = 'type-cell';
          tdType.rowSpan = DIFFICULTIES.length;
          tdType.textContent = typeLabel;
          tr.appendChild(tdType);
        }

        const tdDiff = document.createElement('td');
        tdDiff.className = 'diff-cell';
        tdDiff.textContent = diffLabel;
        tr.appendChild(tdDiff);

        const tdPoints = document.createElement('td');
        const inputPts = document.createElement('input');
        inputPts.type = 'number';
        inputPts.min = '0';
        inputPts.max = '500';
        inputPts.step = '0.5';
        inputPts.value = rowData.points;
        inputPts.disabled = isPending;
        inputPts.readOnly = isLocked && !isPending;
        inputPts.dataset.navGroup = `${examKey}-points`;
        if (!isLocked && !isPending) {
          inputPts.addEventListener('input', (e) => {
            const cur = getState();
            cur[examKey][typeKey][diffKey].points = Math.max(0, Number(e.target.value) || 0);
            saveState();
            updateExamSummaryCells(examKey);
            syncExamConfigMaxDisplay(examKey);
            if (examKey === 'exam1' && cur.exam2Enabled && cur.exam2Pending) {
              renderExamTable('exam2');
              syncExamConfigMaxDisplay('exam2');
            }
            renderResults();
          });
        }
        tdPoints.appendChild(inputPts);
        tr.appendChild(tdPoints);

        const rateInputs = [];
        const updateRowGapWarnings = () => {
          if (isPending || isFixed) {
            rateInputs.forEach((inp) => inp.classList.remove('is-gap-warning'));
            return;
          }
          const vals = rateInputs.map((inp) => Number(inp.value) || 0);
          const flags = getGapWarningFlags(vals);
          rateInputs.forEach((inp, idx) => {
            inp.classList.toggle('is-gap-warning', flags[idx]);
          });
        };

        GRADES.forEach((g) => {
          const tdRate = document.createElement('td');
          const inputRate = document.createElement('input');
          inputRate.type = 'number';
          inputRate.min = '0';
          inputRate.max = '100';
          inputRate.step = '1';
          inputRate.value = isFixed ? FIXED_RATES[g] : rowData.rates[g];
          inputRate.disabled = isPending;
          inputRate.readOnly = (isFixed || isLocked) && !isPending;
          inputRate.dataset.navGroup = `${examKey}-rates`;
          rateInputs.push(inputRate);

          if (!isFixed && !isLocked && !isPending) {
            inputRate.addEventListener('input', (e) => {
              const cur = getState();
              cur[examKey][typeKey][diffKey].rates[g] = clamp(Number(e.target.value) || 0, 0, 100);
              saveState();
              updateRowGapWarnings();
              updateExamSummaryCells(examKey);
              if (examKey === 'exam1' && cur.exam2Enabled && cur.exam2Pending) {
                renderExamTable('exam2');
              }
              renderResults();
            });
          }
          tdRate.appendChild(inputRate);
          tr.appendChild(tdRate);
        });

        updateRowGapWarnings();

        tbody.appendChild(tr);
      });
    });

    const trSum = document.createElement('tr');
    trSum.className = 'summary-row';
    trSum.innerHTML = `
      <td colspan="2">합계</td>
      <td data-summary="${examKey}-total-pts"></td>
      ${GRADES.map((g) => `<td data-summary="${examKey}-raw-${g}"></td>`).join('')}
    `;
    tbody.appendChild(trSum);

    const trScaled = document.createElement('tr');
    trScaled.className = 'scaled-row';
    trScaled.innerHTML = `
      <td colspan="3">100점 환산 분할점수</td>
      ${GRADES.map((g) => `<td data-summary="${examKey}-scaled-${g}"></td>`).join('')}
    `;
    tbody.appendChild(trScaled);

    table.appendChild(tbody);
    container.innerHTML = '';
    const scrollWrap = document.createElement('div');
    scrollWrap.className = 'table-scroll';
    scrollWrap.appendChild(table);
    container.appendChild(scrollWrap);

    updateExamSummaryCells(examKey);
  }

  function updateExamSummaryCells(examKey) {
    const state = getState();
    const isPending = examKey === 'exam2' && state.exam2Pending;
    const data = isPending ? state.exam1 : state[examKey];
    const mode = isPending ? state.exam1Mode : (examKey === 'exam2' ? state.exam2Mode : state.exam1Mode);
    const summary = calcExamSummary(data, mode);

    const elTotalPts = document.querySelector(`[data-summary="${examKey}-total-pts"]`);
    if (elTotalPts) {
      elTotalPts.textContent = `${roundTo(summary.totalPoints, 1)}점`;
    }

    GRADES.forEach((g) => {
      const elRaw = document.querySelector(`[data-summary="${examKey}-raw-${g}"]`);
      const elScaled = document.querySelector(`[data-summary="${examKey}-scaled-${g}"]`);
      if (elRaw) elRaw.textContent = `${formatNum(summary.rawCuts[g], 1)}점`;
      if (elScaled) elScaled.textContent = `${formatNum(summary.scaledCuts[g], 1)}`;
    });
  }

  // Render Performance Assessments
  function renderPerformances() {
    const state = getState();
    elSectionPerf.classList.toggle('hidden', state.perfCount === 0);
    if (state.perfCount === 0) {
      elPerfInputsContainer.innerHTML = '';
      return;
    }

    elPerfInputsContainer.innerHTML = '';

    const tableScroll = document.createElement('div');
    tableScroll.className = 'table-scroll';

    const table = document.createElement('table');
    table.className = 'cut-table perf-table';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');

    const thInfo = document.createElement('th');
    thInfo.className = 'perf-col-info';
    thInfo.textContent = '수행평가';
    headRow.appendChild(thInfo);

    GRADES.forEach((g) => {
      const th = document.createElement('th');
      th.innerHTML = `${g}<span class="unit-hint">(${FIXED_RATES[g]}% 기준)</span>`;
      headRow.appendChild(th);
    });

    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');

    for (let i = 0; i < state.perfCount; i++) {
      const perf = state.performances[i];
      const isFixed = perf.mode === 'fixed';
      const isLocked = !isFixed && !!perf.locked;

      const tr = document.createElement('tr');

      const infoTd = document.createElement('td');
      infoTd.className = 'perf-info-cell';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'perf-row-title';

      const titleSpan = document.createElement('span');
      titleSpan.textContent = perf.name;
      titleSpan.dataset.perfTitle = 'true';
      titleSpan.dataset.perfIndex = String(i);

      const badge = document.createElement('span');
      badge.className = `mode-badge ${isFixed ? 'is-fixed' : 'is-est'}`;
      if (isFixed) {
        badge.textContent = '고정 (자동 입력)';
      } else if (isLocked) {
        badge.textContent = '추정 · 확정됨';
      } else {
        badge.textContent = '추정';
      }

      titleWrap.append(titleSpan, badge);
      infoTd.appendChild(titleWrap);

      const metaDiv = document.createElement('div');
      metaDiv.className = 'perf-row-meta';
      metaDiv.textContent = `만점 ${perf.maxScore}점 · 반영비율 ${perf.ratio}%`;
      infoTd.appendChild(metaDiv);

      if (!isFixed) {
        const perfActions = document.createElement('div');
        perfActions.className = 'perf-row-actions';

        const btnResetPerf = document.createElement('button');
        btnResetPerf.type = 'button';
        btnResetPerf.className = 'btn btn-sm btn-secondary';
        btnResetPerf.textContent = '고정값으로 초기화';
        btnResetPerf.disabled = isLocked;
        btnResetPerf.addEventListener('click', () => {
          if (perf.locked) return;
          perf.scores = computeFixedPerfScores(perf.maxScore);
          saveState();
          renderPerformances();
          renderResults();
          showToast(`${perf.name} 값을 고정 기준으로 초기화했습니다.`);
        });

        const btnLockPerf = document.createElement('button');
        btnLockPerf.type = 'button';
        btnLockPerf.className = `btn btn-sm btn-lock${isLocked ? ' is-locked' : ''}`;
        btnLockPerf.textContent = isLocked ? '확정됨' : '확정';
        btnLockPerf.addEventListener('click', () => {
          perf.locked = !perf.locked;
          saveState();
          renderPerformances();
          showToast(
            perf.locked
              ? `${perf.name} 추정 분할점수를 확정했습니다.`
              : `${perf.name} 확정을 해제했습니다.`
          );
        });

        perfActions.append(btnResetPerf, btnLockPerf);
        infoTd.appendChild(perfActions);
      }

      tr.appendChild(infoTd);

      const perfInputs = [];
      const updatePerfGapWarnings = () => {
        if (isFixed) {
          perfInputs.forEach((inp) => inp.classList.remove('is-gap-warning'));
          return;
        }
        const maxScore = Math.max(1, Number(perf.maxScore) || 100);
        const pctVals = perfInputs.map((inp) => ((Number(inp.value) || 0) / maxScore) * 100);
        const flags = getGapWarningFlags(pctVals);
        perfInputs.forEach((inp, idx) => {
          inp.classList.toggle('is-gap-warning', flags[idx]);
        });
      };

      GRADES.forEach((g) => {
        const td = document.createElement('td');
        td.className = 'perf-grade-cell';

        const input = document.createElement('input');
        input.type = 'number';
        input.min = '0';
        input.max = String(perf.maxScore);
        input.step = '0.1';
        input.dataset.navGroup = 'perf';
        input.readOnly = isFixed || isLocked;
        input.value = isFixed
          ? roundTo((perf.maxScore * FIXED_RATES[g]) / 100, 2)
          : perf.scores[g];
        perfInputs.push(input);

        const sub = document.createElement('span');
        sub.className = 'scaled-sub';
        const updateSub = (val) => {
          const pct = perf.maxScore > 0 ? (val / perf.maxScore) * 100 : 0;
          sub.textContent = `100점 환산 ${formatNum(pct, 1)}`;
        };
        updateSub(Number(input.value) || 0);

        if (!isFixed && !isLocked) {
          input.addEventListener('input', (e) => {
            const val = clamp(Number(e.target.value) || 0, 0, perf.maxScore);
            perf.scores[g] = val;
            updateSub(val);
            updatePerfGapWarnings();
            saveState();
            renderResults();
          });
        }

        td.append(input, sub);
        tr.appendChild(td);
      });

      updatePerfGapWarnings();
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    tableScroll.appendChild(table);
    elPerfInputsContainer.appendChild(tableScroll);
  }

  // Render Final Semester Results
  function renderResults() {
    const state = getState();
    const digits = state.roundingDigits;
    const rows = [];

    if (state.exam1Enabled) {
      const s1 = calcExamSummary(state.exam1, state.exam1Mode);
      rows.push({
        label: `1차 정기 (${state.exam1Mode === 'fixed' ? '고정' : '추정'})`,
        ratio: Number(state.exam1Ratio) || 0,
        scaled: s1.scaledCuts,
        isPending: false,
      });
    }

    if (state.exam2Enabled) {
      const e2Mode = getEffectiveExam2Mode(state);
      const s2 = calcExamSummary(getEffectiveExam2Data(state), e2Mode);
      rows.push({
        label: state.exam2Pending
          ? '2차 정기 (미실시·1차적용)'
          : `2차 정기 (${e2Mode === 'fixed' ? '고정' : '추정'})`,
        ratio: Number(state.exam2Ratio) || 0,
        scaled: s2.scaledCuts,
        isPending: state.exam2Pending,
      });
    }

    for (let i = 0; i < state.perfCount; i++) {
      const perf = state.performances[i];
      rows.push({
        label: `${perf.name} (${perf.mode === 'fixed' ? '고정' : '추정'})`,
        ratio: Number(perf.ratio) || 0,
        scaled: calcPerfScaled(perf),
        isPending: false,
      });
    }

    const finalRaw = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    rows.forEach((r) => {
      GRADES.forEach((g) => {
        finalRaw[g] += r.scaled[g] * (r.ratio / 100);
      });
    });

    const finalRounded = {};
    GRADES.forEach((g) => {
      finalRounded[g] = roundTo(finalRaw[g], digits);
    });

    // Validation Alerts
    const alerts = [];
    const totalRatio = getTotalRatio(state);
    if (Math.abs(totalRatio - 100) >= 0.01) {
      alerts.push({
        type: 'warning',
        text: `현재 반영비율 합계가 ${totalRatio}%입니다. 정확한 학기말 산출을 위해 100%로 맞춰주세요.`,
      });
    }

    for (let i = 0; i < GRADES.length - 1; i++) {
      const upper = GRADES[i];
      const lower = GRADES[i + 1];
      if (finalRounded[upper] <= finalRounded[lower]) {
        alerts.push({
          type: 'danger',
          text: `성취수준 역전/중복 주의: ${upper}(${finalRounded[upper].toFixed(digits)}) ≤ ${lower}(${finalRounded[lower].toFixed(digits)})`,
        });
      }
    }

    elValidationAlerts.innerHTML = '';
    alerts.forEach((a) => {
      const div = document.createElement('div');
      div.className = `alert-item is-${a.type}`;
      div.textContent = a.text;
      elValidationAlerts.appendChild(div);
    });

    // Final Grade Tiles
    elFinalGradesGrid.innerHTML = '';
    const hasEstimated =
      (state.exam1Enabled && state.exam1Mode === 'estimated') ||
      (state.exam2Enabled && getEffectiveExam2Mode(state) === 'estimated') ||
      state.performances.slice(0, state.perfCount).some((p) => p.mode === 'estimated');
    const finalGapFlags = hasEstimated
      ? getGapWarningFlags(GRADES.map((g) => finalRounded[g]))
      : new Array(GRADES.length).fill(false);
    GRADES.forEach((g, idx) => {
      const tile = document.createElement('div');
      tile.className = `final-grade-tile grade-${g}${finalGapFlags[idx] ? ' is-gap-warning' : ''}`;
      tile.innerHTML = `
        <div class="final-grade-label">${g}</div>
        <div class="final-grade-score">${finalRounded[g].toFixed(digits)}</div>
      `;
      elFinalGradesGrid.appendChild(tile);
    });

    // Breakdown Table
    elBreakdownTbody.innerHTML = '';
    rows.forEach((r) => {
      const tr = document.createElement('tr');
      if (r.isPending) tr.className = 'is-pending-row';
      tr.innerHTML = `
        <td>${escapeHtml(r.label)}</td>
        <td>${r.ratio}%</td>
        ${GRADES.map((g) => `<td>${formatNum(r.scaled[g], 1)}</td>`).join('')}
      `;
      elBreakdownTbody.appendChild(tr);
    });

    const trTotal = document.createElement('tr');
    trTotal.className = 'total-row';
    trTotal.innerHTML = `
      <td>학기말 최종</td>
      <td>${totalRatio}%</td>
      ${GRADES.map((g) => `<td>${finalRounded[g].toFixed(digits)}</td>`).join('')}
    `;
    elBreakdownTbody.appendChild(trTotal);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderAll() {
    renderTabs();
    renderConfig();
    renderExamTable('exam1');
    renderExamTable('exam2');
    renderPerformances();
    renderResults();
  }

  // Event Bindings
  elBtnAddTab.addEventListener('click', () => {
    const current = getState();
    const newTab = createDefaultTabState(current.schoolYear || '2026학년도');
    appState.tabs.push(newTab);
    appState.activeTabId = newTab.id;
    saveState();
    renderAll();
    elSubjectName.focus();
  });

  elSchoolYear.addEventListener('input', (e) => {
    const state = getState();
    state.schoolYear = e.target.value;
    saveState();
    syncActiveTabLabel();
  });

  elSubjectName.addEventListener('input', (e) => {
    const state = getState();
    state.subjectName = e.target.value;
    saveState();
    syncActiveTabLabel();
  });

  elRoundingMode.addEventListener('change', (e) => {
    const state = getState();
    state.roundingDigits = Number(e.target.value);
    saveState();
    renderResults();
  });

  elChkExam1.addEventListener('change', (e) => {
    const state = getState();
    state.exam1Enabled = e.target.checked;
    saveState();
    renderConfig();
    renderExamTable('exam1');
    renderResults();
  });

  elChkExam2.addEventListener('change', (e) => {
    const state = getState();
    state.exam2Enabled = e.target.checked;
    saveState();
    renderConfig();
    renderExamTable('exam2');
    renderResults();
  });

  elPerfCount.addEventListener('change', (e) => {
    const state = getState();
    state.perfCount = clamp(Number(e.target.value) || 0, 0, 6);
    ensurePerformanceCount(state, state.perfCount);
    saveState();
    renderConfig();
    renderPerformances();
    renderResults();
  });

  elBtnResetExam1.addEventListener('click', () => {
    const state = getState();
    if (state.exam1Locked) return;
    state.exam1 = createDefaultExamData();
    saveState();
    renderExamTable('exam1');
    syncExamConfigMaxDisplay('exam1');
    if (state.exam2Enabled && state.exam2Pending) {
      renderExamTable('exam2');
      syncExamConfigMaxDisplay('exam2');
    }
    renderResults();
    showToast('1차 정기시험을 기본값으로 초기화했습니다.');
  });

  elBtnResetExam2.addEventListener('click', () => {
    const state = getState();
    if (state.exam2Pending || state.exam2Locked) return;
    state.exam2 = createDefaultExamData();
    saveState();
    renderExamTable('exam2');
    syncExamConfigMaxDisplay('exam2');
    renderResults();
    showToast('2차 정기시험을 기본값으로 초기화했습니다.');
  });

  elBtnLockExam1.addEventListener('click', () => {
    const state = getState();
    if (state.exam1Mode !== 'estimated') return;
    state.exam1Locked = !state.exam1Locked;
    saveState();
    renderExamTable('exam1');
    showToast(
      state.exam1Locked
        ? '1차 정기시험 추정 분할점수를 확정했습니다.'
        : '1차 정기시험 확정을 해제했습니다.'
    );
  });

  elBtnLockExam2.addEventListener('click', () => {
    const state = getState();
    if (state.exam2Pending || state.exam2Mode !== 'estimated') return;
    state.exam2Locked = !state.exam2Locked;
    saveState();
    renderExamTable('exam2');
    showToast(
      state.exam2Locked
        ? '2차 정기시험 추정 분할점수를 확정했습니다.'
        : '2차 정기시험 확정을 해제했습니다.'
    );
  });

  elChkExam2Pending.addEventListener('click', () => {
    const state = getState();
    if (state.exam2Locked) return;
    state.exam2Pending = false;
    state.exam2 = JSON.parse(JSON.stringify(state.exam1));
    state.exam2Mode = state.exam1Mode;
    saveState();
    renderConfig();
    renderExamTable('exam2');
    syncExamConfigMaxDisplay('exam2');
    renderResults();
    showToast('1차 정기시험에 입력된 값을 불러왔습니다.');
  });

  document.getElementById('btn-reset-all').addEventListener('click', () => {
    if (!confirm('모든 과목 탭과 입력값을 초기 상태로 되돌리시겠습니까?')) return;
    appState = createDefaultAppState();
    saveState();
    renderAll();
    showToast('전체 설정을 초기화했습니다.');
  });

  // =========================================================================
  // Excel Export & Import (xlsx-js-style)
  // =========================================================================
  const BACKUP_SHEET_NAME = '_백업데이터';

  function ensureXlsxLoaded() {
    if (typeof window.XLSX === 'undefined') {
      showToast('엑셀 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해주세요.');
      return false;
    }
    return true;
  }

  function sanitizeSheetName(rawName, usedNames) {
    let base = String(rawName || '과목')
      .replace(/[\\/?*[\]:]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || '과목';
    if (base === BACKUP_SHEET_NAME) base = '과목_1';
    let candidate = base.slice(0, 31);
    let suffix = 2;
    while (usedNames.has(candidate)) {
      const tag = ` (${suffix})`;
      candidate = `${base.slice(0, 31 - tag.length)}${tag}`;
      suffix++;
    }
    usedNames.add(candidate);
    return candidate;
  }

  function createBorder(color = 'CBD5E1', style = 'thin') {
    const side = { style, color: { rgb: color } };
    return { top: side, bottom: side, left: side, right: side };
  }

  function styleRange(ws, r1, c1, r2, c2, styleObj) {
    const XLSX = window.XLSX;
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (!ws[addr]) ws[addr] = { t: 's', v: '' };
        ws[addr].s = {
          ...(ws[addr].s || {}),
          ...styleObj,
          font: { name: '맑은 고딕', ...(styleObj.font || {}) },
        };
      }
    }
  }

  function getRoundingLabel(digits) {
    if (digits === 0) return '정수 반올림';
    if (digits === 2) return '소수 둘째 자리 반올림';
    return '소수 첫째 자리 반올림';
  }

  function buildStyledTabSheet(tab, tabIdx) {
    const XLSX = window.XLSX;
    const title = getTabLabel(tab, tabIdx);
    const digits = tab.roundingDigits;
    const totalRatio = getTotalRatio(tab);
    const todayStr = new Date().toISOString().slice(0, 10);

    const aoa = [];
    const merges = [];
    const rowHeights = [];
    const pendingStyleOps = [];

    const pushRow = (arr, height = 22) => {
      const rIdx = aoa.length;
      const padded = [...arr];
      while (padded.length < 8) padded.push('');
      aoa.push(padded);
      rowHeights[rIdx] = { hpt: height };
      return rIdx;
    };

    const thinBorder = createBorder('CBD5E1', 'thin');
    const strongBorder = createBorder('94A3B8', 'medium');

    // 1. Title & Meta
    const rTitle = pushRow([`[${title}] 성취평가제 분할점수 산출표`], 34);
    merges.push({ s: { r: rTitle, c: 0 }, e: { r: rTitle, c: 7 } });
    pendingStyleOps.push((ws) =>
      styleRange(ws, rTitle, 0, rTitle, 7, {
        font: { sz: 15, bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '1E3A8A' } },
        alignment: { horizontal: 'center', vertical: 'center' },
      })
    );

    const rMeta = pushRow(
      [`산출일: ${todayStr}   |   소수점 처리: ${getRoundingLabel(digits)}   |   반영비율 합계: ${totalRatio}%`],
      22
    );
    merges.push({ s: { r: rMeta, c: 0 }, e: { r: rMeta, c: 7 } });
    pendingStyleOps.push((ws) =>
      styleRange(ws, rMeta, 0, rMeta, 7, {
        font: { sz: 10, color: { rgb: '475569' } },
        fill: { fgColor: { rgb: 'F1F5F9' } },
        alignment: { horizontal: 'center', vertical: 'center' },
        border: thinBorder,
      })
    );

    pushRow([], 10);

    // 2. Final Semester Summary Section
    const rSumTitle = pushRow(['1. 최종 학기말 분할점수 요약 (100점 만점 기준)'], 25);
    merges.push({ s: { r: rSumTitle, c: 0 }, e: { r: rSumTitle, c: 7 } });
    pendingStyleOps.push((ws) =>
      styleRange(ws, rSumTitle, 0, rSumTitle, 7, {
        font: { sz: 11.5, bold: true, color: { rgb: '1E3A8A' } },
        fill: { fgColor: { rgb: 'EFF6FF' } },
        alignment: { horizontal: 'left', vertical: 'center' },
        border: thinBorder,
      })
    );

    const rSumHeader = pushRow(['평가 영역', '방식', '반영비율(%)', 'A', 'B', 'C', 'D', 'E'], 24);
    pendingStyleOps.push((ws) =>
      styleRange(ws, rSumHeader, 0, rSumHeader, 7, {
        font: { sz: 10.5, bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '2563EB' } },
        alignment: { horizontal: 'center', vertical: 'center' },
        border: thinBorder,
      })
    );

    const breakdownRows = [];
    if (tab.exam1Enabled) {
      const s1 = calcExamSummary(tab.exam1, tab.exam1Mode);
      breakdownRows.push({
        name: '1차 정기시험',
        modeLabel: tab.exam1Mode === 'fixed' ? '고정' : '추정',
        ratio: Number(tab.exam1Ratio) || 0,
        scaled: s1.scaledCuts,
        isPending: false,
      });
    }
    if (tab.exam2Enabled) {
      const e2Mode = getEffectiveExam2Mode(tab);
      const s2 = calcExamSummary(getEffectiveExam2Data(tab), e2Mode);
      breakdownRows.push({
        name: tab.exam2Pending ? '2차 정기시험 (미실시·1차적용)' : '2차 정기시험',
        modeLabel: e2Mode === 'fixed' ? '고정' : '추정',
        ratio: Number(tab.exam2Ratio) || 0,
        scaled: s2.scaledCuts,
        isPending: tab.exam2Pending,
      });
    }
    for (let i = 0; i < tab.perfCount; i++) {
      const perf = tab.performances[i];
      breakdownRows.push({
        name: perf.name,
        modeLabel: perf.mode === 'fixed' ? '고정' : '추정',
        ratio: Number(perf.ratio) || 0,
        scaled: calcPerfScaled(perf),
        isPending: false,
      });
    }

    const finalRaw = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    breakdownRows.forEach((br) => {
      GRADES.forEach((g) => {
        finalRaw[g] += br.scaled[g] * (br.ratio / 100);
      });
      const rRow = pushRow(
        [
          br.name,
          br.modeLabel,
          br.ratio,
          ...GRADES.map((g) => roundTo(br.scaled[g], 1)),
        ],
        21
      );
      pendingStyleOps.push((ws) => {
        styleRange(ws, rRow, 0, rRow, 2, {
          font: { sz: 10, color: { rgb: br.isPending ? '9CA3AF' : '0F172A' } },
          fill: { fgColor: { rgb: br.isPending ? 'F3F4F6' : 'FFFFFF' } },
          alignment: { horizontal: 'center', vertical: 'center' },
          border: thinBorder,
        });
        styleRange(ws, rRow, 3, rRow, 7, {
          font: { sz: 10, color: { rgb: br.isPending ? '9CA3AF' : '0F172A' } },
          fill: { fgColor: { rgb: br.isPending ? 'F3F4F6' : 'FFFFFF' } },
          alignment: { horizontal: 'right', vertical: 'center' },
          numFmt: '0.0',
          border: thinBorder,
        });
      });
    });

    const numFmtFinal = digits === 0 ? '0' : digits === 2 ? '0.00' : '0.0';
    const rFinal = pushRow(
      [
        '최종 학기말 분할점수',
        '-',
        totalRatio,
        ...GRADES.map((g) => roundTo(finalRaw[g], digits)),
      ],
      26
    );
    pendingStyleOps.push((ws) => {
      styleRange(ws, rFinal, 0, rFinal, 2, {
        font: { sz: 11, bold: true, color: { rgb: '1E3A8A' } },
        fill: { fgColor: { rgb: 'DBEAFE' } },
        alignment: { horizontal: 'center', vertical: 'center' },
        border: strongBorder,
      });
      styleRange(ws, rFinal, 3, rFinal, 7, {
        font: { sz: 11.5, bold: true, color: { rgb: '1E3A8A' } },
        fill: { fgColor: { rgb: 'DBEAFE' } },
        alignment: { horizontal: 'right', vertical: 'center' },
        numFmt: numFmtFinal,
        border: strongBorder,
      });
    });

    // Helper for Regular Exam Section
    const appendExamSection = (sectionNum, titleText, examData, mode, ratio, isPending) => {
      pushRow([], 10);
      const isFixed = mode === 'fixed';
      const summary = calcExamSummary(examData, mode);
      const modeText = isFixed ? '고정 (90/80/70/60/40 자동)' : '추정';
      const pendingNote = isPending ? ' · [미실시: 1차와 동일 적용]' : '';

      const rSec = pushRow(
        [`${sectionNum}. ${titleText} (${modeText} · 반영비율 ${ratio}% · 총 배점 ${roundTo(summary.totalPoints, 1)}점${pendingNote})`],
        25
      );
      merges.push({ s: { r: rSec, c: 0 }, e: { r: rSec, c: 7 } });
      pendingStyleOps.push((ws) =>
        styleRange(ws, rSec, 0, rSec, 7, {
          font: { sz: 11, bold: true, color: { rgb: isPending ? '6B7280' : '0F172A' } },
          fill: { fgColor: { rgb: isPending ? 'F3F4F6' : 'F1F5F9' } },
          alignment: { horizontal: 'left', vertical: 'center' },
          border: thinBorder,
        })
      );

      const rHdr = pushRow(['구분', '난이도', '배점 합', 'A(%)', 'B(%)', 'C(%)', 'D(%)', 'E(%)'], 23);
      pendingStyleOps.push((ws) =>
        styleRange(ws, rHdr, 0, rHdr, 7, {
          font: { sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
          fill: { fgColor: { rgb: isPending ? '9CA3AF' : '334155' } },
          alignment: { horizontal: 'center', vertical: 'center' },
          border: thinBorder,
        })
      );

      EXAM_TYPES.forEach(({ key: typeKey, label: typeLabel }) => {
        const startR = aoa.length;
        DIFFICULTIES.forEach(({ key: diffKey, label: diffLabel }) => {
          const rowData = examData[typeKey][diffKey];
          const rRow = pushRow(
            [
              typeLabel,
              diffLabel,
              Number(rowData.points) || 0,
              ...GRADES.map((g) => (isFixed ? FIXED_RATES[g] : Number(rowData.rates[g]) || 0)),
            ],
            20
          );
          pendingStyleOps.push((ws) => {
            styleRange(ws, rRow, 0, rRow, 1, {
              font: { sz: 10, bold: true, color: { rgb: isPending ? '9CA3AF' : '334155' } },
              fill: { fgColor: { rgb: isPending ? 'F3F4F6' : 'F8FAFC' } },
              alignment: { horizontal: 'center', vertical: 'center' },
              border: thinBorder,
            });
            styleRange(ws, rRow, 2, rRow, 7, {
              font: { sz: 10, color: { rgb: isPending ? '9CA3AF' : '0F172A' } },
              fill: { fgColor: { rgb: isPending ? 'F3F4F6' : 'FFFFFF' } },
              alignment: { horizontal: 'right', vertical: 'center' },
              numFmt: '0.#',
              border: thinBorder,
            });
          });
        });
        merges.push({ s: { r: startR, c: 0 }, e: { r: startR + DIFFICULTIES.length - 1, c: 0 } });
      });

      const rRaw = pushRow(
        ['합계 (원점수)', '', roundTo(summary.totalPoints, 1), ...GRADES.map((g) => roundTo(summary.rawCuts[g], 1))],
        22
      );
      merges.push({ s: { r: rRaw, c: 0 }, e: { r: rRaw, c: 1 } });
      pendingStyleOps.push((ws) => {
        styleRange(ws, rRaw, 0, rRaw, 1, {
          font: { sz: 10, bold: true, color: { rgb: isPending ? '9CA3AF' : '0F172A' } },
          fill: { fgColor: { rgb: isPending ? 'F3F4F6' : 'F8FAFC' } },
          alignment: { horizontal: 'center', vertical: 'center' },
          border: thinBorder,
        });
        styleRange(ws, rRaw, 2, rRaw, 7, {
          font: { sz: 10, bold: true, color: { rgb: isPending ? '9CA3AF' : '0F172A' } },
          fill: { fgColor: { rgb: isPending ? 'F3F4F6' : 'F8FAFC' } },
          alignment: { horizontal: 'right', vertical: 'center' },
          numFmt: '0.0',
          border: thinBorder,
        });
      });

      const rScaled = pushRow(
        ['100점 환산 분할점수', '', '', ...GRADES.map((g) => roundTo(summary.scaledCuts[g], 1))],
        23
      );
      merges.push({ s: { r: rScaled, c: 0 }, e: { r: rScaled, c: 2 } });
      pendingStyleOps.push((ws) => {
        styleRange(ws, rScaled, 0, rScaled, 2, {
          font: { sz: 10.5, bold: true, color: { rgb: isPending ? '9CA3AF' : '1D4ED8' } },
          fill: { fgColor: { rgb: isPending ? 'F3F4F6' : 'EFF6FF' } },
          alignment: { horizontal: 'center', vertical: 'center' },
          border: thinBorder,
        });
        styleRange(ws, rScaled, 3, rScaled, 7, {
          font: { sz: 10.5, bold: true, color: { rgb: isPending ? '9CA3AF' : '1D4ED8' } },
          fill: { fgColor: { rgb: isPending ? 'F3F4F6' : 'EFF6FF' } },
          alignment: { horizontal: 'right', vertical: 'center' },
          numFmt: '0.0',
          border: thinBorder,
        });
      });
    };

    let secNum = 2;
    if (tab.exam1Enabled) {
      appendExamSection(secNum++, '1차 정기시험', tab.exam1, tab.exam1Mode, tab.exam1Ratio, false);
    }
    if (tab.exam2Enabled) {
      appendExamSection(
        secNum++,
        '2차 정기시험',
        getEffectiveExam2Data(tab),
        getEffectiveExam2Mode(tab),
        tab.exam2Ratio,
        tab.exam2Pending
      );
    }

    // Performance Section
    if (tab.perfCount > 0) {
      pushRow([], 10);
      const rPerfSec = pushRow([`${secNum}. 수행평가 분할점수 (영역별 원점수 기준)`], 25);
      merges.push({ s: { r: rPerfSec, c: 0 }, e: { r: rPerfSec, c: 7 } });
      pendingStyleOps.push((ws) =>
        styleRange(ws, rPerfSec, 0, rPerfSec, 7, {
          font: { sz: 11, bold: true, color: { rgb: '0F172A' } },
          fill: { fgColor: { rgb: 'F1F5F9' } },
          alignment: { horizontal: 'left', vertical: 'center' },
          border: thinBorder,
        })
      );

      const rPerfHdr = pushRow(['영역명 (방식)', '만점', '반영비율(%)', 'A', 'B', 'C', 'D', 'E'], 23);
      pendingStyleOps.push((ws) =>
        styleRange(ws, rPerfHdr, 0, rPerfHdr, 7, {
          font: { sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
          fill: { fgColor: { rgb: '334155' } },
          alignment: { horizontal: 'center', vertical: 'center' },
          border: thinBorder,
        })
      );

      for (let i = 0; i < tab.perfCount; i++) {
        const perf = tab.performances[i];
        const isFixed = perf.mode === 'fixed';
        const rPerfRow = pushRow(
          [
            `${perf.name} (${isFixed ? '고정' : '추정'})`,
            Number(perf.maxScore) || 100,
            Number(perf.ratio) || 0,
            ...GRADES.map((g) =>
              isFixed
                ? roundTo(((Number(perf.maxScore) || 100) * FIXED_RATES[g]) / 100, 2)
                : Number(perf.scores[g]) || 0
            ),
          ],
          21
        );
        pendingStyleOps.push((ws) => {
          styleRange(ws, rPerfRow, 0, rPerfRow, 0, {
            font: { sz: 10, bold: true, color: { rgb: '0F172A' } },
            fill: { fgColor: { rgb: 'F8FAFC' } },
            alignment: { horizontal: 'center', vertical: 'center' },
            border: thinBorder,
          });
          styleRange(ws, rPerfRow, 1, rPerfRow, 7, {
            font: { sz: 10, color: { rgb: '0F172A' } },
            fill: { fgColor: { rgb: 'FFFFFF' } },
            alignment: { horizontal: 'right', vertical: 'center' },
            numFmt: '0.##',
            border: thinBorder,
          });
        });
      }
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = merges;
    ws['!rows'] = rowHeights;
    ws['!cols'] = [
      { wch: 24 },
      { wch: 13 },
      { wch: 13 },
      { wch: 11 },
      { wch: 11 },
      { wch: 11 },
      { wch: 11 },
      { wch: 11 },
    ];

    pendingStyleOps.forEach((fn) => fn(ws));
    return ws;
  }

  function buildBackupSheet() {
    const XLSX = window.XLSX;
    const json = JSON.stringify(appState);
    const chunkSize = 25000;
    const rows = [['분할점수 시스템 복원용 데이터 (직접 수정하지 마세요)']];
    for (let i = 0; i < json.length; i += chunkSize) {
      rows.push([json.slice(i, i + chunkSize)]);
    }
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 60 }];
    return ws;
  }

  document.getElementById('btn-export-excel').addEventListener('click', () => {
    if (!ensureXlsxLoaded()) return;
    const XLSX = window.XLSX;
    const wb = XLSX.utils.book_new();
    const usedNames = new Set();
    const sheetMeta = [];

    appState.tabs.forEach((tab, idx) => {
      const sheetName = sanitizeSheetName(getTabLabel(tab, idx), usedNames);
      const ws = buildStyledTabSheet(tab, idx);
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
      sheetMeta.push({ name: sheetName, Hidden: 0 });
    });

    const wsBackup = buildBackupSheet();
    XLSX.utils.book_append_sheet(wb, wsBackup, BACKUP_SHEET_NAME);
    sheetMeta.push({ name: BACKUP_SHEET_NAME, Hidden: 1 });
    wb.Workbook = { Sheets: sheetMeta };

    const activeIdx = appState.tabs.findIndex((t) => t.id === getState().id);
    const activeLabel = getTabLabel(getState(), activeIdx).replace(/[\\/?*[\]:]/g, '_');
    const dateTag = new Date().toISOString().slice(0, 10);
    const fileName =
      appState.tabs.length > 1
        ? `고등학교_분할점수_${appState.tabs.length}과목_${dateTag}.xlsx`
        : `분할점수_${activeLabel}_${dateTag}.xlsx`;

    XLSX.writeFile(wb, fileName);
    showToast('엑셀 파일을 다운로드했습니다.');
  });

  const elBtnImportExcel = document.getElementById('btn-import-excel');
  const elInputImportExcel = document.getElementById('input-import-excel');

  async function importExcelFile(file) {
    if (!file || !ensureXlsxLoaded()) return;

    try {
      const XLSX = window.XLSX;
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });

      if (!wb.SheetNames.includes(BACKUP_SHEET_NAME)) {
        showToast('이 파일에는 불러올 수 있는 분할점수 원본 데이터가 없습니다.');
        return;
      }

      const wsBackup = wb.Sheets[BACKUP_SHEET_NAME];
      const rows = XLSX.utils.sheet_to_json(wsBackup, { header: 1, defval: '' });
      const jsonStr = rows
        .slice(1)
        .map((r) => (r[0] != null ? String(r[0]) : ''))
        .join('');

      const parsed = JSON.parse(jsonStr);
      if (!Array.isArray(parsed?.tabs) || parsed.tabs.length === 0) {
        throw new Error('Invalid tab data');
      }

      const tabs = parsed.tabs.map(normalizeTab);
      const hasActive = tabs.some((t) => t.id === parsed.activeTabId);
      appState = {
        activeTabId: hasActive ? parsed.activeTabId : tabs[0].id,
        tabs,
      };
      saveState();
      renderAll();
      showToast(`${tabs.length}개 과목 탭을 엑셀 파일에서 불러왔습니다.`);
    } catch {
      showToast('엑셀 파일을 읽는 중 오류가 발생했습니다. 올바른 분할점수 파일인지 확인해주세요.');
    }
  }

  elBtnImportExcel.addEventListener('click', () => {
    if (!ensureXlsxLoaded()) return;
    elInputImportExcel.value = '';
    elInputImportExcel.click();
  });

  elInputImportExcel.addEventListener('change', (e) => {
    importExcelFile(e.target.files?.[0]);
  });

  elBtnImportExcel.addEventListener('dragover', (e) => {
    e.preventDefault();
    elBtnImportExcel.classList.add('is-dragover');
  });

  elBtnImportExcel.addEventListener('dragleave', () => {
    elBtnImportExcel.classList.remove('is-dragover');
  });

  elBtnImportExcel.addEventListener('drop', (e) => {
    e.preventDefault();
    elBtnImportExcel.classList.remove('is-dragover');
    const file = e.dataTransfer?.files?.[0];
    importExcelFile(file);
  });

  // =========================================================================
  // Exam Import Modal (From other tabs or other regular exam)
  // =========================================================================
  const elExamImportModal = document.getElementById('exam-import-modal');
  const elExamImportModalTitle = document.getElementById('exam-import-modal-title');
  const elExamImportList = document.getElementById('exam-import-list');
  const elExamImportPreview = document.getElementById('exam-import-preview');
  const elBtnApplyExamModal = document.getElementById('btn-apply-exam-modal');

  let examModalTargetKey = null;
  let examModalSources = [];
  let examModalSelectedIdx = -1;

  function buildExamSources(targetExamKey) {
    const activeId = getState().id;
    const sources = [];

    appState.tabs.forEach((tab, idx) => {
      const tabLabel = getTabLabel(tab, idx);
      if (tab.exam1Enabled && !(tab.id === activeId && targetExamKey === 'exam1')) {
        sources.push({
          title: `${tabLabel} 1차 정기시험`,
          mode: tab.exam1Mode,
          ratio: tab.exam1Ratio,
          data: tab.exam1,
          isSameTab: tab.id === activeId,
        });
      }
      if (tab.exam2Enabled && !(tab.id === activeId && targetExamKey === 'exam2')) {
        sources.push({
          title: `${tabLabel} 2차 정기시험`,
          mode: getEffectiveExam2Mode(tab),
          ratio: tab.exam2Ratio,
          data: getEffectiveExam2Data(tab),
          isSameTab: tab.id === activeId,
          isPending: tab.exam2Pending,
        });
      }
    });

    return sources;
  }

  function renderExamImportPreview(source) {
    if (!source) {
      elExamImportPreview.innerHTML = '<div class="empty-state">불러올 수 있는 다른 정기시험이 없습니다.</div>';
      elBtnApplyExamModal.disabled = true;
      return;
    }

    elBtnApplyExamModal.disabled = false;
    const isFixed = source.mode === 'fixed';
    const summary = calcExamSummary(source.data, source.mode);

    let rowsHtml = '';
    EXAM_TYPES.forEach(({ key: typeKey, label: typeLabel }, typeIdx) => {
      DIFFICULTIES.forEach(({ key: diffKey, label: diffLabel }, diffIdx) => {
        const rowData = source.data[typeKey][diffKey];
        const cls = typeIdx > 0 && diffIdx === 0 ? ' class="group-start"' : '';
        rowsHtml += `<tr${cls}>`;
        if (diffIdx === 0) {
          rowsHtml += `<td class="type-cell" rowspan="${DIFFICULTIES.length}">${typeLabel}</td>`;
        }
        rowsHtml += `<td class="diff-cell">${diffLabel}</td>`;
        rowsHtml += `<td style="text-align:right;">${Number(rowData.points) || 0}점</td>`;
        GRADES.forEach((g) => {
          const val = isFixed ? FIXED_RATES[g] : Number(rowData.rates[g]) || 0;
          rowsHtml += `<td style="text-align:right;">${val}%</td>`;
        });
        rowsHtml += '</tr>';
      });
    });

    elExamImportPreview.innerHTML = `
      <div class="import-preview-header">
        <h4>${escapeHtml(source.title)}</h4>
        <span class="mode-badge ${isFixed ? 'is-fixed' : 'is-est'}">${isFixed ? '고정' : '추정'} · 비율 ${source.ratio}%</span>
      </div>
      <div class="table-scroll">
        <table class="cut-table">
          <thead>
            <tr>
              <th class="col-type">구분</th>
              <th class="col-diff">난이도</th>
              <th class="col-points">배점 합</th>
              ${GRADES.map((g) => `<th>${g}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr class="summary-row">
              <td colspan="2">합계</td>
              <td style="text-align:right;">${roundTo(summary.totalPoints, 1)}점</td>
              ${GRADES.map((g) => `<td style="text-align:right;">${formatNum(summary.rawCuts[g], 1)}점</td>`).join('')}
            </tr>
            <tr class="scaled-row">
              <td colspan="3">100점 환산 분할점수</td>
              ${GRADES.map((g) => `<td style="text-align:right;">${formatNum(summary.scaledCuts[g], 1)}</td>`).join('')}
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  function renderExamImportList() {
    elExamImportList.innerHTML = '';
    if (examModalSources.length === 0) {
      elExamImportList.innerHTML = '<div class="empty-state">불러올 정기시험이 없습니다.</div>';
      renderExamImportPreview(null);
      return;
    }

    examModalSources.forEach((src, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `import-source-item${idx === examModalSelectedIdx ? ' active' : ''}`;
      const modeLabel = src.mode === 'fixed' ? '고정' : '추정';
      const tabNote = src.isSameTab ? '현재 탭' : '다른 탭';
      const totalPts = getExamTotalPoints(src.data);

      btn.innerHTML = `
        <span class="import-source-title">${escapeHtml(src.title)}</span>
        <span class="import-source-meta">${tabNote} · ${modeLabel} · 만점 ${totalPts}점</span>
      `;
      btn.addEventListener('click', () => {
        examModalSelectedIdx = idx;
        renderExamImportList();
        renderExamImportPreview(examModalSources[examModalSelectedIdx]);
      });
      elExamImportList.appendChild(btn);
    });

    renderExamImportPreview(examModalSources[examModalSelectedIdx]);
  }

  function openExamImportModal(targetExamKey) {
    examModalTargetKey = targetExamKey;
    examModalSources = buildExamSources(targetExamKey);
    examModalSelectedIdx = examModalSources.length > 0 ? 0 : -1;
    elExamImportModalTitle.textContent =
      targetExamKey === 'exam1' ? '1차 정기시험 값 불러오기' : '2차 정기시험 값 불러오기';
    renderExamImportList();
    elExamImportModal.classList.remove('hidden');
  }

  function closeExamImportModal() {
    elExamImportModal.classList.add('hidden');
    examModalTargetKey = null;
  }

  elBtnLoadExam1.addEventListener('click', () => openExamImportModal('exam1'));
  elBtnLoadExam2.addEventListener('click', () => {
    if (getState().exam2Pending) return;
    openExamImportModal('exam2');
  });

  document.getElementById('btn-close-exam-modal').addEventListener('click', closeExamImportModal);
  document.getElementById('btn-cancel-exam-modal').addEventListener('click', closeExamImportModal);
  elExamImportModal.addEventListener('click', (e) => {
    if (e.target === elExamImportModal) closeExamImportModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !elExamImportModal.classList.contains('hidden')) {
      closeExamImportModal();
    }
  });

  elBtnApplyExamModal.addEventListener('click', () => {
    const source = examModalSources[examModalSelectedIdx];
    if (!source || !examModalTargetKey) return;

    const state = getState();
    const clonedData = JSON.parse(JSON.stringify(source.data));
    state[examModalTargetKey] = clonedData;
    if (examModalTargetKey === 'exam1') {
      state.exam1Mode = source.mode;
    } else {
      state.exam2Mode = source.mode;
    }

    saveState();
    renderConfig();
    renderExamTable('exam1');
    renderExamTable('exam2');
    renderResults();
    showToast(`"${source.title}" 값을 불러왔습니다.`);
    closeExamImportModal();
  });

  // Tab & Arrow key navigation for number inputs (strictly separated by data group)
  document.addEventListener('keydown', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement) || target.type !== 'number') return;

    const navGroup = target.dataset.navGroup;

    // Tab key inside a data group (배점합 or A~E) stays strictly within that group
    if (e.key === 'Tab' && navGroup) {
      const groupInputs = Array.from(
        document.querySelectorAll(`input[type="number"][data-nav-group="${navGroup}"]`)
      ).filter((el) => el.offsetParent !== null && !el.disabled && !el.readOnly);

      const curIdx = groupInputs.indexOf(target);
      if (curIdx === -1 || groupInputs.length === 0) return;

      e.preventDefault();
      const delta = e.shiftKey ? -1 : 1;
      const nextIdx = (curIdx + delta + groupInputs.length) % groupInputs.length;
      const nextEl = groupInputs[nextIdx];
      nextEl.focus();
      nextEl.select();
      return;
    }

    const arrowKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    if (!arrowKeys.includes(e.key)) return;

    e.preventDefault();

    const pool = navGroup
      ? Array.from(document.querySelectorAll(`input[type="number"][data-nav-group="${navGroup}"]`))
      : Array.from(document.querySelectorAll('input[type="number"]:not([data-nav-group])'));

    const editableInputs = pool.filter(
      (el) => el.offsetParent !== null && !el.disabled && !el.readOnly
    );
    const curIdx = editableInputs.indexOf(target);
    if (curIdx === -1) return;

    // Inside a table: ArrowUp / ArrowDown moves vertically within the same navGroup column
    const td = target.closest('td');
    const tr = target.closest('tr');
    const table = target.closest('table.cut-table');

    if (table && td && tr && navGroup && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const rowGroupInputs = Array.from(
        tr.querySelectorAll(`input[type="number"][data-nav-group="${navGroup}"]`)
      );
      const colOffset = rowGroupInputs.indexOf(target);
      const allRows = Array.from(table.querySelectorAll('tbody tr'));
      const rowIdx = allRows.indexOf(tr);
      const step = e.key === 'ArrowDown' ? 1 : -1;

      for (let r = rowIdx + step; r >= 0 && r < allRows.length; r += step) {
        const candidateInputs = Array.from(
          allRows[r].querySelectorAll(`input[type="number"][data-nav-group="${navGroup}"]`)
        );
        const candidate = candidateInputs[colOffset];
        if (candidate && candidate.offsetParent !== null && !candidate.disabled && !candidate.readOnly) {
          candidate.focus();
          candidate.select();
          return;
        }
      }
      return;
    }

    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const nextIdx = curIdx + delta;
    if (nextIdx >= 0 && nextIdx < editableInputs.length) {
      const nextEl = editableInputs[nextIdx];
      nextEl.focus();
      nextEl.select();
    }
  });

  // Initialize
  renderAll();
})();
