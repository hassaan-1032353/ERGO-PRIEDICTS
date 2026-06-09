// ─── State ───────────────────────────────────────────────
let users = JSON.parse(localStorage.getItem('ergo_users') || '{}');
let currentUser = localStorage.getItem('ergo_current') || null;
let entries = [];
let timerInterval = null;
let timerSeconds = 25 * 60;
let timerRunning = false;
let trendChart = null, distChart = null, painChart = null;

function loadUserEntries() {
  if (currentUser) entries = JSON.parse(localStorage.getItem('ergo_entries_' + currentUser) || '[]');
  else entries = [];
}

// ─── Seed data: 6 past days + today ──────────────────────
function seedHistoricalData(userKey) {
  const existing = JSON.parse(localStorage.getItem('ergo_entries_' + userKey) || '[]');
  // Re-seed if user only has old seeded data (e.g. the flat-100 bug) — preserve any manually logged entries
  const hasManualEntry = existing.some(e => !e.seeded);
  if (hasManualEntry) return;
  // Remove old/broken seed data so we can replace it
  localStorage.removeItem('ergo_entries_' + userKey);

  const now = new Date();

  // Helper: date string N days ago (dd/mm/yyyy)
  function daysAgo(n) {
    const d = new Date(now);
    d.setDate(d.getDate() - n);
    return d.toLocaleDateString('en-GB');
  }

  // Hardcoded seed entries with explicit risk scores for a clear declining trend:
  // Day-6: 82 (High) → Day-5: 74 → Day-4: 65 → Day-3: 54 → Day-2: 38 → Day-1: 24 → Today: 16 (Low)
  const scenarios = [
    {
      daysBack: 6, risk: 82,
      deskHours:'10', chairType:'sofa', monitorSetup:'laptop_flat', inputDevice:'laptop_kb', mouseType:'trackpad', deskType:'dining',
      postureRating:'2', breakFreq:'rarely', standTime:'0', exerciseMins:'0',
      neckStrain:'6', wristPain:'5', backPain:'7', eyeStrain:'6', stressLevel:'7',
      taskType:'coding', screenTime:'9', lighting:'poor',
      components:{ workstation:80, posture:75, pain:72, sedentary:70, environment:65 }
    },
    {
      daysBack: 5, risk: 74,
      deskHours:'9', chairType:'standard', monitorSetup:'laptop_flat', inputDevice:'laptop_kb', mouseType:'trackpad', deskType:'fixed',
      postureRating:'3', breakFreq:'rarely', standTime:'15', exerciseMins:'0',
      neckStrain:'5', wristPain:'5', backPain:'6', eyeStrain:'6', stressLevel:'6',
      taskType:'typing', screenTime:'9', lighting:'poor',
      components:{ workstation:65, posture:63, pain:60, sedentary:60, environment:60 }
    },
    {
      daysBack: 4, risk: 63,
      deskHours:'8', chairType:'standard', monitorSetup:'external_low', inputDevice:'standard_kb', mouseType:'standard_mouse', deskType:'fixed',
      postureRating:'4', breakFreq:'every90', standTime:'30', exerciseMins:'10',
      neckStrain:'4', wristPain:'3', backPain:'5', eyeStrain:'5', stressLevel:'5',
      taskType:'coding', screenTime:'8', lighting:'ok',
      components:{ workstation:50, posture:52, pain:48, sedentary:45, environment:40 }
    },
    {
      daysBack: 3, risk: 51,
      deskHours:'8', chairType:'standard', monitorSetup:'external_eye', inputDevice:'standard_kb', mouseType:'standard_mouse', deskType:'fixed',
      postureRating:'5', breakFreq:'every60', standTime:'45', exerciseMins:'20',
      neckStrain:'3', wristPain:'3', backPain:'4', eyeStrain:'4', stressLevel:'4',
      taskType:'meetings', screenTime:'7', lighting:'ok',
      components:{ workstation:40, posture:40, pain:36, sedentary:35, environment:32 }
    },
    {
      daysBack: 2, risk: 37,
      deskHours:'7', chairType:'ergonomic', monitorSetup:'external_eye', inputDevice:'ergo_kb', mouseType:'ergo_mouse', deskType:'sit_stand',
      postureRating:'7', breakFreq:'every30', standTime:'90', exerciseMins:'30',
      neckStrain:'2', wristPain:'2', backPain:'3', eyeStrain:'3', stressLevel:'3',
      taskType:'design', screenTime:'6', lighting:'good',
      components:{ workstation:15, posture:22, pain:22, sedentary:20, environment:18 }
    },
    {
      daysBack: 1, risk: 24,
      deskHours:'7', chairType:'ergonomic', monitorSetup:'external_eye', inputDevice:'ergo_kb', mouseType:'ergo_mouse', deskType:'sit_stand',
      postureRating:'8', breakFreq:'every30', standTime:'120', exerciseMins:'45',
      neckStrain:'1', wristPain:'1', backPain:'2', eyeStrain:'2', stressLevel:'3',
      taskType:'reading', screenTime:'5', lighting:'good',
      components:{ workstation:10, posture:12, pain:14, sedentary:15, environment:12 }
    },
    {
      daysBack: 0, risk: 16,
      deskHours:'6', chairType:'ergonomic', monitorSetup:'dual', inputDevice:'ergo_kb', mouseType:'ergo_mouse', deskType:'sit_stand',
      postureRating:'9', breakFreq:'every30', standTime:'150', exerciseMins:'60',
      neckStrain:'1', wristPain:'0', backPain:'1', eyeStrain:'2', stressLevel:'2',
      taskType:'admin', screenTime:'5', lighting:'good',
      components:{ workstation:5, posture:6, pain:8, sedentary:10, environment:8 }
    },
  ];

  const seeded = scenarios.map(s => {
    const base = new Date(now);
    base.setDate(base.getDate() - s.daysBack);
    base.setHours(18, 0, 0, 0);
    return {
      date: daysAgo(s.daysBack),
      ts: base.getTime(),
      deskHours: s.deskHours, chairType: s.chairType, monitorSetup: s.monitorSetup,
      inputDevice: s.inputDevice, mouseType: s.mouseType, deskType: s.deskType,
      postureRating: s.postureRating, breakFreq: s.breakFreq, standTime: s.standTime,
      exerciseMins: s.exerciseMins, neckStrain: s.neckStrain, wristPain: s.wristPain,
      backPain: s.backPain, eyeStrain: s.eyeStrain, stressLevel: s.stressLevel,
      taskType: s.taskType, screenTime: s.screenTime, lighting: s.lighting,
      risk: s.risk,
      components: s.components,
      seeded: true
    };
  });

  // Newest first
  seeded.sort((a, b) => b.ts - a.ts);
  localStorage.setItem('ergo_entries_' + userKey, JSON.stringify(seeded));
}

