const COMMON_SUBJECTS = [
  'التربية الإسلامية',
  'اللغة العربية',
  'اللغة الإنكليزية',
  'الرياضيات',
  'الطبيعيات'
];

const DEPARTMENT_SUBJECTS = {
  'الكهرباء': ['علوم الكهرباء', 'التدريب العملي', 'الرسم الصناعي'],
  'التبريد والتكييف': ['علوم التكييف', 'التدريب العملي للتبريد', 'الرسم الصناعي'],
  'الصناعة والميكانيك': ['الميكانيك الهندسي', 'التدريب العملي', 'الرسم الصناعي'],
  'الحاسبات': ['معمارية الحاسوب', 'البرمجة والتطبيقات', 'صيانة الحاسوب']
};

const DEFAULT_QUESTIONS = [
  { id: 'q1', subject: 'علوم الكهرباء', text: 'وحدة قياس التيار الكهربائي في النظام الدولي هي:', options: ['الفولت', 'الأمبير', 'الأوم', 'الواط'], correct: 1 },
  { id: 'q2', subject: 'علوم الكهرباء', text: 'عند ربط مقاومتين متساويتين على التوازي فإن المقاومة المكافئة تساوي:', options: ['ضعف إحداهما', 'نصف إحداهما', 'مجموعهما', 'صفراً'], correct: 1 },
  { id: 'q3', subject: 'الرياضيات', text: 'مشتقة الدالة الثابتة تساوي:', options: ['1', 'نفس الثابت', '0', 'غير معرفة'], correct: 2 },
  { id: 'q4', subject: 'الطبيعيات', text: 'تُقاس القدرة الكهربائية بوحدة:', options: ['الجول', 'الواط', 'الكولوم', 'الهرتز'], correct: 1 },
  { id: 'q5', subject: 'علوم التكييف', text: 'الجزء المسؤول عن رفع ضغط ودرجة حرارة وسيط التبريد هو:', options: ['المبخر', 'المكثف', 'الضاغط', 'صمام التمدد'], correct: 2 },
  { id: 'q6', subject: 'معمارية الحاسوب', text: 'وحدة الحساب والمنطق في المعالج تُختصر بـ:', options: ['RAM', 'ALU', 'ROM', 'BIOS'], correct: 1 }
];

const DEFAULT_LECTURES = [
  { title: 'مراجعة الفصل الأول — أساسيات الدوائر', subject: 'علوم الكهرباء', duration: '35 دقيقة' },
  { title: 'قواعد اللغة العربية — أسلوب الاستفهام', subject: 'اللغة العربية', duration: '40 دقيقة' },
  { title: 'حلول وزارية — التفاضل والتكامل', subject: 'الرياضيات', duration: '45 دقيقة' }
];

const SHOP_ITEMS = [
  { id: 'theme_nebula', name: 'ثيم سديم الذهب', cost: 60 },
  { id: 'badge_star', name: 'وسام المثابرة الذهبي', cost: 45 },
  { id: 'farm_greenhouse', name: 'بيت زجاجي للمزرعة', cost: 80 }
];

let sb = null;
if (window.APP_CONFIG && window.APP_CONFIG.SUPABASE_URL && window.APP_CONFIG.SUPABASE_ANON_KEY && window.supabase) {
  sb = window.supabase.createClient(window.APP_CONFIG.SUPABASE_URL, window.APP_CONFIG.SUPABASE_ANON_KEY);
}

let authMode = 'login';
let currentUser = null;
let activeExamQuestions = [];
let examTimerInt = null;
let focusTimerInt = null;
let focusRemaining = 1800;

const localDB = JSON.parse(localStorage.getItem('majarati_full_db') || 'null') || {
  questions: DEFAULT_QUESTIONS,
  schedule: [{ subject: 'مراجعة علوم الكهرباء', time: '16:00' }],
  attempts: [],
  ledger: [{ delta: 120, reason: 'رصيد ترحيبي', time: 'الآن' }],
  auditLogs: [],
  ownedItems: [],
  world: { planet: 1, farm: 1, house: 1 },
  stars: 120,
  dept: 'الكهرباء',
  name: 'طالب السادس المهني',
  role: 'student',
  devView: false
};

function persistLocal() {
  localStorage.setItem('majarati_full_db', JSON.stringify(localDB));
}

function switchAuthTab(mode) {
  authMode = mode;
  document.getElementById('btnTabLogin').classList.toggle('active', mode === 'login');
  document.getElementById('btnTabSignup').classList.toggle('active', mode === 'signup');
  document.getElementById('signupExtra').classList.toggle('hidden', mode === 'login');
}

async function handleAuthSubmit() {
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPass').value;
  const msgEl = document.getElementById('authMsg');
  msgEl.textContent = '';

  if (!email || !password) {
    msgEl.textContent = 'يرجى إدخال البريد الإلكتروني وكلمة المرور.';
    return;
  }

  if (!sb) {
    msgEl.textContent = 'مفاتيح Supabase غير مضافة في config.js بعد — استخدم الدخول التجريبي أو أضف المفاتيح.';
    return;
  }

  if (authMode === 'signup') {
    const name = document.getElementById('authName').value.trim() || 'طالب جديد';
    const dept = document.getElementById('authDept').value;
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: { data: { display_name: name, department: dept } }
    });
    if (error) { msgEl.textContent = error.message; return; }
    if (data.session && data.user) {
      msgEl.className = 'ok';
      msgEl.textContent = 'تم إنشاء الحساب والدخول بنجاح.';
      await loadProfileFromSupabase(data.user);
    } else {
      msgEl.className = 'ok';
      msgEl.textContent = 'تم إنشاء الحساب. يمكنك الآن تسجيل الدخول مباشرة.';
    }
  } else {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) { msgEl.textContent = error.message; return; }
    await loadProfileFromSupabase(data.user);
  }
}

