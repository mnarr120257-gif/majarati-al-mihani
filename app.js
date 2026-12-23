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
if (window.APP_CONFIG.SUPABASE_URL && window.APP_CONFIG.SUPABASE_ANON_KEY && window.supabase) {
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
    const { error } = await sb.auth.signUp({
      email,
      password,
      options: { data: { display_name: name, department: dept } }
    });
    if (error) { msgEl.textContent = error.message; return; }
    msgEl.className = 'ok';
    msgEl.textContent = 'تم إنشاء الحساب! تحقق من بريدك أو سجل الدخول الآن.';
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
  currentUser = { id: 'demo-user', email: 'demo@student.local' };
  localDB.role = 'student';
  localDB.devView = false;
  if (!localDB.stars) localDB.stars = 50;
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
  if (tab === 'world') init3DWorld();
  document.querySelectorAll('.bottom-nav button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}

function renderAll() {
  document.getElementById('starsBadge').textContent = localDB.role === 'owner' ? '★ ∞' : `★ ${localDB.stars}`;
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
  if (localDB.role === 'owner') {
    localDB.ledger.unshift({ delta: 0, reason: reason + ' (حساب المطور — رصيد غير محدود)', time: new Date().toLocaleTimeString('ar-IQ') });
    persistLocal(); renderAll(); return;
  }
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


let studySessionInt = null;
let studySessionRemaining = 3600;
function updateSessionClock() {
  const m=String(Math.floor(studySessionRemaining/60)).padStart(2,'0');
  const s=String(studySessionRemaining%60).padStart(2,'0');
  const el=document.getElementById('sessionTimer'); if(el) el.textContent=`${m}:${s}`;
}
function startStudySession() {
  clearInterval(studySessionInt);
  studySessionRemaining=Number(document.getElementById('sessionDuration')?.value||60)*60;
  updateSessionClock();
  studySessionInt=setInterval(()=>{
    studySessionRemaining=Math.max(0,studySessionRemaining-1); updateSessionClock();
    if(studySessionRemaining===0){clearInterval(studySessionInt);recordStars(15,'إكمال جلسة دراسة');alert('أحسنت! أكملت جلسة الدراسة.');}
  },1000);
}
function earlyBreak() {
  clearInterval(studySessionInt);
  alert('بدأت الاستراحة المبكرة. اضغط بدء الجلسة عند العودة.');
}
function cancelStudySession() {
  clearInterval(studySessionInt);
  if(localDB.role!=='owner' && localDB.stars<2){alert('رصيدك لا يكفي لإلغاء الجلسة.');return;}
  recordStars(-2,'إلغاء جلسة الدراسة'); studySessionRemaining=Number(document.getElementById('sessionDuration')?.value||60)*60; updateSessionClock();
}
function showMiniTimer() {
  const text=document.getElementById('sessionTimer')?.textContent||'00:00';
  const w=window.open('','majTimer','width=220,height=120');
  if(w){w.document.write('<meta charset="utf-8"><title>مؤقت مجرتي</title><body style="background:#070913;color:#f5c451;font: bold 28px system-ui;text-align:center;padding:20px">مجرتي<br>'+text+'</body>');}
  else alert('المتصفح منع النافذة. اسمح بالنوافذ المنبثقة لهذا الموقع.');
}
function showActiveStudents(){alert('قائمة الطلاب المباشرة تظهر بعد ربط Supabase Realtime وتسجيل حضور المستخدمين.');}
function selectProvince(name,count){document.getElementById('provinceInfo').textContent=`${name}: ${count} طالب (بيانات توضيحية)`;document.getElementById('provinceSelect').value=name;}
function joinProvince(){
  const name=document.getElementById('provinceSelect').value;
  const done=localStorage.getItem('maj_province_reward');
  if(!done && localDB.role!=='owner') recordStars(50,'مكافأة اختيار المحافظة');
  localStorage.setItem('maj_province_reward','1');
  document.getElementById('provinceInfo').textContent=`أنت ضوء من ${name} ✦ المواقع داخل المحافظة عشوائية لحماية الخصوصية. تغيير المحافظة لاحقاً: 5,000 نجمة.`;
}
function setScreenOrientation(mode){
  if(screen.orientation?.lock && mode!=='any') screen.orientation.lock(mode).catch(()=>alert('تثبيت الاتجاه غير مدعوم في هذا المتصفح.'));
  else if(mode==='any' && screen.orientation?.unlock) screen.orientation.unlock();
}
function applyFocusTheme(){
  const theme=document.getElementById('focusTheme').value;
  const costs={free:0,gold:100,ocean:150,custom:1000};
  const cost=costs[theme]||0;
  if(localDB.role!=='owner' && localDB.stars<cost){alert('نجومك لا تكفي لهذا القالب.');return;}
  if(cost)recordStars(-cost,'شراء قالب تركيز');
  document.getElementById('focusTimerDisplay').style.textShadow='0 0 24px rgba(245,196,81,.8)';
}
function scaleFocusTimer(v){const el=document.getElementById('focusTimerDisplay');if(el)el.style.transform=`scale(${v})`;}
function toggleFocusFullscreen(){const el=document.querySelector('#tab-focus .inner-card');if(!document.fullscreenElement)el?.requestFullscreen?.();else document.exitFullscreen?.();}
function playTimerSound(){
  const sound=document.getElementById('timerSound').value;
  if(sound==='none'){alert('لم يتم اختيار صوت.');return;}
  alert('مكتبة الصوت تحتاج إضافة ملفات التلاوات والطبيعة إلى المشروع؛ لم أضع ملفات صوتية غير متوفرة.');
}
function devGiftStars(){
  if(localDB.role!=='owner')return;
  const email=document.getElementById('giftStudentEmail').value.trim();
  const amount=Math.floor(Number(document.getElementById('giftStarsAmount').value));
  if(!email || !email.includes('@') || amount<1){alert('أدخل بريد الطالب وعدد نجوم صحيحاً.');return;}
  localDB.auditLogs.unshift({action:`طلب إهداء ${amount} نجمة إلى ${email} — بانتظار ربط قاعدة البيانات`,time:new Date().toLocaleTimeString('ar-IQ')});
  persistLocal();renderAll();
  alert('سُجل طلب الإهداء محلياً فقط. الإهداء الفعلي يتطلب ربط Supabase.');
}
function init3DWorld(){
  const canvas=document.getElementById('world3dCanvas');
  if(!canvas || canvas.dataset.ready === '1')return;
  if(!window.THREE){canvas.parentElement.classList.add('world3d-fallback');return;}
  canvas.dataset.ready='1';
  const scene=new THREE.Scene(); scene.background=new THREE.Color(0x090d20);
  const camera=new THREE.PerspectiveCamera(45,canvas.clientWidth/260,0.1,100);camera.position.set(0,2.2,7);
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(canvas.clientWidth,260);
  scene.add(new THREE.AmbientLight(0xffffff,1.4));
  const light=new THREE.PointLight(0xffd477,2,30);light.position.set(3,4,5);scene.add(light);
  const planet=new THREE.Mesh(new THREE.SphereGeometry(1.35,48,48),new THREE.MeshStandardMaterial({color:0x284c80,roughness:.75,metalness:.15}));planet.position.x=-1.8;scene.add(planet);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.8,.045,8,100),new THREE.MeshStandardMaterial({color:0xf5c451,metalness:.7}));ring.rotation.x=1.15;ring.position.x=-1.8;scene.add(ring);
  const ground=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.3,.18,32),new THREE.MeshStandardMaterial({color:0x285b36}));ground.position.set(1.35,-.95,0);scene.add(ground);
  for(let i=0;i<9;i++){const tree=new THREE.Group();const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,.3,8),new THREE.MeshStandardMaterial({color:0x8a5a32}));trunk.position.y=.15;tree.add(trunk);const top=new THREE.Mesh(new THREE.ConeGeometry(.16,.45,8),new THREE.MeshStandardMaterial({color:0x38a66b}));top.position.y=.48;tree.add(top);tree.position.set(1.35+Math.cos(i*.7)*.85,-.78,Math.sin(i*.7)*.75);scene.add(tree);}
  const house=new THREE.Group();const body=new THREE.Mesh(new THREE.BoxGeometry(.85,.65,.75),new THREE.MeshStandardMaterial({color:0xd8b36a}));body.position.y=-.1;house.add(body);const roof=new THREE.Mesh(new THREE.ConeGeometry(.65,.5,4),new THREE.MeshStandardMaterial({color:0x8f4b3e}));roof.rotation.y=Math.PI/4;roof.position.y=.48;house.add(roof);house.position.set(2.9,-.4,0);scene.add(house);
  let dragging=false,lastX=0;canvas.addEventListener('pointerdown',e=>{dragging=true;lastX=e.clientX;});window.addEventListener('pointerup',()=>dragging=false);canvas.addEventListener('pointermove',e=>{if(dragging){scene.rotation.y+=(e.clientX-lastX)*.008;lastX=e.clientX;}});
  function animate(){requestAnimationFrame(animate);planet.rotation.y+=.003;ring.rotation.z+=.002;renderer.render(scene,camera);}animate();
}
window.addEventListener('load',()=>{updateSessionClock();});