// ─── Auth ─────────────────────────────────────────────────
function showScreen(id) {
  ['loginScreen', 'registerScreen'].forEach(s => document.getElementById(s).style.display = 'none');
  document.getElementById(id).style.display = 'flex';
}

function doLogin() {
  const e = document.getElementById('loginEmail').value.trim();
  const p = document.getElementById('loginPw').value;
  if (!e || !p) { alert('Enter email and password'); return; }
  if (!users[e]) {
    users[e] = { name: e.split('@')[0], role: 'User', email: e };
    localStorage.setItem('ergo_users', JSON.stringify(users));
  }
  currentUser = e;
  localStorage.setItem('ergo_current', e);
  seedHistoricalData(e); // inject 6-day history if first login
  loadUserEntries();
  initApp();
}

function doRegister() {
  const n = document.getElementById('regName').value.trim();
  const r = document.getElementById('regRole').value.trim();
  const e = document.getElementById('regEmail').value.trim();
  const p = document.getElementById('regPw').value;
  if (!n || !e || !p) { alert('Fill all required fields'); return; }
  users[e] = { name: n, role: r || 'User', email: e };
  localStorage.setItem('ergo_users', JSON.stringify(users));
  currentUser = e;
  localStorage.setItem('ergo_current', e);
  seedHistoricalData(e); // inject 6-day history on new account too
  loadUserEntries();
  initApp();
}

function doLogout() {
  currentUser = null;
  localStorage.removeItem('ergo_current');
  document.getElementById('appShell').style.display = 'none';
  showScreen('loginScreen');
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
}

// ─── App init ─────────────────────────────────────────────
function initApp() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('registerScreen').style.display = 'none';
  document.getElementById('appShell').style.display = 'flex';
  const u = users[currentUser];
  document.getElementById('topbarUser').textContent = u.name;
  showPage('dashboard');
}

if (currentUser && users[currentUser]) { loadUserEntries(); initApp(); }

// ─── Navigation ───────────────────────────────────────────
function showPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('page-' + id).classList.add('active');
  const tabs = ['dashboard', 'log', 'exercises', 'history', 'reminders', 'report'];
  const idx = tabs.indexOf(id);
  document.querySelectorAll('.nav-tab')[idx].classList.add('active');
  if (id === 'dashboard') renderDashboard();
  if (id === 'exercises') renderExercises();
  if (id === 'history') renderHistory();
  if (id === 'reminders') renderMicroExercises();
  if (id === 'report') renderReport();
}

// ─── Range value display ──────────────────────────────────
function rv(inputId, spanId) {
  document.getElementById(spanId).textContent = document.getElementById(inputId).value;
}