async function loadProfileFromSupabase(user) {
  currentUser = user;
  const { data: profile } = await sb.from('profiles').select('*').eq('id', user.id).single();
  if (profile) {
    localDB.name = profile.display_name;
    localDB.role = profile.role; // 'owner' أو 'student' من الخادم فقط
    localDB.stars = Number(profile.stars_balance || 0);
  }
  enterApp();
}

function enterDemoMode() {
  currentUser = { id: 'demo-user' };
  localDB.role = 'owner'; // لتجربة التبديل بين وضع الطالب والمطور محلياً
  enterApp();
}

function enterApp() {
  document.getElementById('authScreen').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
  initUI();
}

async function logoutUser() {
  if (sb) await sb.auth.signOut();
  location.reload();
}

function initUI() {
  const deptSel = document.getElementById('deptSelect');
  deptSel.innerHTML = Object.keys(DEPARTMENT_SUBJECTS)
    .map(d => `<option value="${d}" ${d === localDB.dept ? 'selected' : ''}>${d}</option>`).join('');

  const modeBtn = document.getElementById('modeToggleBtn');
  if (localDB.role === 'owner') {
    modeBtn.classList.remove('hidden');
  } else {
    modeBtn.classList.add('hidden');
    localDB.devView = false;
  }

  renderAll();
}

function toggleDevMode() {
  if (localDB.role !== 'owner') return;
  localDB.devView = !localDB.devView;
  persistLocal();
  renderAll();
}

function changeDepartment(dept) {
  localDB.dept = dept;
  persistLocal();
  renderAll();
}