// ─── Risk calculation ─────────────────────────────────────
function calcRisk(e) {
  let score = 0;
  const dh = parseFloat(e.deskHours);
  score += dh < 4 ? 5 : dh < 6 ? 15 : dh < 8 ? 25 : dh < 10 ? 35 : 45;
  score += { ergonomic: 0, standard: 10, stool: 18, floor: 25, sofa: 30 }[e.chairType] || 10;
  score += { external_eye: 0, dual: 5, external_low: 15, laptop_stand: 10, laptop_flat: 25 }[e.monitorSetup] || 10;
  score += { ergo_kb: 0, standard_kb: 5, laptop_kb: 15, tablet: 20 }[e.inputDevice] || 5;
  score += { ergo_mouse: 0, trackball: 5, standard_mouse: 10, trackpad: 15 }[e.mouseType] || 5;
  score += { sit_stand: 0, fixed: 10, dining: 20, floor: 30 }[e.deskType] || 10;
  score += Math.round((10 - parseInt(e.postureRating)) * 3);
  score += { every30: 0, every60: 10, every90: 20, rarely: 35 }[e.breakFreq] || 10;
  const st = parseInt(e.standTime);
  score -= Math.min(st / 480 * 15, 15);
  const ex = parseInt(e.exerciseMins);
  score -= Math.min(ex / 120 * 10, 10);
  score += parseInt(e.neckStrain) * 2;
  score += parseInt(e.wristPain) * 2.5;
  score += parseInt(e.backPain) * 2.5;
  score += parseInt(e.eyeStrain) * 1.5;
  score += parseInt(e.stressLevel) * 1;
  score += Math.max(0, (parseFloat(e.screenTime) - 4) * 2);
  score += { good: 0, ok: 5, poor: 15 }[e.lighting] || 5;
  score += { typing: 10, coding: 8, design: 5, meetings: 3, reading: 3, admin: 5 }[e.taskType] || 5;
  return Math.min(100, Math.max(0, Math.round(score)));
}

function riskLevel(s) { return s < 35 ? 'Low' : s < 65 ? 'Moderate' : 'High'; }
function riskClass(s) { return s < 35 ? 'risk-low' : s < 65 ? 'risk-mod' : 'risk-high'; }
function badgeClass(s) { return s < 35 ? 'badge-low' : s < 65 ? 'badge-mod' : 'badge-high'; }

function riskComponents(e) {
  const workstation = Math.round(
    ({ ergonomic: 0, standard: 10, stool: 18, floor: 25, sofa: 30 }[e.chairType] || 10) +
    ({ external_eye: 0, dual: 5, external_low: 15, laptop_stand: 10, laptop_flat: 25 }[e.monitorSetup] || 10) +
    ({ ergo_kb: 0, standard_kb: 5, laptop_kb: 15, tablet: 20 }[e.inputDevice] || 5) +
    ({ ergo_mouse: 0, trackball: 5, standard_mouse: 10, trackpad: 15 }[e.mouseType] || 5) +
    ({ sit_stand: 0, fixed: 10, dining: 20, floor: 30 }[e.deskType] || 10)
  );
  const posture = Math.round(Math.max(0, (10 - parseInt(e.postureRating)) * 3));
  const pain = Math.round(parseInt(e.neckStrain) * 2 + parseInt(e.wristPain) * 2.5 + parseInt(e.backPain) * 2.5 + parseInt(e.eyeStrain) * 1.5);
  const sedentary = Math.round(Math.max(0, (parseFloat(e.deskHours) - 4) * 4) + ({ every30: 0, every60: 10, every90: 20, rarely: 35 }[e.breakFreq] || 10));
  const environment = Math.round(({ good: 0, ok: 5, poor: 15 }[e.lighting] || 5) + parseFloat(e.screenTime) * 1.5);
  return {
    workstation: Math.min(100, workstation),
    posture: Math.min(100, posture * 3),
    pain: Math.min(100, pain * 3),
    sedentary: Math.min(100, sedentary),
    environment: Math.min(100, environment)
  };
}

// ─── Save entry ───────────────────────────────────────────
function saveEntry() {
  const e = {
    date: new Date().toLocaleDateString('en-GB'),
    ts: Date.now(),
    deskHours: document.getElementById('deskHours').value,
    chairType: document.getElementById('chairType').value,
    monitorSetup: document.getElementById('monitorSetup').value,
    inputDevice: document.getElementById('inputDevice').value,
    mouseType: document.getElementById('mouseType').value,
    deskType: document.getElementById('deskType').value,
    postureRating: document.getElementById('postureRating').value,
    breakFreq: document.getElementById('breakFreq').value,
    standTime: document.getElementById('standTime').value,
    exerciseMins: document.getElementById('exerciseMins').value,
    neckStrain: document.getElementById('neckStrain').value,
    wristPain: document.getElementById('wristPain').value,
    backPain: document.getElementById('backPain').value,
    eyeStrain: document.getElementById('eyeStrain').value,
    stressLevel: document.getElementById('stressLevel').value,
    taskType: document.getElementById('taskType').value,
    screenTime: document.getElementById('screenTime').value,
    lighting: document.getElementById('lighting').value
  };
  e.risk = calcRisk(e);
  e.components = riskComponents(e);
  // Replace today's entry if it exists (keep only one per day)
  const today = e.date;
  entries = entries.filter(x => x.date !== today);
  entries.unshift(e);
  if (entries.length > 90) entries = entries.slice(0, 90);
  localStorage.setItem('ergo_entries_' + currentUser, JSON.stringify(entries));
  document.getElementById('saveMsg').style.display = 'block';
  setTimeout(() => document.getElementById('saveMsg').style.display = 'none', 3000);
}