function switchTab(tab, btn) {
  document.querySelectorAll('main section').forEach(s => s.classList.add('hidden'));
  document.getElementById('tab-' + tab).classList.remove('hidden');
  document.querySelectorAll('.bottom-nav button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}

function renderAll() {
  document.getElementById('starsBadge').textContent = `★ ${localDB.stars}`;
  document.getElementById('currentDeptBadge').textContent = localDB.dept;
  document.getElementById('headerSub').textContent = `مرحباً ${localDB.name}`;
  document.getElementById('modeToggleBtn').textContent = localDB.devView ? 'وضع الطالب' : 'وضع المطور';
  document.getElementById('developerPanel').classList.toggle('hidden', !(localDB.role === 'owner' && localDB.devView));

  const spec = DEPARTMENT_SUBJECTS[localDB.dept] || [];
  document.getElementById('commonSubjectsGrid').innerHTML = COMMON_SUBJECTS
    .map(s => `<div class="subject-tile"><strong>${s}</strong><div class="muted" style="font-size:0.78rem;">مادة مشتركة</div></div>`).join('');
  document.getElementById('specSubjectsGrid').innerHTML = spec
    .map(s => `<div class="subject-tile"><strong>${s}</strong><div class="muted" style="font-size:0.78rem;">تخصص ${localDB.dept}</div></div>`).join('');

  const allowedSubjects = [...COMMON_SUBJECTS, ...spec];
  const subjOptions = allowedSubjects.map(s => `<option value="${s}">${s}</option>`).join('');
  document.getElementById('examSubjectSelect').innerHTML = subjOptions;
  document.getElementById('devQSubject').innerHTML = subjOptions;

  const deptQuestions = localDB.questions.filter(q => allowedSubjects.includes(q.subject));
  document.getElementById('bankCountBadge').textContent = `${deptQuestions.length} سؤال متاح لقسمك`;

  document.getElementById('progressSummary').textContent =
    `الامتحانات المنجزة: ${localDB.attempts.length} | الرصيد: ${localDB.stars} ★`;

  document.getElementById('attemptsHistory').innerHTML = localDB.attempts.length
    ? localDB.attempts.map(a => `<div class="log-row"><span>${a.subject} (${a.score}/${a.total})</span><span class="muted">${a.time}</span></div>`).join('')
    : '<p class="muted">لا توجد محاولات مسجلة بعد.</p>';

  document.getElementById('lecturesList').innerHTML = DEFAULT_LECTURES
    .map(l => `<div class="log-row"><span>${l.title} <small class="muted">(${l.subject})</small></span><span class="pill">${l.duration}</span></div>`).join('');

  document.getElementById('scheduleList').innerHTML = localDB.schedule
    .map((item, i) => `<div class="log-row"><span>⏰ ${item.subject} — ${item.time}</span><button class="ghost" onclick="removeSchedule(${i})">حذف</button></div>`).join('');

  document.getElementById('planetDesc').textContent = `المستوى ${localDB.world.planet} — مرافق فضائية مطورة`;
  document.getElementById('farmDesc').textContent = `المستوى ${localDB.world.farm} — محاصيل وأشجار`;
  document.getElementById('houseDesc').textContent = `المستوى ${localDB.world.house} — غرف وتوسعات`;

  document.getElementById('shopGrid').innerHTML = SHOP_ITEMS.map(it => {
    const owned = localDB.ownedItems.includes(it.id);
    return `<div class="subject-tile">
      <strong>${it.name}</strong>
      <p class="muted" style="font-size:0.8rem;">التكلفة: ${it.cost} ★</p>
      <button class="${owned ? 'ghost' : 'primary'}" ${owned ? 'disabled' : ''} onclick="buyShopItem('${it.id}', ${it.cost}, '${it.name}')">
        ${owned ? 'مملوك ✓' : 'شراء'}
      </button>
    </div>`;
  }).join('');

  const board = [
    { name: localDB.name + ' (أنت)', stars: localDB.stars },
    { name: 'سجاد كريم', stars: 340 },
    { name: 'مريم عادل', stars: 290 },
    { name: 'مصطفى حيدر', stars: 215 }
  ].sort((a, b) => b.stars - a.stars);

  document.getElementById('leaderboardList').innerHTML = board
    .map((u, idx) => `<div class="log-row"><span>#${idx + 1} ${u.name}</span><span class="pill">★ ${u.stars}</span></div>`).join('');

  document.getElementById('starLedgerList').innerHTML = localDB.ledger
    .map(l => `<div class="log-row"><span>${l.reason}</span><span class="${l.delta >= 0 ? 'ok' : 'bad'}">${l.delta >= 0 ? '+' : ''}${l.delta} ★</span></div>`).join('');

  document.getElementById('auditLogsList').innerHTML = localDB.auditLogs
    .map(a => `<div class="log-row"><span>${a.action}</span><span class="muted">${a.time}</span></div>`).join('');
}

function recordStars(delta, reason) {
  localDB.stars = Math.max(0, localDB.stars + delta);
  localDB.ledger.unshift({ delta, reason, time: new Date().toLocaleTimeString('ar-IQ') });
  persistLocal();
  renderAll();
}

function startGeneratedExam() {
  const subject = document.getElementById('examSubjectSelect').value;
  const count = Number(document.getElementById('examCountSelect').value);
  const pool = localDB.questions.filter(q => q.subject === subject);
  const fallbackPool = pool.length ? pool : localDB.questions;
  activeExamQuestions = fallbackPool.slice(0, count);

  document.getElementById('activeExamBox').classList.remove('hidden');
  document.getElementById('examResultBox').innerHTML = '';
  document.getElementById('examTitleText').textContent = `اختبار: ${subject}`;

  document.getElementById('examQuestionsList').innerHTML = activeExamQuestions.map((q, idx) => `
    <div class="q-box">
      <div><strong>${idx + 1}. ${q.text}</strong></div>
      ${q.options.map((o, oi) => `
        <label class="opt-row">
          <input type="radio" name="ans_${idx}" value="${oi}" /> ${o}
        </label>
      `).join('')}
    </div>
  `).join('');

  clearInterval(examTimerInt);
  let sec = activeExamQuestions.length * 60;
  examTimerInt = setInterval(() => {
    sec = Math.max(0, sec - 1);
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    document.getElementById('examTimerText').textContent = `${m}:${s}`;
    if (sec === 0) { clearInterval(examTimerInt); submitExam(); }
  }, 1000);
}

function submitExam() {
  clearInterval(examTimerInt);
  let score = 0;
  const details = activeExamQuestions.map((q, idx) => {
    const chosen = Number(document.querySelector(`input[name="ans_${idx}"]:checked`)?.value ?? -1);
    const ok = chosen === q.correct;
    if (ok) score++;
    return `<div class="${ok ? 'ok' : 'bad'}">س${idx + 1}: ${ok ? 'إجابة صحيحة' : 'خطأ — الصحيح: ' + q.options[q.correct]}</div>`;
  });

  const subject = document.getElementById('examSubjectSelect').value;
  localDB.attempts.unshift({ subject, score, total: activeExamQuestions.length, time: new Date().toLocaleTimeString('ar-IQ') });
  const earned = score * 10;
  recordStars(earned, `اجتياز اختبار ${subject} (${score}/${activeExamQuestions.length})`);

  document.getElementById('activeExamBox').classList.add('hidden');
  document.getElementById('examResultBox').innerHTML =
    `<div class="inner-card"><strong>النتيجة النهائية: ${score} من ${activeExamQuestions.length} (+${earned} ★)</strong>${details.join('')}</div>`;
}

function resetFocusTimer() {
  clearInterval(focusTimerInt);
  focusRemaining = Number(document.getElementById('focusDuration').value) * 60;
  updateFocusText();
}
function startFocusTimer() {
  clearInterval(focusTimerInt);
  focusTimerInt = setInterval(() => {
    focusRemaining = Math.max(0, focusRemaining - 1);
    updateFocusText();
    if (focusRemaining === 0) { clearInterval(focusTimerInt); finishFocusSession(); }
  }, 1000);
}
function updateFocusText() {
  const m = String(Math.floor(focusRemaining / 60)).padStart(2, '0');
  const s = String(focusRemaining % 60).padStart(2, '0');
  document.getElementById('focusTimerDisplay').textContent = `${m}:${s}`;
}
function finishFocusSession() {
  clearInterval(focusTimerInt);
  recordStars(15, 'إكمال جلسة تركيز دراسية');
  resetFocusTimer();
}

function addScheduleItem() {
  const subject = document.getElementById('schedSubject').value.trim();
  const time = document.getElementById('schedTime').value;
  if (!subject) return;
  localDB.schedule.push({ subject, time });
  document.getElementById('schedSubject').value = '';
  persistLocal();
  renderAll();
}
function removeSchedule(idx) {
  localDB.schedule.splice(idx, 1);
  persistLocal();
  renderAll();
}

function upgradeWorld(type, cost) {
  if (localDB.stars < cost) return alert('رصيد النجوم غير كافٍ.');
  localDB.world[type] += 1;
  recordStars(-cost, `تطوير ${type} إلى المستوى ${localDB.world[type]}`);
}

function buyShopItem(id, cost, name) {
  if (localDB.stars < cost) return alert('رصيد النجوم غير كافٍ.');
  localDB.ownedItems.push(id);
  recordStars(-cost, `شراء من المتجر: ${name}`);
}

function devAddQuestion() {
  if (localDB.role !== 'owner') return;
  const subject = document.getElementById('devQSubject').value;
  const text = document.getElementById('devQText').value.trim();
  const options = [0, 1, 2, 3].map(i => document.getElementById('devOpt' + i).value.trim());
  const correct = Number(document.getElementById('devCorrect').value);
  if (!text || options.some(o => !o)) return alert('يرجى ملء نص السؤال والخيارات الأربعة.');

  localDB.questions.unshift({ id: 'q_' + Date.now(), subject, text, options, correct });
  localDB.auditLogs.unshift({ action: `إضافة سؤال في ${subject}`, time: new Date().toLocaleTimeString('ar-IQ') });
  document.getElementById('devQText').value = '';
  [0, 1, 2, 3].forEach(i => document.getElementById('devOpt' + i).value = '');
  persistLocal();
  renderAll();
}

function importQuestionsFromTxt(evt) {
  if (localDB.role !== 'owner') return;
  const file = evt.target.files[0];
  if (!file) return;
  const subject = document.getElementById('devQSubject').value;
  const reader = new FileReader();
  reader.onload = () => {
    const lines = reader.result.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let added = 0;
    lines.forEach(line => {
      const parts = line.split('|').map(p => p.trim());
      if (parts.length >= 6) {
        const correct = Math.min(3, Math.max(0, Number(parts[5]) - 1));
        localDB.questions.unshift({
          id: 'imp_' + Date.now() + '_' + added,
          subject,
          text: parts[0],
          options: [parts[1], parts[2], parts[3], parts[4]],
          correct
        });
        added++;
      }
    });
    localDB.auditLogs.unshift({ action: `استيراد ${added} سؤال من ملف TXT`, time: new Date().toLocaleTimeString('ar-IQ') });
    persistLocal();
    renderAll();
    alert(`تم استيراد ${added} سؤال بنجاح.`);
  };
  reader.readAsText(file, 'UTF-8');
}

function devGrantStars() {
  if (localDB.role !== 'owner') return;
  const delta = Number(document.getElementById('devStarsDelta').value || 0);
  if (!delta) return;
  localDB.auditLogs.unshift({ action: `تعديل نجوم إداري (${delta})`, time: new Date().toLocaleTimeString('ar-IQ') });
  recordStars(delta, 'تعديل إداري من لوحة المطور');
}


/* ===== إضافات الإصدار المطوّر ===== */
let enhancedFocus = {
  sessionId: null, active: false, paused: false, phase: 'study',
  breakRemaining: 300, plannedMinutes: 30, studiedSeconds: 0,
  rewardRate: 10, cancelFee: 2, finished: false
};
let giftSearchTimer = null;
let selectedGiftStudent = null;
const FOCUS_STORE_ITEMS = [
  {id:'focus_emerald',name:'غابة الزمرد',cost:0,art:'forest',kind:'خلفية ثابتة'},
  {id:'focus_nebula',name:'سديم المجرات',cost:100,art:'nebula',kind:'خلفية ثابتة'},
  {id:'focus_ocean',name:'هدوء المحيط',cost:150,art:'ocean',kind:'خلفية متحركة'},
  {id:'focus_golden',name:'المدار الذهبي',cost:200,art:'gold',kind:'ساعة رقمية'}
];

function enhancedIsOwner(){ return !!(currentUser && localDB.role === 'owner' && currentUser.id !== 'demo-user'); }
function renderEnhancedFeatures(){
  const badge=document.getElementById('starsBadge');
  if(badge && localDB.role==='owner') badge.textContent='★ ∞';
  const store=document.getElementById('focusStoreGrid');
  if(store){
    store.innerHTML=FOCUS_STORE_ITEMS.map(item=>{
      const owned=(localDB.ownedItems||[]).includes(item.id);
      return `<div class="focus-store-item">
        <div class="focus-store-art art-${item.art}"></div>
        <strong>${item.name}</strong><p>${item.kind} · ${item.cost===0?'مجاني':item.cost+' ★'}</p>
        <button class="${owned?'ghost':'primary'}" ${owned?'disabled':''} onclick="buyFocusStoreItem('${item.id}')">${owned?'مملوك ✓':item.cost===0?'إضافة مجاناً':'معاينة وشراء'}</button>
      </div>`;
    }).join('');
  }
  const gift=document.querySelector('.developer-gift-card');
  if(gift) gift.classList.toggle('hidden',!enhancedIsOwner() && localDB.role!=='owner');
}
const baseRenderAll = renderAll;
renderAll = function(){ baseRenderAll(); renderEnhancedFeatures(); };

const baseRecordStars = recordStars;
recordStars = function(delta,reason){
  if(localDB.role==='owner'){ 
    localDB.ledger.unshift({delta:0,reason:reason+' (حساب المطور غير محدود)',time:new Date().toLocaleTimeString('ar-IQ')});
    persistLocal(); renderAll(); return;
  }
  return baseRecordStars(delta,reason);
};

function resetFocusTimer(){
  if(enhancedFocus.active) return;
  clearInterval(focusTimerInt);
  focusRemaining=Number(document.getElementById('focusDuration').value)*60;
  enhancedFocus.plannedMinutes=Number(document.getElementById('focusDuration').value);
  enhancedFocus.phase='study'; enhancedFocus.breakRemaining=300;
  enhancedFocus.studiedSeconds=0; enhancedFocus.paused=false; enhancedFocus.finished=false;
  updateFocusText();
  const phase=document.getElementById('focusPhaseLabel');
  if(phase) phase.textContent='جاهز للدراسة · 25 دقيقة دراسة / 5 دقائق استراحة';
  const pause=document.getElementById('focusPauseBtn'); if(pause) pause.textContent='إيقاف مؤقت';
}
function updateFocusText(){
  const sec=enhancedFocus.phase==='break'?enhancedFocus.breakRemaining:focusRemaining;
  const m=String(Math.floor(Math.max(0,sec)/60)).padStart(2,'0');
  const s=String(Math.max(0,sec)%60).padStart(2,'0');
  const display=document.getElementById('focusTimerDisplay');
  if(display) display.textContent=`${m}:${s}`;
}
async function startFocusTimer(){
  if(enhancedFocus.active && enhancedFocus.paused){ pauseFocusSession(); return; }
  if(enhancedFocus.active) return;
  enhancedFocus.plannedMinutes=Number(document.getElementById('focusDuration').value);
  focusRemaining=enhancedFocus.plannedMinutes*60;
  enhancedFocus.active=true; enhancedFocus.paused=false; enhancedFocus.phase='study';
  enhancedFocus.studiedSeconds=0; enhancedFocus.finished=false;
  if(sb && currentUser && currentUser.id!=='demo-user'){
    const {data,error}=await sb.rpc('focus_start_session',{p_planned_minutes:enhancedFocus.plannedMinutes});
    if(error){enhancedFocus.active=false;alert('تعذر بدء الجلسة: '+error.message);return;}
    enhancedFocus.sessionId=data;
  }
  const phase=document.getElementById('focusPhaseLabel');
  if(phase) phase.textContent='جلسة دراسة نشطة · ركّز حتى تبدأ الاستراحة';
  clearInterval(focusTimerInt);
  focusTimerInt=setInterval(()=>{
    if(enhancedFocus.paused) return;
    if(enhancedFocus.phase==='study'){
      focusRemaining=Math.max(0,focusRemaining-1);
      enhancedFocus.studiedSeconds++;
      if(enhancedFocus.studiedSeconds>0 && enhancedFocus.studiedSeconds%1500===0 && focusRemaining>0){
        enhancedFocus.phase='break'; enhancedFocus.breakRemaining=300;
        if(phase) phase.textContent='وقت الاستراحة · 5 دقائق';
      }
      if(focusRemaining===0){clearInterval(focusTimerInt);finishFocusSession();}
    }else{
      enhancedFocus.breakRemaining=Math.max(0,enhancedFocus.breakRemaining-1);
      if(enhancedFocus.breakRemaining===0){
        enhancedFocus.phase='study';
        if(phase) phase.textContent='عادت جلسة الدراسة · بالتوفيق';
      }
    }
    updateFocusText();
  },1000);
}
function pauseFocusSession(){
  if(!enhancedFocus.active) return;
  enhancedFocus.paused=!enhancedFocus.paused;
  const btn=document.getElementById('focusPauseBtn');
  if(btn) btn.textContent=enhancedFocus.paused?'متابعة الدراسة':'إيقاف مؤقت';
  const phase=document.getElementById('focusPhaseLabel');
  if(phase) phase.textContent=enhancedFocus.paused?'الجلسة متوقفة مؤقتاً':'الجلسة مستمرة';
}
async function finishFocusSession(){
  if(!enhancedFocus.active || enhancedFocus.finished) return;
  clearInterval(focusTimerInt); enhancedFocus.finished=true; enhancedFocus.active=false;
  let earned=Math.floor((enhancedFocus.studiedSeconds/3600)*enhancedFocus.rewardRate);
  if(enhancedFocus.plannedMinutes>=60) earned=Math.max(1,earned);
  if(sb && currentUser && currentUser.id!=='demo-user' && enhancedFocus.sessionId){
    const {data,error}=await sb.rpc('focus_complete_session',{p_session_id:enhancedFocus.sessionId,p_studied_seconds:enhancedFocus.studiedSeconds});
    if(error){alert('انتهت الجلسة لكن تعذر تسجيل المكافأة على الخادم: '+error.message);return;}
    earned=Number(data||0);
    await loadProfileFromSupabase(currentUser);
  }else if(localDB.role!=='owner'){
    recordStars(earned,`إكمال جلسة تركيز (${enhancedFocus.plannedMinutes} دقيقة)`);
  }
  const phase=document.getElementById('focusPhaseLabel');
  if(phase) phase.textContent=`أحسنت! اكتملت الجلسة وحصلت على ${localDB.role==='owner'?'∞':earned} نجمة`;
  enhancedFocus.sessionId=null;
  focusRemaining=Number(document.getElementById('focusDuration').value)*60;
  updateFocusText();
}
async function cancelFocusSession(){
  if(!enhancedFocus.active) return alert('لا توجد جلسة نشطة لإلغائها.');
  if(!confirm(`هل تريد إلغاء الجلسة؟ سيتم خصم ${enhancedFocus.cancelFee} نجمتين إذا كان رصيدك يسمح.`)) return;
  clearInterval(focusTimerInt);
  if(sb && currentUser && currentUser.id!=='demo-user' && enhancedFocus.sessionId){
    const {error}=await sb.rpc('focus_cancel_session',{p_session_id:enhancedFocus.sessionId});
    if(error){alert('تعذر تسجيل الإلغاء: '+error.message);return;}
    await loadProfileFromSupabase(currentUser);
  }else if(localDB.role!=='owner'){
    recordStars(-enhancedFocus.cancelFee,'إلغاء جلسة تركيز قبل الإكمال');
  }
  enhancedFocus.active=false; enhancedFocus.paused=false; enhancedFocus.sessionId=null;
  enhancedFocus.phase='study'; enhancedFocus.finished=true;
  const phase=document.getElementById('focusPhaseLabel');
  if(phase) phase.textContent='تم إلغاء الجلسة. يمكنك بدء جلسة جديدة عندما تكون مستعداً.';
  resetFocusTimer();
}
async function buyFocusStoreItem(id){
  const item=FOCUS_STORE_ITEMS.find(x=>x.id===id); if(!item) return;
  if((localDB.ownedItems||[]).includes(id)) return;
  if(!confirm(`معاينة: ${item.name}\nالسعر: ${item.cost===0?'مجاني':item.cost+' نجمة'}\nهل تريد المتابعة؟`)) return;
  if(sb && currentUser && currentUser.id!=='demo-user'){
    const {error}=await sb.rpc('purchase_focus_item',{p_item_id:id});
    if(error){alert('تعذر إتمام الشراء: '+error.message);return;}
    await loadProfileFromSupabase(currentUser);
  }else{
    if(localDB.role!=='owner' && localDB.stars<item.cost) return alert('رصيد النجوم غير كافٍ.');
    if(localDB.role!=='owner') recordStars(-item.cost,`شراء تصميم تركيز: ${item.name}`);
  }
  localDB.ownedItems=localDB.ownedItems||[]; if(!localDB.ownedItems.includes(id)) localDB.ownedItems.push(id); persistLocal(); renderAll();
}
async function searchGiftStudents(){
  if(localDB.role!=='owner') return;
  clearTimeout(giftSearchTimer);
  const term=(document.getElementById('giftStudentSearch')?.value||'').trim();
  const results=document.getElementById('giftStudentResults');
  if(term.split(/\\s+/).filter(Boolean).length<3){if(results) results.innerHTML='<p class="muted">اكتب الاسم الثلاثي للطالب حتى تظهر النتائج.</p>';selectedGiftStudent=null;return;}
  giftSearchTimer=setTimeout(async()=>{
    if(!sb || !currentUser || currentUser.id==='demo-user'){
      if(results) results.innerHTML='<p class="muted">البحث عن الطلاب يتطلب تسجيل دخول المطور عبر Supabase.</p>';
      return;
    }
    const {data,error}=await sb.from('profiles').select('id,display_name,department,stars_balance').eq('role','student').ilike('display_name',`%${term}%`).limit(10);
    if(error){results.innerHTML='<p class="bad">تعذر البحث. تأكد من تشغيل تحديث قاعدة البيانات.</p>';return;}
    results.innerHTML=(data||[]).map(u=>`<div class="gift-result"><div><strong>${escapeHtml(u.display_name)}</strong><small>${escapeHtml(u.department||'')} · ★ ${Number(u.stars_balance||0)}</small></div><button class="primary" onclick="selectGiftStudent('${u.id}','${escapeJs(u.display_name)}')">اختيار</button></div>`).join('') || '<p class="muted">لا توجد نتائج مطابقة.</p>';
  },350);
}
function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function escapeJs(v){return String(v??'').replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/[\r\n]/g,' ');}
function selectGiftStudent(id,name){
  selectedGiftStudent={id,name};
  const s=document.getElementById('giftStatus'); if(s) s.textContent=`الطالب المحدد: ${name}`;
}
async function giftStarsToStudent(){
  if(localDB.role!=='owner' || !selectedGiftStudent) return alert('اختر طالباً من نتائج البحث أولاً.');
  const amount=Math.floor(Number(document.getElementById('giftStarsAmount').value));
  if(!Number.isFinite(amount)||amount<1) return alert('أدخل عدداً صحيحاً من النجوم.');
  if(!sb || !currentUser || currentUser.id==='demo-user') return alert('الإهداء الحقيقي يحتاج اتصال Supabase وحساب المطور.');
  const {data,error}=await sb.rpc('gift_stars_to_student',{p_student_id:selectedGiftStudent.id,p_amount:amount,p_reason:'هدية من المطور'});
  if(error) return alert('تعذر إرسال الهدية: '+error.message);
  document.getElementById('giftStatus').textContent=`تم إهداء ${amount} نجمة إلى ${selectedGiftStudent.name}.`;
  document.getElementById('giftStudentSearch').value='';
  document.getElementById('giftStudentResults').innerHTML='';
  selectedGiftStudent=null;
}
function saveFocusRewardSettings(){
  if(localDB.role!=='owner') return;
  const rate=Math.max(1,Math.min(100,Number(document.getElementById('focusStarsPerHour').value)||10));
  const fee=Math.max(0,Math.min(20,Number(document.getElementById('focusCancelFee').value)||0));
  localDB.focusRewardRate=rate; localDB.focusCancelFee=fee;
  enhancedFocus.rewardRate=rate; enhancedFocus.cancelFee=fee;
  persistLocal(); alert('تم حفظ إعدادات المكافآت على هذا الجهاز.');
}
function initWorld3D(){
  const host=document.getElementById('worldScene');
  if(!host || !window.THREE || host.dataset.ready) return;
  host.dataset.ready='1';
  const canvas=document.createElement('canvas');
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:2';
  host.appendChild(canvas);
  try{
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(42,host.clientWidth/host.clientHeight,.1,100);
    camera.position.set(0,1.2,5.4);
    const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
    renderer.setSize(host.clientWidth,host.clientHeight,false);
    scene.add(new THREE.AmbientLight(0xffffff,1.5));
    const light=new THREE.PointLight(0xffd88a,28); light.position.set(2,3,4); scene.add(light);
    const planet=new THREE.Mesh(new THREE.SphereGeometry(1,48,48),new THREE.MeshStandardMaterial({color:0x267f79,roughness:.72,metalness:.12}));
    planet.position.set(0,.6,0); scene.add(planet);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(1.35,.025,8,100),new THREE.MeshStandardMaterial({color:0xd8bd78,metalness:.7,roughness:.35}));
    ring.position.copy(planet.position); ring.rotation.x=1.18; ring.rotation.y=.2; scene.add(ring);
    const ground=new THREE.Mesh(new THREE.CylinderGeometry(2.4,2.8,.28,48),new THREE.MeshStandardMaterial({color:0x174638,roughness:1}));
    ground.position.y=-1.15; scene.add(ground);
    const house=new THREE.Group();
    const base=new THREE.Mesh(new THREE.BoxGeometry(.72,.48,.58),new THREE.MeshStandardMaterial({color:0x9c8058}));
    base.position.y=-.68; house.add(base);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(.58,.42,4),new THREE.MeshStandardMaterial({color:0xd5b978}));
    roof.position.y=-.22; roof.rotation.y=Math.PI/4; house.add(roof); house.position.x=1.25; scene.add(house);
    for(let i=0;i<3;i++){
      const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,.35,8),new THREE.MeshStandardMaterial({color:0x76502e}));
      trunk.position.set(-1.35+i*.25,-.82,0); scene.add(trunk);
      const crown=new THREE.Mesh(new THREE.SphereGeometry(.22,12,12),new THREE.MeshStandardMaterial({color:0x3f9166}));
      crown.position.set(-1.35+i*.25,-.53,0); scene.add(crown);
    }
    const starsGeo=new THREE.BufferGeometry(),positions=[];
    for(let i=0;i<240;i++) positions.push((Math.random()-.5)*9,(Math.random()-.5)*5,(Math.random()-.5)*5-1);
    starsGeo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    scene.add(new THREE.Points(starsGeo,new THREE.PointsMaterial({color:0xf4dfaa,size:.025})));
    const animate=()=>{if(!document.body.contains(canvas))return;planet.rotation.y+=.0025;ring.rotation.z+=.001;renderer.render(scene,camera);requestAnimationFrame(animate);};
    animate();
    new ResizeObserver(()=>{if(!host.clientWidth)return;camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();renderer.setSize(host.clientWidth,host.clientHeight,false);}).observe(host);
  }catch(e){console.warn('3D preview fallback',e);}
}
const baseInitUI=initUI;
initUI=function(){baseInitUI(); enhancedFocus.rewardRate=localDB.focusRewardRate||10; enhancedFocus.cancelFee=localDB.focusCancelFee??2; initWorld3D(); renderEnhancedFeatures();};
const baseLoadProfile=loadProfileFromSupabase;
loadProfileFromSupabase=async function(user){
  await baseLoadProfile(user);
  enhancedFocus.rewardRate=localDB.focusRewardRate||10;
  enhancedFocus.cancelFee=localDB.focusCancelFee??2;
  renderEnhancedFeatures();
};
window.addEventListener('beforeunload',()=>{
  if(enhancedFocus.active && !enhancedFocus.finished && sb && enhancedFocus.sessionId){
    // الخادم يحتفظ بالجلسة نشطة؛ لا يُسجل خصم مكرر بسبب إعادة تحميل الصفحة.
  }
});


/* تصحيح تحميل الحساب ومزامنة بيانات العالم */
loadProfileFromSupabase = async function(user){
  currentUser=user;
  const {data:profile,error}=await sb.from('profiles').select('id,display_name,role,department,stars_balance').eq('id',user.id).single();
  const msg=document.getElementById('authMsg');
  if(error || !profile){
    if(msg) msg.textContent='تم تسجيل الدخول، لكن ملف الحساب غير موجود في قاعدة البيانات. شغّل ملف SQL المرفق ثم أعد المحاولة.';
    return;
  }
  localDB.name=profile.display_name;
  localDB.role=profile.role;
  localDB.dept=profile.department;
  localDB.stars=Number(profile.stars_balance||0);
  const {data:world}=await sb.from('user_worlds').select('planet_level,farm_level,house_level,owned_items').eq('user_id',user.id).maybeSingle();
  if(world){
    localDB.world={planet:world.planet_level,farm:world.farm_level,house:world.house_level};
    localDB.ownedItems=Array.isArray(world.owned_items)?world.owned_items:[];
  }
  const {data:settings}=await sb.from('focus_settings').select('stars_per_hour,cancel_fee').eq('id',1).maybeSingle();
  if(settings){
    enhancedFocus.rewardRate=settings.stars_per_hour;
    enhancedFocus.cancelFee=settings.cancel_fee;
    localDB.focusRewardRate=settings.stars_per_hour;
    localDB.focusCancelFee=settings.cancel_fee;
  }
  persistLocal();
  enterApp();
};
saveFocusRewardSettings = async function(){
  if(localDB.role!=='owner') return;
  const rate=Math.max(1,Math.min(100,Number(document.getElementById('focusStarsPerHour').value)||10));
  const fee=Math.max(0,Math.min(20,Number(document.getElementById('focusCancelFee').value)||0));
  if(sb && currentUser && currentUser.id!=='demo-user'){
    const {error}=await sb.rpc('update_focus_settings',{p_stars_per_hour:rate,p_cancel_fee:fee});
    if(error) return alert('تعذر حفظ الإعدادات: '+error.message);
  }
  localDB.focusRewardRate=rate; localDB.focusCancelFee=fee;
  enhancedFocus.rewardRate=rate; enhancedFocus.cancelFee=fee;
  persistLocal(); alert('تم حفظ إعدادات مكافآت التركيز.');
};
const baseSwitchTabEnhanced=switchTab;
switchTab=async function(tab,btn){
  if(enhancedFocus.active && tab!=='focus'){
    if(!confirm('الخروج من جلسة التركيز سيعدّ إلغاءً للجلسة وتُطبّق عقوبة الإلغاء. هل تريد المتابعة؟')) return;
    await cancelFocusSession();
  }
  return baseSwitchTabEnhanced(tab,btn);
};
const baseLogoutEnhanced=logoutUser;
logoutUser=async function(){
  if(enhancedFocus.active){
    if(!confirm('لديك جلسة تركيز نشطة. الخروج سيلغيها ويطبّق خصم الإلغاء. هل تريد المتابعة؟')) return;
    await cancelFocusSession();
  }
  return baseLogoutEnhanced();
};