function resetForm() {
  ['deskHours', 'postureRating', 'standTime', 'exerciseMins', 'neckStrain', 'wristPain', 'backPain', 'eyeStrain', 'stressLevel', 'screenTime'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      const def = { deskHours: 8, postureRating: 5, standTime: 30, exerciseMins: 0, neckStrain: 2, wristPain: 1, backPain: 2, eyeStrain: 3, stressLevel: 4, screenTime: 6 };
      el.value = def[id] || 0;
      rv(id, id + 'V');
    }
  });
}

// ─── Dashboard ────────────────────────────────────────────
function renderDashboard() {
  const now = new Date();
  const h = now.getHours();
  document.getElementById('dashGreet').textContent = (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening') + ', ' + (users[currentUser]?.name || '');
  document.getElementById('dashDate').textContent = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  document.getElementById('dashEntries').textContent = entries.length;

  let riskEl = document.getElementById('dashRisk');
  riskEl.className = 'm-val';
  if (entries.length) {
    const latest = entries[0];
    riskEl.textContent = latest.risk;
    riskEl.classList.add(riskClass(latest.risk));
    document.getElementById('dashRiskLvl').textContent = riskLevel(latest.risk);
    const last7 = entries.slice(0, 7);
    const avg = Math.round(last7.reduce((s, e) => s + e.risk, 0) / last7.length);
    document.getElementById('dashAvg').textContent = avg;
    let streak = 0, prevDate = null;
    const sorted = [...entries].sort((a, b) => b.ts - a.ts);
    for (const e of sorted) {
      if (!prevDate || Math.abs(new Date(e.date) - prevDate) < 86400001) { streak++; prevDate = new Date(e.date); }
      else break;
    }
    document.getElementById('dashStreak').textContent = streak;
    renderBreakdown(latest.components);
    if (latest.risk >= 65) {
      document.getElementById('dashNotif').style.display = 'flex';
      document.getElementById('dashNotifText').textContent = 'High risk detected today. Check the exercises tab for recommended stretches.';
    } else {
      document.getElementById('dashNotif').style.display = 'none';
    }
  } else {
    riskEl.textContent = '—';
    document.getElementById('dashRiskLvl').textContent = 'No data yet';
    document.getElementById('dashAvg').textContent = '—';
    document.getElementById('dashStreak').textContent = '0';
  }
  renderTrendChart();
  renderDistChart();
}

function renderBreakdown(comp) {
  if (!comp) { document.getElementById('riskBreakdown').innerHTML = '<p style="font-size:13px;color:var(--text-3)">No data yet.</p>'; return; }
  const items = [
    { label: 'Workstation setup', val: comp.workstation, color: '#1D9E75' },
    { label: 'Posture', val: comp.posture, color: '#BA7517' },
    { label: 'Pain / discomfort', val: comp.pain, color: '#E24B4A' },
    { label: 'Sedentary behaviour', val: comp.sedentary, color: '#534AB7' },
    { label: 'Environment', val: comp.environment, color: '#185FA5' },
  ];
  document.getElementById('riskBreakdown').innerHTML = items.map(i => `
    <div class="risk-row">
      <span class="risk-row-label">${i.label}</span>
      <div class="risk-bar-bg"><div class="risk-bar-fill" style="width:${i.val}%;background:${i.color}"></div></div>
      <span class="risk-row-val" style="color:${i.color}">${i.val}</span>
    </div>`).join('');
}

function renderTrendChart() {
  const ctx = document.getElementById('trendChart').getContext('2d');
  if (trendChart) { trendChart.destroy(); }
  const data = [...entries].sort((a, b) => a.ts - b.ts).slice(-14);
  const labels = data.map(e => e.date);
  const vals = data.map(e => e.risk);

  // Colour points: seeded vs. live
  const pointColors = data.map(e => e.seeded ? '#BA7517' : '#1D9E75');
  const pointRadius = data.map(() => 5);

  trendChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels, datasets: [
        {
          label: 'Risk score', data: vals,
          borderColor: '#1D9E75', backgroundColor: 'rgba(29,158,117,.12)',
          fill: true, tension: .4, pointRadius,
          pointBackgroundColor: pointColors,
          pointBorderColor: pointColors
        }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const entry = data[ctx.dataIndex];
              return `Risk: ${ctx.parsed.y}${entry.seeded ? ' (historical)' : ' (logged)'}`;
            }
          }
        }
      },
      scales: {
        y: { min: 0, max: 100, ticks: { font: { size: 11 } } },
        x: { ticks: { font: { size: 11 }, maxRotation: 30 } }
      }
    }
  });

  // Legend note
  const legendEl = document.getElementById('trendLegend');
  if (legendEl) {
    legendEl.innerHTML = `
      <span style="display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--text-3)">
        <span style="width:10px;height:10px;border-radius:50%;background:#BA7517;display:inline-block"></span>Historical (past 6 days)
      </span>
      <span style="display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--text-3);margin-left:12px">
        <span style="width:10px;height:10px;border-radius:50%;background:#1D9E75;display:inline-block"></span>Today's entry
      </span>`;
  }
}

function renderDistChart() {
  const ctx = document.getElementById('distChart').getContext('2d');
  if (distChart) { distChart.destroy(); }
  let low = 0, mod = 0, high = 0;
  entries.forEach(e => { if (e.risk < 35) low++; else if (e.risk < 65) mod++; else high++; });
  const total = entries.length || 1;
  distChart = new Chart(ctx, {
    type: 'doughnut',
    data: { labels: ['Low', 'Moderate', 'High'], datasets: [{ data: [low, mod, high], backgroundColor: ['#1D9E75', '#BA7517', '#E24B4A'], borderWidth: 0 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, cutout: '62%' }
  });
  document.getElementById('distLegend').innerHTML = [
    { c: '#1D9E75', l: 'Low', n: low },
    { c: '#BA7517', l: 'Moderate', n: mod },
    { c: '#E24B4A', l: 'High', n: high }
  ].map(i => `<span style="display:flex;align-items:center;gap:4px"><span style="width:10px;height:10px;border-radius:2px;background:${i.c};flex-shrink:0"></span>${i.l} (${Math.round(i.n / total * 100)}%)</span>`).join('');
}

// ─── Exercises ────────────────────────────────────────────
function renderExercises() {
  const latest = entries[0];
  const risk = latest ? latest.risk : 0;
  const comp = latest ? latest.components : {};
  let subtitle = 'No data logged yet — showing general recommendations';
  if (latest) subtitle = `Based on today's risk score: ${risk} (${riskLevel(risk)})`;
  document.getElementById('exSubtitle').textContent = subtitle;

  const allExercises = [
    { name: 'Neck rolls', desc: 'Slowly roll head in full circles, 3 each direction. Releases cervical tension.', icon: 'neck', target: 'neck', level: 0 },
    { name: 'Shoulder shrugs', desc: 'Lift shoulders to ears, hold 3s, release. Repeat 10×. Relieves trapezius strain.', icon: 'shoulder', target: 'shoulder', level: 0 },
    { name: 'Wrist flexor stretch', desc: 'Extend arm, palm up. Pull fingers back with other hand for 20s each side.', icon: 'wrist', target: 'wrist', level: 0 },
    { name: 'Chest opener', desc: 'Clasp hands behind back, straighten arms and gently lift. Hold 15s. Opens chest and shoulders.', icon: 'chest', target: 'posture', level: 0 },
    { name: 'Hip flexor stretch', desc: 'Lunge forward, lower back knee to floor. Hold 30s each side. Counters prolonged sitting.', icon: 'hip', target: 'posture', level: 1 },
    { name: 'Thoracic spine rotation', desc: 'Sit tall, arms crossed. Rotate upper body 45° left, then right. 8 reps.', icon: 'back', target: 'back', level: 0 },
    { name: '20-20-20 eye rest', desc: 'Every 20 min, look at something 20 feet away for 20 seconds. Reduces eye strain.', icon: 'eye', target: 'eye', level: 0 },
    { name: 'Cat-cow stretch', desc: 'On hands and knees, alternate arching and rounding your back. 10 slow breaths.', icon: 'back', target: 'back', level: 1 },
    { name: 'Seated figure-4 stretch', desc: 'Cross ankle over opposite knee, lean slightly forward. Hold 30s each side.', icon: 'hip', target: 'posture', level: 1 },
    { name: 'Finger extensor stretch', desc: 'Hold fingers together, gently bend them back. Hold 15s. Relieves RSI risk.', icon: 'wrist', target: 'wrist', level: 0 },
    { name: 'Standing calf raises', desc: 'Hold desk for balance, rise onto toes 20×. Improves circulation in lower legs.', icon: 'leg', target: 'sedentary', level: 0 },
    { name: 'Prone cobra', desc: 'Lie face-down, hands at hips. Gently raise chest off floor. Hold 10s × 5. Strengthens extensors.', icon: 'back', target: 'back', level: 2 },
  ];

  const iconSVG = {
    neck: `<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="3"/><path d="M12 8v8M9 22c0-3 6-3 6 0"/></svg>`,
    shoulder: `<svg viewBox="0 0 24 24"><path d="M6 8c0-3.3 2.7-6 6-6s6 2.7 6 6c0 2-1 4-3 5l1 7H8l1-7C7 12 6 10 6 8z"/></svg>`,
    wrist: `<svg viewBox="0 0 24 24"><rect x="7" y="2" width="10" height="14" rx="3"/><path d="M7 13h10M5 19h14"/></svg>`,
    chest: `<svg viewBox="0 0 24 24"><path d="M12 22V12m-7-4a7 7 0 0 1 14 0"/><path d="M5 8l7 4 7-4"/></svg>`,
    hip: `<svg viewBox="0 0 24 24"><path d="M12 2v10M7 18l5-6 5 6M7 22l5-4 5 4"/></svg>`,
    back: `<svg viewBox="0 0 24 24"><path d="M12 2v20M8 6c0 2 4 2 4 4s-4 2-4 4 4 2 4 4"/></svg>`,
    eye: `<svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
    leg: `<svg viewBox="0 0 24 24"><path d="M10 2v12l-3 8M14 2v12l3 8"/></svg>`,
  };
  const levelLabel = { 0: 'All levels', 1: 'Intermediate', 2: 'Advanced' };
  const levelClass = { 0: 'ex-low', 1: 'ex-med', 2: 'ex-high' };

  let shown = allExercises;
  if (latest) {
    shown = allExercises.filter(ex => {
      if (ex.target === 'neck' && comp.pain > 30) return true;
      if (ex.target === 'wrist' && (parseInt(latest.wristPain) > 2 || latest.taskType === 'typing' || latest.taskType === 'coding')) return true;
      if (ex.target === 'back' && comp.pain > 20) return true;
      if (ex.target === 'eye' && parseInt(latest.eyeStrain) > 2) return true;
      if (ex.target === 'posture' && comp.posture > 30) return true;
      if (ex.target === 'shoulder' && comp.pain > 20) return true;
      if (ex.target === 'sedentary' && comp.sedentary > 25) return true;
      return false;
    });
    if (shown.length < 4) shown = allExercises.slice(0, 6);
  }

  const sections = [
    { title: 'Priority exercises for your current risk profile', items: shown.slice(0, 6) },
    { title: 'Daily maintenance routine', items: allExercises.filter(e => e.level === 0).slice(0, 4) },
  ];

  document.getElementById('exerciseContent').innerHTML = sections.map(s => `
    <div class="card" style="margin-bottom:1rem">
      <div class="card-title">${s.title}</div>
      <div class="exercise-grid">${s.items.map(ex => `
        <div class="ex-card">
          <div class="ex-icon">${iconSVG[ex.icon] || iconSVG.back}</div>
          <div class="ex-name">${ex.name}</div>
          <div class="ex-desc">${ex.desc}</div>
          <span class="ex-badge ${levelClass[ex.level]}">${levelLabel[ex.level]}</span>
        </div>`).join('')}
      </div>
    </div>`).join('');
}

// ─── History ──────────────────────────────────────────────
function renderHistory() {
  const tbody = document.getElementById('histBody');
  const empty = document.getElementById('histEmpty');
  if (!entries.length) { tbody.innerHTML = ''; empty.style.display = 'block'; renderPainChart([]); return; }
  empty.style.display = 'none';
  tbody.innerHTML = entries.map(e => `
    <tr>
      <td>${e.date}${e.seeded ? '<span class="seed-badge">historical</span>' : ''}</td>
      <td><strong>${e.risk}</strong></td>
      <td><span class="badge ${badgeClass(e.risk)}">${riskLevel(e.risk)}</span></td>
      <td>${e.deskHours}h</td>
      <td>${Math.round((parseInt(e.neckStrain) + parseInt(e.wristPain) + parseInt(e.backPain)) / 3 * 10) / 10}</td>
      <td>${e.exerciseMins} min</td>
    </tr>`).join('');
  renderPainChart();
}

function renderPainChart() {
  const ctx = document.getElementById('painChart').getContext('2d');
  if (painChart) { painChart.destroy(); }
  const data = [...entries].sort((a, b) => a.ts - b.ts).slice(-20);
  const labels = data.map(e => e.date);
  painChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels, datasets: [
        { label: 'Neck', data: data.map(e => parseInt(e.neckStrain)), borderColor: '#E24B4A', tension: .3, pointRadius: 3, fill: false },
        { label: 'Wrist', data: data.map(e => parseInt(e.wristPain)), borderColor: '#BA7517', tension: .3, pointRadius: 3, fill: false },
        { label: 'Back', data: data.map(e => parseInt(e.backPain)), borderColor: '#534AB7', tension: .3, pointRadius: 3, fill: false },
        { label: 'Eye', data: data.map(e => parseInt(e.eyeStrain)), borderColor: '#185FA5', tension: .3, pointRadius: 3, fill: false },
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } },
      scales: { y: { min: 0, max: 10 }, x: { ticks: { font: { size: 11 }, maxRotation: 30 } } }
    }
  });
}

function clearHistory() {
  if (!confirm('Delete all entries? This cannot be undone.')) return;
  entries = [];
  localStorage.removeItem('ergo_entries_' + currentUser);
  renderHistory();
}

// ─── Reminders ────────────────────────────────────────────
function startTimer() {
  if (timerRunning) return;
  timerRunning = true;
  document.getElementById('timerStatus').textContent = 'Take a break when the timer ends';
  timerInterval = setInterval(() => {
    if (timerSeconds <= 0) {
      clearInterval(timerInterval); timerInterval = null; timerRunning = false;
      document.getElementById('timerDisplay').textContent = 'Break!';
      document.getElementById('timerStatus').textContent = 'Time for a break! Stand up and stretch.';
      document.getElementById('timerDisplay').style.color = 'var(--red)';
      if (Notification.permission === 'granted') new Notification('ErgoPredict', { body: 'Break time! Stand up, stretch, rest your eyes.' });
      return;
    }
    timerSeconds--;
    const m = Math.floor(timerSeconds / 60);
    const s = timerSeconds % 60;
    document.getElementById('timerDisplay').textContent = m + ':' + (s < 10 ? '0' : '') + s;
  }, 1000);
}

function pauseTimer() {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; timerRunning = false; document.getElementById('timerStatus').textContent = 'Paused'; }
}

function resetTimer() {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  timerRunning = false;
  const mins = parseInt(document.getElementById('timerInterval').value);
  timerSeconds = mins * 60;
  document.getElementById('timerDisplay').textContent = mins + ':00';
  document.getElementById('timerDisplay').style.color = 'var(--teal)';
  document.getElementById('timerStatus').textContent = 'Set an interval and start';
}

function requestNotifPerms() {
  if (!('Notification' in window)) { document.getElementById('notifStatus').textContent = 'Notifications not supported in this browser.'; return; }
  Notification.requestPermission().then(p => {
    document.getElementById('notifStatus').textContent = p === 'granted' ? 'Notifications enabled. You will get break reminders.' : 'Notification permission denied. You can change this in browser settings.';
  });
}

function renderMicroExercises() {
  const micro = [
    { name: 'Wrist circles', desc: 'Rotate both wrists 10× in each direction. Any time, any place.', icon: '💪', time: '1 min' },
    { name: 'Neck tilt', desc: 'Tilt ear to shoulder gently, hold 10s each side.', icon: '🔄', time: '1 min' },
    { name: 'Seated twist', desc: 'Sit tall, twist trunk left hand on right knee. Hold 15s each side.', icon: '🌀', time: '1 min' },
    { name: 'Shoulder rolls', desc: 'Roll shoulders forward 5×, backward 5×. Release tension.', icon: '↩️', time: '30 sec' },
    { name: 'Ankle pumps', desc: 'While seated, pump ankles up and down 20×. Improves circulation.', icon: '⬆️', time: '30 sec' },
    { name: 'Eye palming', desc: 'Rub palms together, cup over closed eyes. Breathe deeply for 30s.', icon: '👁️', time: '30 sec' },
  ];
  document.getElementById('microExercises').innerHTML = micro.map(m => `
    <div class="ex-card">
      <div style="font-size:24px;margin-bottom:.5rem">${m.icon}</div>
      <div class="ex-name">${m.name}</div>
      <div class="ex-desc">${m.desc}</div>
      <span class="ex-badge ex-low">${m.time}</span>
    </div>`).join('');
}

// ─── Report ───────────────────────────────────────────────
function renderReport() {
  const u = users[currentUser];
  document.getElementById('rptDate').textContent = 'Generated: ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  let content = '';
  if (!entries.length) {
    content = '<p style="color:var(--text-2)">No data has been logged yet. Complete a daily log entry to generate a meaningful report.</p>';
  } else {
    const sorted = [...entries].sort((a, b) => a.ts - b.ts);
    const latest = entries[0];
    const avg = Math.round(entries.reduce((s, e) => s + e.risk, 0) / entries.length);
    const worst = entries.reduce((m, e) => e.risk > m.risk ? e : m, entries[0]);
    const best = entries.reduce((m, e) => e.risk < m.risk ? e : m, entries[0]);
    const low = entries.filter(e => e.risk < 35).length;
    const mod = entries.filter(e => e.risk >= 35 && e.risk < 65).length;
    const high = entries.filter(e => e.risk >= 65).length;

    // Trend analysis
    const firstRisk = sorted[0].risk;
    const lastRisk = sorted[sorted.length - 1].risk;
    const trend = lastRisk < firstRisk ? `↓ Improving (${firstRisk} → ${lastRisk})` : lastRisk > firstRisk ? `↑ Worsening (${firstRisk} → ${lastRisk})` : `→ Stable (${lastRisk})`;
    const trendColor = lastRisk < firstRisk ? 'var(--teal)' : lastRisk > firstRisk ? 'var(--red)' : 'var(--text-2)';

    content = `
      <div style="margin-bottom:1rem">
        <div style="font-weight:600;margin-bottom:.5rem">Employee information</div>
        <table style="font-size:13px;width:100%;border-collapse:collapse">
          <tr><td style="color:var(--text-2);padding:3px 0;width:160px">Name</td><td>${u.name}</td></tr>
          <tr><td style="color:var(--text-2);padding:3px 0">Role</td><td>${u.role || 'Not specified'}</td></tr>
          <tr><td style="color:var(--text-2);padding:3px 0">Report period</td><td>${sorted[0].date} – ${sorted[sorted.length - 1].date}</td></tr>
          <tr><td style="color:var(--text-2);padding:3px 0">Total entries</td><td>${entries.length} (including ${entries.filter(e => e.seeded).length} historical days)</td></tr>
        </table>
      </div>
      <div style="margin-bottom:1rem;padding-top:1rem;border-top:0.5px solid var(--border)">
        <div style="font-weight:600;margin-bottom:.5rem">Risk summary</div>
        <table style="font-size:13px;width:100%;border-collapse:collapse">
          <tr><td style="color:var(--text-2);padding:3px 0;width:160px">Current risk</td><td>${latest.risk} — ${riskLevel(latest.risk)}</td></tr>
          <tr><td style="color:var(--text-2);padding:3px 0">7-day trend</td><td style="color:${trendColor};font-weight:600">${trend}</td></tr>
          <tr><td style="color:var(--text-2);padding:3px 0">Average risk</td><td>${avg}</td></tr>
          <tr><td style="color:var(--text-2);padding:3px 0">Worst day</td><td>${worst.risk} on ${worst.date}</td></tr>
          <tr><td style="color:var(--text-2);padding:3px 0">Best day</td><td>${best.risk} on ${best.date}</td></tr>
          <tr><td style="color:var(--text-2);padding:3px 0">Low risk days</td><td>${low} (${Math.round(low / entries.length * 100)}%)</td></tr>
          <tr><td style="color:var(--text-2);padding:3px 0">Moderate risk days</td><td>${mod} (${Math.round(mod / entries.length * 100)}%)</td></tr>
          <tr><td style="color:var(--text-2);padding:3px 0">High risk days</td><td>${high} (${Math.round(high / entries.length * 100)}%)</td></tr>
        </table>
      </div>
      <div style="margin-bottom:1rem;padding-top:1rem;border-top:0.5px solid var(--border)">
        <div style="font-weight:600;margin-bottom:.5rem">Key recommendations</div>
        <ol style="font-size:13px;padding-left:1.25rem;line-height:2">
          ${avg >= 65 ? '<li>Immediate ergonomic assessment of workstation is strongly recommended</li>' : ''}
          ${latest.components?.posture > 50 ? '<li>Postural correction is a priority — consider a standing desk or lumbar support</li>' : ''}
          ${parseInt(latest.wristPain) > 4 ? '<li>Wrist pain is elevated — reduce typing load and use an ergonomic keyboard and mouse</li>' : ''}
          ${parseInt(latest.neckStrain) > 4 ? '<li>Neck strain is elevated — raise monitor height and reduce forward head posture</li>' : ''}
          ${parseInt(latest.backPain) > 4 ? '<li>Back pain is significant — core strengthening exercises and improved chair support advised</li>' : ''}
          <li>Maintain break frequency of at least every 30 minutes</li>
          <li>Aim for ≥ 30 minutes of physical activity per day</li>
          <li>Apply the 20-20-20 rule for eye health</li>
        </ol>
      </div>
      <div style="padding-top:1rem;border-top:0.5px solid var(--border);font-size:12px;color:var(--text-3)">
        This report is generated by ErgoPredict for informational purposes. It is not a substitute for professional medical advice.
        Consult an occupational health specialist for persistent pain or injury.
        Historical data (past 6 days) was pre-populated on first login to demonstrate trend analysis.
      </div>`;
  }
  document.getElementById('rptContent').innerHTML = content;
}

function generatePDF() {
  document.getElementById('pdfMsg').style.display = 'block';
  document.getElementById('pdfMsg').textContent = 'Preparing PDF… (using browser print dialog — select "Save as PDF")';
  setTimeout(() => {
    window.print();
    setTimeout(() => document.getElementById('pdfMsg').style.display = 'none', 3000);
  }, 400);
}
function printReport() { generatePDF(); }

// ─── Boot ──────────────────────────────────────────────────
resetTimer();