/* مكتبة الأدعية والتلاوات ومتاجر العوالم */
const STUDY_DUAS = {
  before: 'اللهم افتح عليّ أبواب رحمتك، وارزقني فهماً نافعاً وعلماً طيباً، ووفقني لما تحب وترضى.',
  memory: 'اللهم ارزقني فهماً يثبت في قلبي، وذاكرة حاضرة، وعلماً نافعاً، واصرف عني النسيان والتشتت.',
  after: 'الحمد لله على ما وفّقتني إليه، اللهم انفعني بما تعلمت، وعلّمني ما ينفعني، وزدني علماً وتوفيقاً.',
  exam: 'اللهم يسّر لي أمري، واشرح لي صدري، وثبّت قلبي، وذكّرني ما درست، وارزقني الهدوء والتوفيق.'
};
function showStudyDua(stage){
  const target=document.getElementById('studyDuaText');
  if(target && STUDY_DUAS[stage]) target.textContent=STUDY_DUAS[stage];
}
let recitationObjectUrls=[];
function loadRecitationFiles(event){
  const files=Array.from(event.target.files||[]).filter(f=>f.type.startsWith('audio/'));
  const select=document.getElementById('recitationSelect');
  if(!select) return;
  recitationObjectUrls.forEach(URL.revokeObjectURL); recitationObjectUrls=[];
  select.innerHTML='';
  files.forEach((file,index)=>{
    const url=URL.createObjectURL(file); recitationObjectUrls.push(url);
    const option=document.createElement('option'); option.value=String(index); option.textContent=file.name; select.appendChild(option);
  });
  if(!files.length){select.innerHTML='<option value="">لم يتم اختيار ملف صوتي صالح</option>';return;}
  select.dataset.files=JSON.stringify(files.map(f=>f.name));
  select._audioFiles=files;
  select.value='0';
  setRecitationSource();
}
function setRecitationSource(){
  const select=document.getElementById('recitationSelect'), player=document.getElementById('recitationPlayer');
  if(!select||!player||!select._audioFiles) return;
  const i=Number(select.value); if(!Number.isInteger(i)||!recitationObjectUrls[i]) return;
  player.src=recitationObjectUrls[i];
}
function playRecitation(){
  const select=document.getElementById('recitationSelect');
  if(!select||!select._audioFiles||!select._audioFiles.length) return alert('أضف ملف تلاوة من هاتفك أولاً.');
  setRecitationSource(); const player=document.getElementById('recitationPlayer');
  if(player) player.play().catch(()=>alert('تعذر تشغيل الملف. جرّب اختيار ملف صوتي آخر.'));
}
function pauseRecitation(){const player=document.getElementById('recitationPlayer');if(player)player.pause();}
document.addEventListener('change',e=>{if(e.target&&e.target.id==='recitationSelect')setRecitationSource();});

const WORLD_STORE_CATALOG={
  planet:[{id:'planet_blue',name:'مظهر المحيط الأزرق',cost:90},{id:'planet_gold',name:'هالة ذهبية',cost:140},{id:'planet_ring',name:'حلقة كوكبية',cost:180}],
  house:[{id:'house_desk',name:'مكتب دراسة',cost:70},{id:'house_sofa',name:'أريكة مريحة',cost:85},{id:'house_lamp',name:'مصباح ذهبي',cost:55},{id:'house_rug',name:'سجادة فاخرة',cost:60}],
  farm:[{id:'farm_olive',name:'شجرة زيتون',cost:45},{id:'farm_flowers',name:'حديقة زهور',cost:65},{id:'farm_fountain',name:'نافورة صغيرة',cost:120},{id:'farm_orchard',name:'بستان أشجار',cost:160}]
};
function renderWorldStores(){
  const targets={planet:'planetShopGrid',house:'houseShopGrid',farm:'farmShopGrid'};
  Object.entries(targets).forEach(([kind,id])=>{
    const host=document.getElementById(id); if(!host)return;
    host.innerHTML=WORLD_STORE_CATALOG[kind].map(item=>{
      const owned=(localDB.ownedItems||[]).includes(item.id);
      return `<div class="world-card"><strong>${escapeHtml(item.name)}</strong><p>★ ${item.cost}</p><button class="primary" ${owned?'disabled':''} onclick="buyWorldStoreItem('${item.id}','${kind}')">${owned?'تم الشراء ✓':'شراء بالنجوم'}</button></div>`;
    }).join('');
  });
}
async function buyWorldStoreItem(id,kind){
  const item=(WORLD_STORE_CATALOG[kind]||[]).find(x=>x.id===id); if(!item)return;
  if((localDB.ownedItems||[]).includes(id))return;
  if(localDB.role!=='owner' && localDB.stars<item.cost)return alert('رصيد النجوم غير كافٍ.');
  if(sb && currentUser && currentUser.id!=='demo-user'){
    return alert('هذا العنصر يحتاج إضافة معرّفه إلى كتالوج الشراء الآمن في قاعدة البيانات قبل تفعيله للحسابات الحقيقية. لم يتم خصم أي نجوم.');
  }
  if(!confirm(`شراء ${item.name} مقابل ${item.cost} نجمة؟`))return;
  localDB.ownedItems=localDB.ownedItems||[];localDB.ownedItems.push(id);
  if(localDB.role!=='owner')recordStars(-item.cost,`شراء ${item.name}`);
  persistLocal();renderWorldStores();
}
const previousRenderWorldStores=renderEnhancedFeatures;
renderEnhancedFeatures=function(){previousRenderWorldStores();renderWorldStores();};
