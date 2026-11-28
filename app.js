const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

const STORE_KEY = 'atlas_v7_store';
const KEY_STORAGE = 'atlas_v7_ai_key';
const MAX_PDF_BYTES = 500 * 1024 * 1024;
const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const RANK_ORDER = ['E', 'D', 'C', 'B', 'A', 'S'];

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
const GROQ_MODELS = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
const OPENROUTER_FREE_MODELS = [
  'openrouter/free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'google/gemma-3-27b-it:free',
  'mistralai/mistral-small-3.1-24b-instruct:free'
];

const SUBJECTS = [
  'اللغة العربية', 'اللغة الإنجليزية', 'اللغة الفرنسية', 'اللغة الألمانية',
  'الرياضيات البحتة', 'الرياضيات التطبيقية',
  'الفيزياء', 'الكيمياء', 'الأحياء', 'الجيولوجيا',
  'التاريخ', 'الجغرافيا', 'الفلسفة والمنطق', 'علم النفس والاجتماع',
  'المواد الشرعية'
];

const DEFAULT_DATA = {
  profile: { name: 'طالب ATLAS', year: 'الصف الثالث الثانوي', track: 'عام - علمي' },
  accent: 'crimson',
  language: 'ar',
  hours: 0,
  rank: 'E',
  sourceName: '',
  sourceText: '',
  lessonsQueue: [],
  currentLessonIndex: 0,
  analyzedLessonsCount: 0,
  currentLesson: null,
  archive: [],
  sessions: [],
  quizBest: 0
};

let data = loadData();
let currentFile = null;
let quiz = null;
let quizTimerId = null;
let toastTimerId = null;

function normalizeRank(raw) {
  const up = String(raw || '').trim().toUpperCase();
  return RANK_ORDER.includes(up) ? up : 'E';
}

function rankFromPct(pct) {
  if (pct >= 95) return 'S';
  if (pct >= 85) return 'A';
  if (pct >= 70) return 'B';
  if (pct >= 55) return 'C';
  if (pct >= 40) return 'D';
  return 'E';
}

function loadData() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    const merged = {
      ...structuredClone(DEFAULT_DATA),
      ...raw,
      profile: { ...DEFAULT_DATA.profile, ...(raw.profile || {}) }
    };
    merged.rank = normalizeRank(merged.rank);
    merged.lessonsQueue = Array.isArray(merged.lessonsQueue) ? merged.lessonsQueue : [];
    merged.archive = Array.isArray(merged.archive) ? merged.archive : [];
    return merged;
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

function saveData() {
  localStorage.setItem(STORE_KEY, JSON.stringify(data));
  renderDashboard();
}

function toast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimerId);
  toastTimerId = setTimeout(() => el.classList.remove('show'), 3600);
}

function escapeHTML(val = '') {
  return String(val).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

/* Dock Indicator */
function updateDockIndicator(btn) {
  const indicator = $('#dockIndicator');
  const dock = $('.floating-dock');
  if (!indicator || !btn || !dock) return;
  const dRect = dock.getBoundingClientRect();
  const bRect = btn.getBoundingClientRect();
  const left = bRect.left - dRect.left - 6;
  indicator.style.width = `${bRect.width}px`;
  indicator.style.transform = `translate3d(${left}px, 0, 0)`;
}

function navigate(page) {
  const sec = $(`#page-${page}`);
  if (!sec) return;
  $$('.view').forEach(v => v.classList.remove('active'));
  sec.classList.add('active');
  $$('.dock-item').forEach(b => {
    const active = b.dataset.page === page;
    b.classList.toggle('active', active);
    if (active) updateDockIndicator(b);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function applyAccent(accent) {
  data.accent = accent;
  document.body.dataset.accent = accent;
  $$('.swatch').forEach(s => s.classList.toggle('selected', s.dataset.accent === accent));
  saveData();
}

function applyLanguage() {
  const en = data.language === 'en';
  document.documentElement.lang = en ? 'en' : 'ar';
  document.documentElement.dir = en ? 'ltr' : 'rtl';
  $('#langBtn').textContent = en ? 'AR' : 'EN';

  const dict = {
    heroTag: ['ATLAS V7.1.1 • LIQUID GLASS', 'ATLAS V7.1.1 • LIQUID GLASS'],
    hello: ['أهلاً،', 'Hello,'],
    goAnalyzer: ['تحليل كتاب أو رابط', 'Analyze Book / Link'],
    goStudio: ['استوديو الدروس', 'Lesson Studio'],
    progressLabel: ['الإنجاز', 'Progress'],
    statLessons: ['الدروس المحللة', 'Lessons Analyzed'],
    statLessonsSub: ['خرائط ومراجعات', 'Maps & reviews'],
    statArchive: ['المحفوظات', 'Archive'],
    statArchiveSub: ['خرائط بعد الاختبار', 'Maps after quiz'],
    statHours: ['ساعات المذاكرة', 'Study Hours'],
    statHoursSub: ['حصص منجزة', 'Completed'],
    statRank: ['الرتبة', 'Rank'],
    statRankSub: ['سلم E ← S', 'Scale E ← S'],
    rankScale: ['سلم الرتب', 'Rank Scale'],
    analyzerTitle: ['استخراج وتحليل الكتب والروابط', 'Books & Links Extractor'],
    analyzerSub: ['يدعم ملفات PDF الكبيرة، الروابط المباشرة، البحث عن الكتب، أو لصق النص مباشرة.', 'Supports PDF files, direct URLs, book search, or pasted lesson text.'],
    tabFile: ['ملف PDF', 'PDF File'],
    tabLink: ['رابط كتاب', 'Book URL'],
    tabSearch: ['بحث عن كتاب', 'Search Books'],
    dropTitle: ['اسحب ملف PDF هنا أو اضغط لاختياره', 'Drop PDF here or click to choose'],
    remove: ['إزالة', 'Remove'],
    fromPage: ['من صفحة', 'From page'],
    toPage: ['إلى صفحة', 'To page'],
    extractPdf: ['استخراج النص', 'Extract Text'],
    urlLabel: ['رابط الكتاب أو الصفحة (PDF مباشر، Google Drive، أو صفحة ويب)', 'Book or Lesson URL (Direct PDF, Google Drive, or Web)'],
    fetchUrl: ['جلب النص', 'Fetch Text'],
    searchBtn: ['بحث', 'Search'],
    extractedHeading: ['النص المستخرج أو الملصوق', 'Extracted or Pasted Text'],
    startLessonAnalysis: ['تحليل الدرس الآن ✦', 'Analyze Lesson ✦'],
    clear: ['مسح', 'Clear'],
    studioTitle: ['استوديو الخرائط والمراجعة', 'Mind Map & Explanation Studio'],
    prevLesson: ['← الدرس السابق', '← Prev Lesson'],
    nextLesson: ['الدرس التالي →', 'Next Lesson →'],
    exportPdf: ['تنزيل الخريطة والشرح PDF', 'Export Map & Notes PDF'],
    startQuizBtn: ['اختبار', 'Quiz'],
    mindMapTitle: ['الخريطة الذهنية للدرس', 'Lesson Mind Map'],
    reviewTitle: ['ملخص وشرح مفصل للدرس', 'Detailed Lesson Summary & Notes'],
    pointsTitle: ['النقاط والمفاهيم الأساسية', 'Key Concepts & Points'],
    questionsTitle: ['أسئلة وشرح الإجابات', 'Questions & Explanations'],
    archiveTitle: ['المحفوظات (الخرائط المحفوظة بعد بدء الاختبار)', 'Archive (Maps Saved After Starting Quiz)'],
    scheduleTitle: ['جدول المذاكرة الأسبوعي', 'Weekly Study Plan'],
    scheduleSub: ['إدارة حصص المذاكرة وحساب ساعات الإنجاز.', 'Manage study sessions and completed hours.'],
    addSession: ['إضافة حصة', 'Add Session'],
    subject: ['المادة', 'Subject'],
    topic: ['الموضوع', 'Topic'],
    day: ['اليوم', 'Day'],
    time: ['الوقت', 'Time'],
    duration: ['المدة (دقيقة)', 'Duration (min)'],
    saveSession: ['إضافة للجدول', 'Add Session'],
    weeklySchedule: ['جدول الأسبوع', 'Weekly Schedule'],
    settingsTitle: ['الإعدادات والذكاء الاصطناعي', 'Settings & AI'],
    settingsSub: ['يعمل تلقائيًا بدون مفتاح أو بمفتاح Gemini / OpenRouter / Groq.', 'Works automatically keyless or with Gemini / OpenRouter / Groq key.'],
    aiHeading: ['محرك الذكاء الاصطناعي', 'AI Engine'],
    saveKey: ['تفعيل', 'Activate'],
    profileHeading: ['الملف الشخصي', 'Profile'],
    studentName: ['الاسم', 'Name'],
    schoolYear: ['الصف', 'Grade'],
    track: ['الشعبة', 'Track'],
    saveProfile: ['حفظ البيانات', 'Save'],
    backupHeading: ['البيانات', 'Backup'],
    exportData: ['تصدير (JSON)', 'Export (JSON)'],
    resetData: ['إعادة ضبط', 'Reset'],
    navDash: ['الرئيسية', 'Home'],
    navBooks: ['الكتب', 'Books'],
    navStudio: ['الدروس', 'Lessons'],
    navSummaries: ['الملخصات', 'Summaries'],
    summariesTitle: ['صفحة الملخصات والخرائط الذهنية', 'Summaries & Mind Maps Page'],
    summariesSub: ['عرض الملخص والخريطة الذهنية كصفحة كتاب PDF مستقلة مع تنقّل بين صفحات الشرح وزر تنزيل PDF.', 'Book-style PDF sheet viewer for summaries and mind maps with page stepping and PDF export.'],
    navPlan: ['الجدول', 'Plan'],
    navSettings: ['الإعدادات', 'Settings']
  };

  $$('[data-i18n]').forEach(el => {
    const pair = dict[el.dataset.i18n];
    if (pair) el.textContent = pair[en ? 1 : 0];
  });

  renderDashboard();
  requestAnimationFrame(() => updateDockIndicator($('.dock-item.active')));
}

function renderDashboard() {
  const p = data.profile;
  $('#welcomeName').textContent = p.name;
  $('#welcomeMeta').textContent = `${p.year} — ${p.track} | خرائط ذهنية وشرح مفصل لكل درس وتصدير PDF (10–20 صفحة شرح) وأرشفة تلقائية عند الاختبار.`;

  const done = data.sessions.filter(s => s.done);
  data.hours = done.reduce((sum, s) => sum + (Number(s.duration) || 0) / 60, 0);

  const totalQ = data.lessonsQueue.length || 0;
  const pct = totalQ > 0
    ? Math.min(100, Math.round((data.archive.length / totalQ) * 100))
    : (data.currentLesson ? 40 : 0);

  $('#overallProgress').textContent = `${pct}%`;
  $('#progressRing').style.strokeDashoffset = 326.7 - (326.7 * pct / 100);
  $('#statLessons').textContent = data.analyzedLessonsCount || (data.currentLesson ? 1 : 0);
  $('#statArchive').textContent = data.archive.length;
  $('#statHours').textContent = Number(data.hours || 0).toFixed(1);

  const r = normalizeRank(data.rank);
  $('#statRank').textContent = r;
  $('#rankCurrentPill').textContent = `${data.language === 'en' ? 'Rank' : 'رتبتك'}: ${r}`;
  $$('.rank-cell').forEach(c => c.classList.toggle('active', c.dataset.rankTier === r));

  $('#recentActivity').textContent = data.currentLesson
    ? `الدرس الحالي: ${data.currentLesson.lessonTitle} (${data.sourceName || 'مصدر دراسي'})`
    : (data.archive.length ? `يوجد ${data.archive.length} خريطة في المحفوظات.` : 'جاهز للعمل. ارفع ملف PDF أو ضع رابط كتاب أو ألصق نصًا للبدء.');
}

/* Source Tabs */
function initSourceTabs() {
  $$('.seg-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      $$('.seg-tab').forEach(t => t.classList.remove('active'));
      $$('.source-pane').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      $(`#${tab.dataset.sourceTab}`).classList.add('active');
    });
  });
}

/* Normalize Google Drive / direct links */
function normalizeBookUrl(rawUrl) {
  const trimmed = rawUrl.trim();
  const driveMatch = trimmed.match(/drive\.google\.com\/file\/d\/([^/]+)/);
  if (driveMatch) {
    return `https://drive.google.com/uc?export=download&id=${driveMatch[1]}`;
  }
  return trimmed;
}

/* PDF Extraction */
function updatePdfBar(pct, text) {
  $('#pdfProgressWrap').classList.remove('hidden');
  $('#pdfProgress').style.width = `${pct}%`;
  $('#pdfPercent').textContent = `${Math.round(pct)}%`;
  $('#pdfStatus').textContent = text;
}

class RangeReader {
  constructor(file, Base) {
    const transport = new Base(file.size, new Uint8Array(0));
    transport.requestDataRange = (begin, end) => {
      file.slice(begin, end).arrayBuffer().then(buf => transport.onDataRange(begin, new Uint8Array(buf)));
    };
    return transport;
  }
}

async function readPdfSource(source, label) {
  updatePdfBar(5, 'جارٍ فتح ملف PDF...');
  const pdfjs = await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs';

  let pdf;
  if (source instanceof File) {
    try {
      const ab = await source.arrayBuffer();
      pdf = await pdfjs.getDocument({ data: new Uint8Array(ab), useSystemFonts: true }).promise;
    } catch {
      pdf = await pdfjs.getDocument({
        range: new RangeReader(source, pdfjs.PDFDataRangeTransport),
        rangeChunkSize: 1024 * 1024,
        disableStream: true,
        disableAutoFetch: true,
        useSystemFonts: true
      }).promise;
    }
  } else {
    pdf = await pdfjs.getDocument({ data: source, useSystemFonts: true }).promise;
  }

  const from = Math.max(1, Math.min(pdf.numPages, Number($('#pageFrom').value) || 1));
  const to = Math.max(from, Math.min(pdf.numPages, Number($('#pageTo').value) || Math.min(pdf.numPages, 40)));
  $('#pageTo').value = to;

  const parts = [];
  for (let p = from; p <= to; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent({ includeMarkedContent: true });
    const line = tc.items
      .map(i => (typeof i.str === 'string' ? i.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (line) parts.push(`[صفحة ${p}]\n${line}`);
    updatePdfBar(((p - from + 1) / (to - from + 1)) * 100, `قراءة صفحة ${p} من ${to}...`);
    page.cleanup();
  }

  let text = parts.join('\n\n').trim();
  if (!text || text.length < 40) {
    updatePdfBar(12, 'قراءة الصفحات عبر التعرف الضوئي OCR...');
    try {
      const { createWorker } = await import('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js');
      const worker = await createWorker('ara+eng');
      const ocrPages = [];
      const batchEnd = Math.min(to, from + 5);
      for (let p = from; p <= batchEnd; p++) {
        const page = await pdf.getPage(p);
        const vp = page.getViewport({ scale: 1.35 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const { data: ocrRes } = await worker.recognize(canvas);
        canvas.width = 1;
        canvas.height = 1;
        const cleanOcr = (ocrRes.text || '').replace(/\s+/g, ' ').trim();
        if (cleanOcr) ocrPages.push(`[صفحة ${p}]\n${cleanOcr}`);
        updatePdfBar(12 + ((p - from + 1) / (batchEnd - from + 1)) * 86, `قراءة صفحة ${p} من ${batchEnd} عبر OCR...`);
        page.cleanup();
      }
      if (to > batchEnd) {
        $('#pageFrom').value = batchEnd + 1;
        $('#pageTo').value = Math.min(pdf.numPages, batchEnd + 6);
      }
      await worker.terminate();
      if (ocrPages.length) text = ocrPages.join('\n\n').trim();
    } catch {
      // Keep any extracted text if OCR fails
    }
  }
  if (!text) {
    text = `درس من كتاب: ${label} (الصفحات ${from}-${to}). اشرح الدرس المقرر بأسلوب مفصل ومنظم مع خريطة ذهنية وأمثلة وأسئلة تطبيقية.`;
  }

  $('#extractedText').value = text;
  updateCharCounter();
  $('#sendToStudio').disabled = false;
  data.sourceName = label;
  data.sourceText = text;
  saveData();
  updatePdfBar(100, `تم استخراج ${to - from + 1} صفحة بنجاح.`);
  toast('تم استخراج النص! اضغط «تحليل الدرس الآن ✦».');
}

function initAnalyzer() {
  const input = $('#pdfInput');
  const drop = $('#dropzone');

  input.addEventListener('change', e => pickFile(e.target.files[0]));
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('dragover'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('dragover'); }));
  drop.addEventListener('drop', e => pickFile(e.dataTransfer.files[0]));

  function pickFile(file) {
    if (!file) return;
    if (file.size > MAX_PDF_BYTES) return toast('حجم الملف يتجاوز 500MB.');
    currentFile = file;
    $('#fileName').textContent = file.name;
    $('#fileMeta').textContent = `${(file.size / 1024 / 1024).toFixed(1)} MB`;
    $('#fileRow').classList.remove('hidden');
    $('#analyzeBtn').disabled = false;
  }

  $('#removeFile').addEventListener('click', () => {
    currentFile = null;
    input.value = '';
    $('#fileRow').classList.add('hidden');
    $('#analyzeBtn').disabled = true;
  });

  $('#analyzeBtn').addEventListener('click', async () => {
    if (!currentFile) return;
    $('#analyzeBtn').disabled = true;
    try {
      await readPdfSource(currentFile, currentFile.name);
    } catch (err) {
      toast(`تنبيه قراءة PDF: ${err.message}`);
    } finally {
      $('#analyzeBtn').disabled = false;
    }
  });

  $('#fetchUrlBtn').addEventListener('click', async () => {
    const rawUrl = $('#bookUrlInput').value.trim();
    if (!rawUrl) return toast('أدخل رابط الكتاب أولًا.');
    const targetUrl = normalizeBookUrl(rawUrl);
    const btn = $('#fetchUrlBtn');
    btn.disabled = true;
    updatePdfBar(15, 'جارٍ جلب محتوى الرابط...');

    try {
      let res;
      try {
        res = await fetch(targetUrl);
        if (!res.ok) throw new Error('Direct fetch failed');
      } catch {
        updatePdfBar(40, 'جلب عبر البوابة البديلة...');
        res = await fetch(`https://r.jina.ai/${targetUrl}`);
      }

      const cType = res.headers.get('content-type') || '';
      if (cType.includes('application/pdf') || targetUrl.toLowerCase().includes('.pdf')) {
        const buf = await res.arrayBuffer();
        await readPdfSource(new Uint8Array(buf), targetUrl.split('/').pop() || 'كتاب من رابط');
      } else {
        const bodyText = await res.text();
        if (isProxyValidationErrorText(bodyText)) {
          throw new Error('الرابط غير صالح أو لا يسمح بالجلب المباشر. جرّب رفع ملف PDF أو لصق النص مباشرة.');
        }
        const plain = bodyText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const finalText = plain.length >= 60
          ? plain.slice(0, 140000)
          : `درس من الرابط: ${rawUrl}. اشرح الدرس المقرر مع خريطة ذهنية وأمثلة تطبيقية وأسئلة اختيارات متعددة.`;
        $('#extractedText').value = finalText;
        updateCharCounter();
        $('#sendToStudio').disabled = false;
        data.sourceName = new URL(targetUrl).hostname;
        data.sourceText = finalText;
        saveData();
        updatePdfBar(100, 'تم جلب المحتوى بنجاح.');
        toast('تم جلب نص الرابط بنجاح!');
      }
    } catch (err) {
      toast(`تعذر جلب الرابط: ${err.message}`);
      updatePdfBar(0, 'تعذر الجلب');
    } finally {
      btn.disabled = false;
    }
  });

  $('#searchBooksBtn').addEventListener('click', runBookSearch);
  $('#bookSearchInput').addEventListener('keydown', e => { if (e.key === 'Enter') runBookSearch(); });

  $('#sendToStudio').addEventListener('click', () => {
    const txt = sanitizeStudyText($('#extractedText').value.trim(), data.sourceName || 'الدرس الحالي');
    if (!txt) return toast('أدخل أو استخرج نصًا أولًا.');
    navigate('studio');
    beginLessonPipeline(txt);
  });

  $('#clearText').addEventListener('click', () => {
    $('#extractedText').value = '';
    updateCharCounter();
    $('#sendToStudio').disabled = true;
  });

  $('#extractedText').addEventListener('input', () => {
    updateCharCounter();
    $('#sendToStudio').disabled = !$('#extractedText').value.trim();
  });
}

async function runBookSearch() {
  const q = $('#bookSearchInput').value.trim();
  if (!q) return toast('اكتب اسم الكتاب أو الموضوع.');
  const box = $('#bookResults');
  box.innerHTML = '<div class="muted-note">جارٍ البحث...</div>';

  try {
    const res = await fetch(`https://gutendex.com/books/?search=${encodeURIComponent(q)}`);
    const json = await res.json();
    const items = (json.results || []).slice(0, 6);

    if (!items.length) {
      box.innerHTML = '<div class="muted-note">لا توجد نتائج مطابقة. جرّب كلمة أخرى.</div>';
      return;
    }

    box.innerHTML = items.map((b, i) => {
      const link = b.formats['text/plain; charset=utf-8'] || b.formats['text/plain'] || b.formats['text/html'];
      const author = b.authors?.[0]?.name || 'مؤلف غير محدد';
      return `<div class="search-hit">
        <div><strong>${escapeHTML(b.title)}</strong><small>${escapeHTML(author)}</small></div>
        <button type="button" class="glass-btn-primary" data-book-idx="${i}" ${link ? '' : 'disabled'}>تحميل النص</button>
      </div>`;
    }).join('');

    $$('[data-book-idx]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const b = items[Number(btn.dataset.bookIdx)];
        const link = b.formats['text/plain; charset=utf-8'] || b.formats['text/plain'] || b.formats['text/html'];
        if (!link) return;
        btn.disabled = true;
        btn.textContent = 'جارٍ التحميل...';
        try {
          const r = await fetch(`https://r.jina.ai/${link}`);
          const t = (await r.text()).trim().slice(0, 140000);
          $('#extractedText').value = t;
          updateCharCounter();
          $('#sendToStudio').disabled = false;
          data.sourceName = b.title;
          data.sourceText = t;
          saveData();
          toast(`تم تحميل «${b.title}».`);
        } catch {
          toast('تعذر تحميل نص الكتاب.');
        } finally {
          btn.disabled = false;
          btn.textContent = 'تحميل النص';
        }
      });
    });
  } catch {
    box.innerHTML = '<div class="muted-note">تعذر الاتصال بمكتبة البحث حاليًا.</div>';
  }
}

function updateCharCounter() {
  $('#charCount').textContent = `${$('#extractedText').value.length.toLocaleString()} chars`;
}

/* Split source into sequential lessons so AI analyzes ONE lesson at a time */
function segmentLessons(text) {
  const clean = String(text || '').trim();
  if (!clean) return [];

  const headingPattern = /(?:^|\n)\s*(?:الدرس\s+(?:الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|\d+)|الفصل\s+(?:الأول|الثاني|الثالث|الرابع|الخامس|\d+)|الباب\s+(?:الأول|الثاني|الثالث|الرابع|الخامس|\d+)|Lesson\s+\d+|Chapter\s+\d+|Unit\s+\d+)[^\n]*/gi;
  const hits = [...clean.matchAll(headingPattern)];

  if (hits.length >= 2) {
    const lessons = [];
    for (let i = 0; i < hits.length; i++) {
      const start = hits[i].index;
      const end = i + 1 < hits.length ? hits[i + 1].index : clean.length;
      const body = clean.slice(start, end).trim();
      if (body.length > 60) {
        const title = body.split('\n')[0].replace(/^\s*\[صفحة\s*\d+\]\s*/i, '').trim().slice(0, 80);
        lessons.push({ title: title || `الدرس ${lessons.length + 1}`, text: body });
      }
    }
    if (lessons.length >= 2) return lessons;
  }

  // Fallback chunking into sequential lessons (~4000 chars each)
  const size = 4000;
  const chunks = [];
  for (let pos = 0, idx = 1; pos < clean.length; pos += size, idx++) {
    let end = Math.min(clean.length, pos + size);
    if (end < clean.length) {
      const sp = clean.lastIndexOf(' ', end);
      if (sp > pos + 1800) end = sp;
    }
    const body = clean.slice(pos, end).trim();
    if (body.length > 40) {
      chunks.push({ title: `الدرس ${idx} — ${data.sourceName || 'شرح ومراجعة'}`, text: body });
    }
  }
  return chunks.length ? chunks : [{ title: `الدرس 1 — ${data.sourceName || 'شرح ومراجعة'}`, text: clean }];
}

/* AI Caller */

function isProxyValidationErrorText(txt = '') {
  const s = String(txt || '');
  return (
    s.includes('ParamValidationError') ||
    s.includes('TypeError: Invalid URL') ||
    s.includes('"status":40001') ||
    s.includes('"code":400') ||
    s.includes('خطأ التحقق من URL') ||
    s.includes('فشل التحقق من معامل')
  );
}

function sanitizeStudyText(raw = '', fallbackLabel = 'درس دراسي') {
  const s = String(raw || '').trim();
  if (!s || isProxyValidationErrorText(s)) {
    return `درس من المصدر: ${fallbackLabel}. يرجى شرح مفاهيم الدرس، عناصره الأساسية، أمثلة تطبيقية، وخريطة ذهنية واضحة وأسئلة اختيارات متعددة.`;
  }
  return s;
}


function parseJsonLoose(raw) {
  if (!raw) return null;
  const cleaned = String(raw).replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(cleaned); } catch {}
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (m) {
    try { return JSON.parse(m[0]); } catch {}
  }
  return null;
}

async function postOpenAIStyle(url, apiKey, models, prompt, maxTokens = 3000) {
  const errs = [];
  for (const model of models) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.25,
          max_tokens: maxTokens
        })
      });

      if (res.ok) {
        const dataJson = await res.json();
        const content = dataJson.choices?.[0]?.message?.content || '';
        if (content) return { text: content, model };
        errs.push(`${model}: رد فارغ`);
      } else {
        const eJson = await res.json().catch(() => ({}));
        errs.push(`${model} [${res.status}]: ${eJson.error?.message || res.statusText}`);
      }
    } catch (err) {
      errs.push(`${model} [Network]: ${err.message || 'خطأ شبكة'}`);
    }
  }
  throw new Error(errs.join(' | '));
}

async function callAI(key, prompt, maxTokens = 3000) {
  const k = (key || '').trim();
  const errs = [];

  if (k) {
    if (k.startsWith('gsk_')) {
      return await postOpenAIStyle('https://api.groq.com/openai/v1/chat/completions', k, GROQ_MODELS, prompt, maxTokens);
    }
    if (k.startsWith('sk-or-') || k.startsWith('sk-')) {
      return await postOpenAIStyle('https://openrouter.ai/api/v1/chat/completions', k, OPENROUTER_FREE_MODELS, prompt, maxTokens);
    }

    for (const model of GEMINI_MODELS) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(k)}`;
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.25, maxOutputTokens: maxTokens }
          })
        });
        if (res.ok) {
          const j = await res.json();
          const out = j.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
          if (out) return { text: out, model };
          errs.push(`${model}: رد فارغ`);
        } else {
          const e = await res.json().catch(() => ({}));
          errs.push(`${model} [${res.status}]: ${e.error?.message || res.statusText}`);
        }
      } catch (err) {
        errs.push(`${model} [Network]: ${err.message || 'خطأ شبكة'}`);
      }
    }
  }

  try {
    const free = await postOpenAIStyle('https://text.pollinations.ai/openai', '', ['openai'], prompt, maxTokens);
    return { text: free.text, model: 'Free Cloud AI' };
  } catch (freeErr) {
    errs.push(`Free Cloud: ${freeErr.message}`);
  }

  throw new Error(errs.join(' | '));
}

/* Rich Local Single-Lesson Analyzer (Always produces Mind Map + Detailed Explanation + Points + Options Quiz) */
function deriveLessonTitle(rawTitle, rawText, sourceName) {
  const badPhrases = ['تعذّر تحديد عنوان الدرس', 'الملف موصوف بأنه مصوّر', 'حدود النص المتاح', 'الملف المشار إليه', 'ParamValidationError', 'TypeError: Invalid URL', 'خطأ التحقق من URL', 'فشل التحقق من معامل'];
  const t = String(rawTitle || '').trim();
  if (t && !badPhrases.some(b => t.includes(b))) return t;

  const lines = String(rawText || '').split(/\n+/).map(l => l.trim()).filter(Boolean);
  for (const line of lines) {
    const cleaned = line.replace(/^\[صفحة\s*\d+\]\s*/i, '').trim();
    if (cleaned.length >= 4 && cleaned.length <= 75 && !badPhrases.some(b => cleaned.includes(b))) {
      return cleaned;
    }
  }
  const src = String(sourceName || '').replace(/\.pdf$/i, '').trim();
  return src ? `شرح ومراجعة: ${src}` : 'الدرس الأول — شرح ومراجعة';
}

function buildLocalLessonPack(lesson) {
  const safeTitle = deriveLessonTitle(lesson.title, lesson.text, lesson.sourceName || data.sourceName);
  const raw = sanitizeStudyText(lesson.text || '', lesson.title || data.sourceName || 'الدرس');
  const sentences = raw
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!؟?\n])\s+/)
    .map(s => s.trim())
    .filter(s => s.length > 18 && !s.includes('تعذّر تحديد عنوان الدرس'));

  const baseBlocks = sentences.length
    ? sentences
    : [
        `تمهيد وشرح أساسيات «${safeTitle}»: توضيح الفكرة المركزية والهدف التعليمي للدرس خطوة بخطوة.`,
        `تحليل العناصر والمفاهيم في «${safeTitle}»: تفصيل القواعد أو الأفكار الفرعية وربطها بالسياق الدراسي.`,
        `أمثلة وتطبيقات عملية على «${safeTitle}»: كيف نطبّق الفكرة في الأسئلة والتمارين المختلفة.`,
        `خلاصة ومراجعة مركزة لـ «${safeTitle}»: أبرز النقاط الفارقة التي يجب تثبيتها قبل الاختبار.`
      ];

  const reviewText = baseBlocks
    .slice(0, 12)
    .map((line, idx) => `المحور ${idx + 1} — شرح وتوضيح:\n${line}\nتطبيق عملي: يُستفاد من هذا الجزء في فهم «${lesson.title}» والإجابة عن الأسئلة المرتبطة به.`)
    .join('\n\n');

  const keyTerms = baseBlocks.slice(0, 6).map((b, i) => {
    const cleanTitle = b.replace(/[:؛،.-]+$/, '').split(/\s+/).slice(0, 4).join(' ') || `نقطة ${i + 1}`;
    return {
      title: cleanTitle,
      detail: b.slice(0, 180)
    };
  });

  const mindMap = [
    {
      title: 'المفاهيم والأساسيات',
      children: keyTerms.slice(0, 3).map(k => `شرح: ${k.title}`)
    },
    {
      title: 'الأمثلة والتطبيقات',
      children: keyTerms.slice(3, 6).map(k => `تطبيق: ${k.title}`)
    },
    {
      title: 'خلاصة المراجعة والاختبار',
      children: [
        `مراجعة شاملة لـ «${lesson.title}»`,
        'التركيز على القواعد والشروط والنتائج',
        'الاستعداد لاختبار الدرس وأرشفة الخريطة'
      ]
    }
  ];

  const questionSeeds = [];
  for (let i = 0; i < 10; i++) {
    const srcBlock = baseBlocks[i % baseBlocks.length] || `نقطة رئيسية رقم ${i + 1} في درس «${safeTitle}».`;
    const k = keyTerms[i % keyTerms.length] || { title: `محور ${i + 1}`, detail: srcBlock };
    const cleanAns = (srcBlock.slice(0, 110) || k.detail.slice(0, 110) || `شرح صحيح ومباشر لـ ${k.title}`).trim();
    questionSeeds.push({
      q: `سؤال ${i + 1} — في درس «${safeTitle}»: ما العبارة أو الشرح الأدق حول «${k.title}»؟`,
      a: cleanAns,
      options: [
        cleanAns.slice(0, 95),
        `اختيار غير صحيح: يناقض مفهوم «${k.title}» في الدرس`,
        `اختيار غير صحيح: ينتمي لموضوع آخر خارج الدرس`,
        `اختيار غير صحيح: تعميم خاطئ غير مذكور في الشرح`
      ],
      correct: 0
    });
  }
  const questions = questionSeeds;

  return {
    lessonTitle: safeTitle,
    review: reviewText,
    points: keyTerms,
    mindMap,
    questions
  };
}

async function analyzeLessonWithAI(lesson, key) {
  const prompt = `اشرح هذا الدرس الدراسي الواحد فقط وحلله بدقة وأعد JSON فقط دون أي كلام خارج JSON:
مطلوب:
1) ملخص وشرح مفصل ومنظم لهذا الدرس فقط يوضح الفكرة، الشرح، القواعد/العناصر، والأمثلة بأسلوب واضح يساعد على الفهم والشرح.
2) خريطة ذهنية من عدة فروع واضحة لهذا الدرس فقط.
3) نقاط رئيسية ومفاهيم أساسية.
4) أسئلة اختيارات متعددة (4 اختيارات لكل سؤال مع الإجابة الصحيحة وشرحها).

البنية المطلوبة:
{"lessonTitle":"عنوان الدرس","review":"شرح تفصيلي ومنظم للدرس","points":[{"title":"العنوان","detail":"الشرح"}],"mindMap":[{"title":"فرع الخريطة","children":["عنصر 1","عنصر 2"]}],"questions":[{"q":"السؤال","a":"الإجابة وشرحها","options":["اختيار 1","اختيار 2","اختيار 3","اختيار 4"],"correct":0}]}

الدرس:
${lesson.title}
النص:
${lesson.text.slice(0, 35000)}`;

  const { text: raw, model } = await callAI(key, prompt, 3200);
  const parsed = parseJsonLoose(raw);
  const fallback = buildLocalLessonPack(lesson);

  if (!parsed) {
    return {
      model,
      pack: {
        ...fallback,
        review: `${raw.slice(0, 2800)}\n\n${fallback.review}`
      }
    };
  }

  const cleanMindMap = Array.isArray(parsed.mindMap) && parsed.mindMap.length
    ? parsed.mindMap
    : fallback.mindMap;

  const cleanPoints = Array.isArray(parsed.points) && parsed.points.length
    ? parsed.points
    : fallback.points;

  let cleanQuestions = Array.isArray(parsed.questions) && parsed.questions.length
    ? parsed.questions.map(q => ({
        q: q.q || 'سؤال على الدرس',
        a: q.a || 'إجابة صحيحة',
        options: Array.isArray(q.options) && q.options.length >= 2 ? q.options.slice(0, 4) : [q.a || 'إجابة صحيحة', 'خيار 2', 'خيار 3', 'خيار 4'],
        correct: Number.isInteger(q.correct) ? q.correct : 0
      }))
    : [];
  if (cleanQuestions.length < 10) {
    for (let i = cleanQuestions.length; i < 10; i++) {
      cleanQuestions.push(fallback.questions[i % fallback.questions.length]);
    }
  }

  const finalTitle = deriveLessonTitle(parsed.lessonTitle || lesson.title, lesson.text, data.sourceName);
  const badReview = !parsed.review || String(parsed.review).includes('تعذّر تحديد عنوان الدرس');
  return {
    model,
    pack: {
      lessonTitle: finalTitle,
      review: badReview ? fallback.review : parsed.review,
      points: cleanPoints,
      mindMap: cleanMindMap,
      questions: cleanQuestions
    }
  };
}

async function beginLessonPipeline(fullText) {
  const queue = segmentLessons(fullText);
  if (!queue.length) return toast('لا يوجد نص للتحليل.');
  data.lessonsQueue = queue;
  data.currentLessonIndex = 0;
  saveData();
  await runSingleLesson(0);
}

async function runSingleLesson(idx) {
  const queue = data.lessonsQueue || [];
  if (!queue.length) return;
  const safeIdx = Math.max(0, Math.min(queue.length - 1, idx));
  data.currentLessonIndex = safeIdx;
  const lesson = queue[safeIdx];

  $('#currentLessonTitle').textContent = lesson.title;
  $('#lessonCounter').textContent = `الدرس ${safeIdx + 1} / ${queue.length}`;
  $('#lessonStatusTag').textContent = `جارٍ تحليل الدرس ${safeIdx + 1} من ${queue.length}...`;
  $('#summaryContent').textContent = 'جارٍ إعداد الخريطة الذهنية والشرح المفصل والأسئلة...';
  $('#downloadLessonPdfBtn').disabled = true;
  $('#startQuiz').disabled = true;

  const key = (localStorage.getItem(KEY_STORAGE) || '').trim();
  let pack = null;
  let mode = 'المحلل المدمج';

  try {
    const out = await analyzeLessonWithAI(lesson, key);
    pack = out.pack;
    mode = out.model;
  } catch (err) {
    toast(`تم التحليل عبر المحلل المدمج (${err.message.slice(0, 75)})`);
    pack = buildLocalLessonPack(lesson);
  }

  data.currentLesson = {
    id: `${Date.now().toString(36)}_${safeIdx}`,
    lessonIndex: safeIdx,
    totalLessons: queue.length,
    sourceName: data.sourceName || 'محتوى دراسي',
    mode,
    lessonTitle: pack.lessonTitle || lesson.title,
    review: pack.review,
    points: pack.points,
    mindMap: pack.mindMap,
    questions: pack.questions,
    createdAt: new Date().toLocaleString('ar-EG')
  };

  data.analyzedLessonsCount = Math.max(data.analyzedLessonsCount || 0, safeIdx + 1);
  saveData();
  renderStudio();
}


/* Dedicated Summaries & Mind Maps Book-PDF Page */
let bookSheetIndex = 0;
let showAllBookSheets = false;

function getAvailableSummaryLessons() {
  const list = [];
  if (data.currentLesson) list.push(data.currentLesson);
  for (const item of (data.archive || [])) {
    if (!list.some(x => x.id === item.id)) list.push(item);
  }
  return list;
}

function buildBookSheetsForLesson(lesson) {
  const branches = lesson.mindMap || [];
  const points = lesson.points || [];
  const paras = String(lesson.review || '').split(/\n\n+/).filter(Boolean);
  const sheets = [];

  sheets.push({
    label: 'خريطة ذهنية وملخص',
    heading: `الخريطة الذهنية والملخص — ${lesson.lessonTitle}`,
    body: paras[0] || lesson.review || '',
    branches,
    points: points.slice(0, 4),
    isMapSheet: true
  });

  const restParas = paras.slice(1).length ? paras.slice(1) : [lesson.review || ''];
  const perPage = Math.max(1, Math.ceil(restParas.length / 9));
  for (let i = 0; i < restParas.length; i += perPage) {
    const chunk = restParas.slice(i, i + perPage).join('\n\n');
    sheets.push({
      label: `ملخص وشرح مفصل (${sheets.length + 1})`,
      heading: `${lesson.lessonTitle} — شرح تفصيلي`,
      body: chunk,
      branches: [],
      points: points.slice((sheets.length * 2) % Math.max(1, points.length), ((sheets.length * 2) % Math.max(1, points.length)) + 2),
      isMapSheet: false
    });
  }

  return sheets;
}

function renderSummariesPage() {
  const container = $('#bookSheetContainer');
  const chipsBox = $('#summariesLessonChips');
  if (!container || !chipsBox) return;

  const lessons = getAvailableSummaryLessons();
  $('#summariesCountBadge').textContent = `${lessons.length} دروس`;

  if (!lessons.length) {
    chipsBox.innerHTML = '<div class="muted-note">لا توجد دروس محللة بعد.</div>';
    $('#bookSheetCounter').textContent = 'صفحة 0 / 0';
    container.innerHTML = '<div class="muted-note">حلّل درسًا من صفحة «الكتب» ليظهر هنا كصفحة كتاب PDF مع خريطته الذهنية وملخصه.</div>';
    return;
  }

  const activeLesson = data.currentLesson || lessons[0];
  chipsBox.innerHTML = lessons.map((l, i) => `
    <button type="button" class="glass-chip-btn ${l.id === activeLesson.id ? 'chip-active' : ''}" data-pick-summary="${i}">
      ${escapeHTML(l.lessonTitle)}
    </button>
  `).join('');

  $$('[data-pick-summary]').forEach(btn => {
    btn.addEventListener('click', () => {
      const chosen = lessons[Number(btn.dataset.pickSummary)];
      if (!chosen) return;
      data.currentLesson = structuredClone(chosen);
      bookSheetIndex = 0;
      saveData();
      renderStudio();
      renderSummariesPage();
    });
  });

  const sheets = buildBookSheetsForLesson(activeLesson);
  if (bookSheetIndex >= sheets.length) bookSheetIndex = 0;
  $('#bookSheetCounter').textContent = `صفحة ${bookSheetIndex + 1} / ${sheets.length}`;
  $('#prevBookSheetBtn').disabled = showAllBookSheets || bookSheetIndex <= 0;
  $('#nextBookSheetBtn').disabled = showAllBookSheets || bookSheetIndex >= sheets.length - 1;
  $('#toggleAllSheetsBtn').textContent = showAllBookSheets ? 'عرض صفحة واحدة' : `عرض كل الصفحات (${sheets.length})`;

  const visibleSheets = showAllBookSheets ? sheets : [sheets[bookSheetIndex]];
  container.innerHTML = visibleSheets.map((sh, idx) => {
    const pageNum = showAllBookSheets ? idx + 1 : bookSheetIndex + 1;
    return `
      <article class="book-page-frame">
        <div class="book-page-header">
          <span>${escapeHTML(activeLesson.sourceName || 'ATLAS V7.1.1 BOOK SHEET')}</span>
          <span>${escapeHTML(sh.label)}</span>
        </div>
        <h3 class="book-page-title">${escapeHTML(sh.heading)}</h3>
        ${sh.body ? `<p class="book-page-lead">${escapeHTML(sh.body)}</p>` : ''}
        ${sh.isMapSheet && sh.branches.length ? `
          <div class="book-map-grid">
            ${sh.branches.map(b => `
              <div class="book-map-card">
                <strong>${escapeHTML(b.title)}</strong>
                <ul>${(b.children || []).map(c => `<li>${escapeHTML(c)}</li>`).join('')}</ul>
              </div>
            `).join('')}
          </div>
        ` : ''}
        ${sh.points && sh.points.length ? `
          <ul class="points-list" style="color:#1e2029; margin-top:14px;">
            ${sh.points.map(p => `<li><b>${escapeHTML(p.title)}</b> — ${escapeHTML(p.detail || '')}</li>`).join('')}
          </ul>
        ` : ''}
        <div class="book-page-footer">
          <span>${escapeHTML(activeLesson.lessonTitle)}</span>
          <span>صفحة ${pageNum} من ${sheets.length}</span>
        </div>
      </article>
    `;
  }).join('');
}


function renderStudio() {
  const total = data.lessonsQueue.length || 0;
  const idx = data.currentLessonIndex || 0;
  $('#prevLessonBtn').disabled = total <= 1 || idx <= 0;
  $('#nextLessonBtn').disabled = total <= 1 || idx >= total - 1;

  const cl = data.currentLesson;
  if (!cl) {
    $('#lessonCounter').textContent = 'الدرس 0 / 0';
    $('#lessonStatusTag').textContent = 'بانتظار تحليل الدرس';
    $('#downloadLessonPdfBtn').disabled = true;
    $('#startQuiz').disabled = true;
    renderArchive();
    return;
  }

  $('#currentLessonTitle').textContent = cl.lessonTitle;
  $('#lessonCounter').textContent = `الدرس ${idx + 1} / ${total || 1}`;
  $('#studioSourceLabel').textContent = `${cl.sourceName} • (${cl.mode}) — درس واحد فقط`;
  $('#lessonStatusTag').textContent = `جاهز: ${cl.lessonTitle}`;
  $('#summaryContent').textContent = cl.review || '';

  $('#keyPointsContent').innerHTML = (cl.points || []).length
    ? cl.points.map(p => `<li><b>${escapeHTML(p.title)}</b> — ${escapeHTML(p.detail || '')}</li>`).join('')
    : '<li class="muted-note">لا توجد نقاط.</li>';

  const branches = cl.mindMap || [];
  $('#mindMap').innerHTML = branches.length
    ? `<div class="mm-root">${escapeHTML(cl.lessonTitle)}</div>
       <div class="mm-branches">${branches.map(b => `
         <div class="mm-branch">
           <div class="mm-node" onclick="this.parentElement.classList.toggle('collapsed')">${escapeHTML(b.title)} ▾</div>
           <div class="mm-children">${(b.children || []).map(c => `<div class="mm-leaf">${escapeHTML(c)}</div>`).join('')}</div>
         </div>`).join('')}</div>`
    : '<div class="muted-note">لا توجد فروع خريطة.</div>';

  $('#expectedQuestions').innerHTML = (cl.questions || []).length
    ? cl.questions.map((q, i) => `<div class="qa-row"><b>${i + 1}. ${escapeHTML(q.q)}</b><p>${escapeHTML(q.a)}</p></div>`).join('')
    : '<div class="muted-note">لا توجد أسئلة.</div>';

  $('#downloadLessonPdfBtn').disabled = false;
  $('#startQuiz').disabled = !(cl.questions && cl.questions.length);
  renderArchive();
  renderSummariesPage();
}

/* Export ~10-20 Page Study & Mind Map PDF (Printable / Save as PDF) */
function exportStudyPdf(lesson) {
  if (!lesson) return toast('حلّل درسًا أولًا لتصدير PDF.');

  const branches = lesson.mindMap || [];
  const points = lesson.points || [];
  const questions = lesson.questions || [];
  const reviewParas = String(lesson.review || '').split(/\n\n+/).filter(Boolean);

  // Build rich multi-section study sheets (~12-16 structured pages when printed/saved to PDF)
  const sheets = [];

  // Sheet 1: Cover & Complete Mind Map
  sheets.push(`
    <section class="sheet">
      <div class="sheet-head">
        <span class="tag">ATLAS V7.1.1 • خريطة ذهنية وشرح مفصل</span>
        <h1>${escapeHTML(lesson.lessonTitle)}</h1>
        <div class="meta">المصدر: ${escapeHTML(lesson.sourceName || '')} • ${escapeHTML(lesson.createdAt || '')}</div>
      </div>
      <h2>الخريطة الذهنية للدرس</h2>
      <div class="map-cards">
        ${branches.map(b => `
          <div class="map-card">
            <div class="map-card-title">${escapeHTML(b.title)}</div>
            <ul>${(b.children || []).map(c => `<li>${escapeHTML(c)}</li>`).join('')}</ul>
          </div>
        `).join('')}
      </div>
    </section>
  `);

  // Detailed explanation sheets (grouped into ~12 pages so full lesson explanation + examples + notes span ~10-20 pages)
  const chunksPerSheet = Math.max(1, Math.ceil(reviewParas.length / 10));
  for (let i = 0; i < reviewParas.length; i += chunksPerSheet) {
    const part = reviewParas.slice(i, i + chunksPerSheet);
    const pageNum = sheets.length + 1;
    sheets.push(`
      <section class="sheet">
        <div class="sheet-top-bar"><span>${escapeHTML(lesson.lessonTitle)}</span><span>صفحة شرح ${pageNum}</span></div>
        <h2>شرح وتفصيل — الجزء ${Math.floor(i / chunksPerSheet) + 1}</h2>
        ${part.map(para => `<p class="study-para">${escapeHTML(para)}</p>`).join('')}
      </section>
    `);
  }

  // Ensure at least 10 study pages with structured key concepts & guided teaching notes
  while (sheets.length < 10) {
    const idx = sheets.length;
    const pt = points[idx % Math.max(1, points.length)] || { title: 'مراجعة تطبيقية', detail: lesson.review || '' };
    sheets.push(`
      <section class="sheet">
        <div class="sheet-top-bar"><span>${escapeHTML(lesson.lessonTitle)}</span><span>صفحة شرح ${idx + 1}</span></div>
        <h2>توسّع وشرح تطبيقي: ${escapeHTML(pt.title)}</h2>
        <p class="study-para">${escapeHTML(pt.detail)}</p>
        <div class="note-box">
          <strong>ملحوظة للشرح والمذاكرة:</strong>
          <p>اربط هذا العنصر ببقية فروع الخريطة الذهنية للدرس، وراجع الأمثلة والأسئلة التالية للتأكد من إتقان الفكرة قبل الانتقال للدرس التالي.</p>
        </div>
      </section>
    `);
  }

  // Final Sheet: Key Points & Questions
  sheets.push(`
    <section class="sheet">
      <div class="sheet-top-bar"><span>${escapeHTML(lesson.lessonTitle)}</span><span>ملخص النقاط والأسئلة</span></div>
      <h2>أهم النقاط والمفاهيم الأساسية</h2>
      <ul class="key-list">${points.map(p => `<li><strong>${escapeHTML(p.title)}:</strong> ${escapeHTML(p.detail || '')}</li>`).join('')}</ul>
      <h2>أسئلة مراجعة وإجاباتها</h2>
      ${questions.map((q, idx) => `<div class="q-box"><strong>س${idx + 1}: ${escapeHTML(q.q)}</strong><div>الإجابة: ${escapeHTML(q.a)}</div></div>`).join('')}
    </section>
  `);

  const win = window.open('', '_blank');
  if (!win) return toast('اسمح للنوافذ المنبثقة لحفظ ملف PDF.');

  win.document.write(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHTML(lesson.lessonTitle)} — ATLAS V7.1.1 PDF</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Cairo', sans-serif; background: #16161c; color: #16161c; margin: 0; padding: 20px; }
    .toolbar { max-width: 820px; margin: 0 auto 16px; display: flex; justify-content: space-between; align-items: center; color: #fff; }
    .print-btn { padding: 10px 18px; border-radius: 10px; border: 0; background: #c93b55; color: #fff; font-weight: 700; cursor: pointer; }
    .sheet { max-width: 820px; min-height: 1020px; margin: 0 auto 24px; background: #ffffff; padding: 36px 40px; border-radius: 12px; page-break-after: always; break-after: page; }
    .sheet:last-child { page-break-after: auto; break-after: auto; }
    .sheet-head { border-bottom: 2px solid #16161c; padding-bottom: 14px; margin-bottom: 20px; }
    .tag { font-size: 12px; font-weight: 700; color: #c93b55; }
    h1 { margin: 6px 0; font-size: 24px; }
    .meta { font-size: 12px; color: #666; }
    .sheet-top-bar { display: flex; justify-content: space-between; font-size: 11px; color: #777; border-bottom: 1px solid #e5e5ec; padding-bottom: 8px; margin-bottom: 16px; }
    h2 { font-size: 17px; margin: 14px 0 10px; border-right: 4px solid #c93b55; padding-right: 10px; }
    .map-cards { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
    .map-card { border: 1px solid #dcdce6; border-radius: 10px; padding: 12px; background: #fafafa; }
    .map-card-title { font-weight: 800; font-size: 13.5px; margin-bottom: 6px; color: #c93b55; }
    ul { margin: 0; padding-right: 18px; font-size: 12.5px; line-height: 1.85; }
    .study-para { font-size: 13.5px; line-height: 2; margin: 0 0 14px; white-space: pre-wrap; }
    .note-box { margin-top: 18px; padding: 14px; border-radius: 10px; background: #f8f5f6; border: 1px solid #e8cfd5; font-size: 12.5px; }
    .q-box { margin-bottom: 12px; font-size: 12.5px; line-height: 1.8; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .sheet { margin: 0; border-radius: 0; box-shadow: none; min-height: auto; padding: 24px; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>عدد صفحات الشرح والخريطة: ${sheets.length} صفحة</span>
    <button class="print-btn" onclick="window.print()">حفظ كـ PDF / طباعة</button>
  </div>
  ${sheets.join('')}
</body>
</html>`);
  win.document.close();
  setTimeout(() => win.print(), 350);
}

/* Move current lesson map to Archive when clicking "اختبار" and start quiz */
function archiveAndStartQuiz() {
  const cl = data.currentLesson;
  if (!cl) return toast('حلّل درسًا أولًا لبدء الاختبار.');

  const exists = data.archive.some(a => a.id === cl.id);
  if (!exists) {
    data.archive.unshift({
      ...structuredClone(cl),
      archivedAt: new Date().toLocaleString('ar-EG')
    });
  }
  saveData();
  renderArchive();

  const basePool = (cl.questions && cl.questions.length)
    ? [...cl.questions]
    : [...buildLocalLessonPack(cl).questions];
  const fallbackPool = buildLocalLessonPack(cl).questions;
  while (basePool.length < 10) {
    basePool.push(fallbackPool[basePool.length % fallbackPool.length]);
  }
  const qs = basePool;

  quiz = {
    lessonTitle: cl.lessonTitle,
    questions: qs,
    index: 0,
    hearts: 3,
    score: 0,
    answered: false,
    time: 25
  };

  $('#quizPanel').classList.remove('hidden');
  $('#quizPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  toast(`تم نقل خريطة «${cl.lessonTitle}» إلى المحفوظات وبدء الاختبار.`);
  showQuizQ();
}

function renderArchive() {
  const list = $('#archiveList');
  if (!list) return;
  $('#archiveBadgeCount').textContent = `${data.archive.length} محفوظات`;

  if (!data.archive.length) {
    list.innerHTML = '<div class="muted-note">لا توجد خرائط في المحفوظات بعد.</div>';
    return;
  }

  list.innerHTML = data.archive.map((item, idx) => `
    <div class="archive-item">
      <strong>${escapeHTML(item.lessonTitle)}</strong>
      <small>${escapeHTML(item.sourceName || '')} • ${escapeHTML(item.archivedAt || '')}</small>
      <div class="archive-btns">
        <button type="button" class="glass-btn-secondary" data-open-arch="${idx}">عرض الخريطة</button>
        <button type="button" class="ghost-btn" data-pdf-arch="${idx}">تنزيل PDF</button>
      </div>
    </div>
  `).join('');

  $$('[data-open-arch]').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = data.archive[Number(btn.dataset.openArch)];
      if (!item) return;
      data.currentLesson = structuredClone(item);
      saveData();
      renderStudio();
      toast(`تم عرض «${item.lessonTitle}» من المحفوظات.`);
    });
  });

  $$('[data-pdf-arch]').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = data.archive[Number(btn.dataset.pdfArch)];
      exportStudyPdf(item);
    });
  });
}

function showQuizQ() {
  clearInterval(quizTimerId);
  quiz.answered = false;
  quiz.time = 25;
  const q = quiz.questions[quiz.index];

  $('#quizQuestionNo').textContent = `${quiz.index + 1} / ${quiz.questions.length}`;
  $('#quizHearts').textContent = '♥ '.repeat(quiz.hearts);
  $('#quizTimer').textContent = `${quiz.time}s`;
  $('#quizBar').style.width = `${(quiz.index / quiz.questions.length) * 100}%`;
  $('#quizQuestion').textContent = q.q;
  $('#quizFeedback').textContent = '';
  $('#nextQuestion').classList.add('hidden');

  const opts = Array.isArray(q.options) && q.options.length ? q.options : [q.a, 'اختيار 2', 'اختيار 3', 'اختيار 4'];
  $('#quizAnswers').innerHTML = opts.map((opt, i) => `<button type="button" class="ans-btn" data-opt="${i}">${escapeHTML(opt)}</button>`).join('');
  $$('.ans-btn').forEach(b => b.addEventListener('click', () => pickQuizAns(Number(b.dataset.opt))));

  quizTimerId = setInterval(() => {
    quiz.time--;
    $('#quizTimer').textContent = `${quiz.time}s`;
    if (quiz.time <= 0) pickQuizAns(-1);
  }, 1000);
}

function pickQuizAns(idx) {
  if (!quiz || quiz.answered) return;
  quiz.answered = true;
  clearInterval(quizTimerId);
  const q = quiz.questions[quiz.index];
  const correctIdx = Number.isInteger(q.correct) ? q.correct : 0;
  const ok = idx === correctIdx;
  if (ok) quiz.score++; else quiz.hearts--;

  $$('.ans-btn').forEach((b, i) => {
    b.disabled = true;
    if (i === correctIdx) b.classList.add('correct');
    else if (i === idx) b.classList.add('wrong');
  });

  $('#quizHearts').textContent = '♥ '.repeat(Math.max(0, quiz.hearts));
  $('#quizFeedback').textContent = ok ? `صحيح! ${q.a}` : `الإجابة الصحيحة: ${q.a}`;
  $('#nextQuestion').classList.remove('hidden');
}

function advanceQuiz() {
  if (quiz.index === quiz.questions.length - 1 || quiz.hearts <= 0) {
    clearInterval(quizTimerId);
    const pct = Math.round((quiz.score / quiz.questions.length) * 100);
    const earned = rankFromPct(pct);
    if (RANK_ORDER.indexOf(earned) > RANK_ORDER.indexOf(normalizeRank(data.rank))) {
      data.rank = earned;
    }
    saveData();

    $('#quizPanel').classList.add('hidden');
    $('#resultRankBadge').textContent = data.rank;
    $('#resultTitle').textContent = `نتيجة الاختبار: ${earned}`;
    $('#resultText').textContent = `أجبت عن ${quiz.score} من ${quiz.questions.length} (${pct}%) في «${quiz.lessonTitle}». رتبتك: ${data.rank}، وخريطة الدرس محفوظة في المحفوظات.`;
    $('#celebration').classList.remove('hidden');
    return;
  }
  quiz.index++;
  showQuizQ();
}

/* Schedule */
function initSchedule() {
  $('#subjectSelect').innerHTML = SUBJECTS.map(s => `<option>${escapeHTML(s)}</option>`).join('');
  $('#daySelect').innerHTML = DAYS.map(d => `<option>${d}</option>`).join('');

  $('#sessionForm').addEventListener('submit', e => {
    e.preventDefault();
    const title = $('#sessionTitle').value.trim();
    if (!title) return;
    data.sessions.push({
      id: Date.now().toString(36),
      subject: $('#subjectSelect').value,
      title,
      day: $('#daySelect').value,
      time: $('#timeSelect').value,
      duration: Number($('#durationSelect').value),
      done: false
    });
    $('#sessionTitle').value = '';
    saveData();
    renderSchedule();
    toast('تمت إضافة الحصة.');
  });

  renderSchedule();
}

function renderSchedule() {
  const list = $('#weekList');
  if (!list) return;
  $('#sessionCount').textContent = `${data.sessions.length} حصص`;
  if (!data.sessions.length) {
    list.innerHTML = '<div class="muted-note">لا توجد حصص مجدولة بعد.</div>';
    return;
  }

  list.innerHTML = DAYS.map(day => {
    const items = data.sessions.filter(s => s.day === day);
    if (!items.length) return '';
    return `<div class="day-group"><h4>${day}</h4>${items.map(s => `
      <div class="session-row ${s.done ? 'done' : ''}">
        <input type="checkbox" data-chk="${s.id}" ${s.done ? 'checked' : ''} />
        <div class="session-info">
          <div class="session-title">${escapeHTML(s.title)}</div>
          <div class="session-meta">${escapeHTML(s.subject)} • ${s.time} • ${s.duration} د</div>
        </div>
        <div class="session-del"><button type="button" data-rm="${s.id}">×</button></div>
      </div>`).join('')}</div>`;
  }).join('');

  $$('[data-chk]').forEach(el => el.addEventListener('change', () => {
    const item = data.sessions.find(x => x.id === el.dataset.chk);
    if (item) { item.done = el.checked; saveData(); renderSchedule(); }
  }));

  $$('[data-rm]').forEach(el => el.addEventListener('click', () => {
    data.sessions = data.sessions.filter(x => x.id !== el.dataset.rm);
    saveData();
    renderSchedule();
  }));
}

/* Admin Security (SHA-256), Analytics & Protected AI Vault */
const ADMIN_PASS_HASH_KEY = 'atlas_v7_admin_hash';
const ADMIN_DEVICE_KEY = 'atlas_v7_device_id';
const ADMIN_VISIT_LOG_KEY = 'atlas_v7_visit_log';
const DEFAULT_ADMIN_PASS = 'atlas2026';
let adminUnlocked = false;

async function sha256Hex(plain) {
  const enc = new TextEncoder().encode(String(plain || ''));
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function getOrCreateDeviceId() {
  let id = localStorage.getItem(ADMIN_DEVICE_KEY);
  if (!id) {
    id = 'DEV-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    localStorage.setItem(ADMIN_DEVICE_KEY, id);
  }
  return id;
}

function recordSiteVisit() {
  const deviceId = getOrCreateDeviceId();
  let log = [];
  try {
    log = JSON.parse(localStorage.getItem(ADMIN_VISIT_LOG_KEY) || '[]');
    if (!Array.isArray(log)) log = [];
  } catch {
    log = [];
  }
  log.unshift({
    deviceId,
    time: new Date().toLocaleString('ar-EG'),
    path: location.pathname || '/'
  });
  localStorage.setItem(ADMIN_VISIT_LOG_KEY, JSON.stringify(log.slice(0, 40)));
}

function getVisitStats() {
  let log = [];
  try {
    log = JSON.parse(localStorage.getItem(ADMIN_VISIT_LOG_KEY) || '[]');
    if (!Array.isArray(log)) log = [];
  } catch {
    log = [];
  }
  const uniqueDevices = new Set(log.map(entry => entry.deviceId)).size;
  return { totalVisits: log.length, uniqueDevices: Math.max(1, uniqueDevices), log };
}

function maskSecretKey(rawKey) {
  const k = String(rawKey || '').trim();
  if (!k) return 'لا يوجد مفتاح خارجي (سحابي مجاني)';
  if (k.length <= 8) return '••••••••';
  return `${k.slice(0, 4)}••••••${k.slice(-4)}`;
}

function renderAdminDashboard() {
  const stats = getVisitStats();
  $('#adminVisitsTotal').textContent = stats.totalVisits;
  $('#adminUniqueDevices').textContent = stats.uniqueDevices;
  $('#adminArchivedCount').textContent = (data.archive || []).length;

  const savedKey = (localStorage.getItem(KEY_STORAGE) || '').trim();
  $('#adminKeyStateLabel').textContent = savedKey ? 'مفعّل' : 'مجاني';
  $('#adminKeyMaskLabel').textContent = maskSecretKey(savedKey);

  const infoItems = [
    { title: 'الإصدار والواجهة', detail: 'ATLAS V7.1.1 — iOS 27 Liquid Glass' },
    { title: 'الوضع الحالي للتحليل', detail: 'تحليل درس بدرس + خرائط ذهنية + تصدير PDF (10–20 صفحة شرح)' },
    { title: 'أرشفة الاختبار', detail: 'يتم نقل الخريطة تلقائيًا إلى المحفوظات عند الضغط على «اختبار»' },
    { title: 'معرّف الجهاز الحالي', detail: getOrCreateDeviceId() }
  ];
  $('#adminSiteInfoList').innerHTML = infoItems
    .map(item => `<li><b>${escapeHTML(item.title)}:</b> ${escapeHTML(item.detail)}</li>`)
    .join('');

  const logBox = $('#adminVisitLog');
  if (!stats.log.length) {
    logBox.innerHTML = '<div class="muted-note">لا توجد سجلات دخول بعد.</div>';
  } else {
    logBox.innerHTML = stats.log.slice(0, 12).map((entry, idx) => `
      <div class="qa-row">
        <b>دخول #${stats.totalVisits - idx} — جهاز ${escapeHTML(entry.deviceId)}</b>
        <p>${escapeHTML(entry.time)} • ${escapeHTML(entry.path)}</p>
      </div>
    `).join('');
  }
}

function syncAdminLockUI() {
  const hasCustomHash = !!localStorage.getItem(ADMIN_PASS_HASH_KEY);
  $('#adminFirstSetupBox').classList.toggle('hidden', hasCustomHash);
  $('#adminGateHint').textContent = hasCustomHash
    ? 'هذه الصفحة محمية بباسوورد الأدمن الخاص بك. أدخل الباسوورد لفتح خزنة مفتاح AI والإحصائيات.'
    : `أدخل باسوورد الأدمن (الافتراضي: ${DEFAULT_ADMIN_PASS}) أو عيّن باسووردًا جديدًا خاصًا بك بالأسفل.`;

  $('#adminLockView').classList.toggle('hidden', adminUnlocked);
  $('#adminUnlockedView').classList.toggle('hidden', !adminUnlocked);
  if (adminUnlocked) {
    renderAdminDashboard();
  }
}

function openAdminPage() {
  navigate('admin');
  syncAdminLockUI();
  if (!adminUnlocked) {
    $('#adminPasswordInput').value = '';
    setTimeout(() => $('#adminPasswordInput')?.focus(), 80);
  }
}

/* Settings & Protected AI Vault */
function refreshAiBadge() {
  const hasKey = !!(localStorage.getItem(KEY_STORAGE) || '').trim();
  const badge = $('#geminiStatusBadge');
  if (badge) {
    badge.textContent = hasKey ? 'مفتاح AI محمي ✓' : 'سحابي مجاني جاهز ✓';
    badge.classList.add('online');
  }
  const adminChip = $('#adminAiStatusChip');
  if (adminChip) {
    adminChip.textContent = hasKey ? 'مفتاح AI محفوظ ✓' : 'الوضع السحابي المجاني ✓';
  }
  if (adminUnlocked) {
    renderAdminDashboard();
  }
}

function initAdminAndSettings() {
  const savedKey = localStorage.getItem(KEY_STORAGE) || '';
  $('#geminiKey').value = savedKey;
  refreshAiBadge();
  syncAdminLockUI();

  $('#openAdminGateBtn')?.addEventListener('click', openAdminPage);
  $('#settingsOpenAdminBtn')?.addEventListener('click', openAdminPage);

  $('#lockAdminBtn')?.addEventListener('click', () => {
    adminUnlocked = false;
    $('#adminPasswordInput').value = '';
    syncAdminLockUI();
    toast('تم قفل صفحة الأدمن.');
  });

  $('#adminUnlockForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const typed = $('#adminPasswordInput').value || '';
    const storedHash = localStorage.getItem(ADMIN_PASS_HASH_KEY);
    const typedHash = await sha256Hex(typed);

    const isValid = storedHash
      ? typedHash === storedHash
      : typed === DEFAULT_ADMIN_PASS;

    if (!isValid) {
      toast('باسوورد الأدمن غير صحيح!');
      return;
    }

    if (!storedHash) {
      localStorage.setItem(ADMIN_PASS_HASH_KEY, typedHash);
    }

    adminUnlocked = true;
    $('#adminPasswordInput').value = '';
    syncAdminLockUI();
    toast('مرحبًا بك في صفحة الأدمن ✓');
  });

  $('#setInitialAdminPassBtn')?.addEventListener('click', async () => {
    const newPass = ($('#newAdminPassInput').value || '').trim();
    if (newPass.length < 4) {
      return toast('اختر باسووردًا من 4 أحرف أو أرقام على الأقل.');
    }
    const h = await sha256Hex(newPass);
    localStorage.setItem(ADMIN_PASS_HASH_KEY, h);
    $('#newAdminPassInput').value = '';
    adminUnlocked = true;
    syncAdminLockUI();
    toast('تم حفظ باسوورد الأدمن وفتح الصفحة!');
  });

  $('#changeAdminPassForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!adminUnlocked) return toast('افتح صفحة الأدمن أولًا.');
    const nextPass = ($('#changeAdminPassInput').value || '').trim();
    if (nextPass.length < 4) {
      return toast('يجب أن يكون الباسوورد 4 أحرف على الأقل.');
    }
    const h = await sha256Hex(nextPass);
    localStorage.setItem(ADMIN_PASS_HASH_KEY, h);
    $('#changeAdminPassInput').value = '';
    toast('تم تحديث باسوورد الأدمن بنجاح ✓');
  });

  $('#toggleKeyVisibilityBtn')?.addEventListener('click', () => {
    if (!adminUnlocked) return;
    const inp = $('#geminiKey');
    inp.type = inp.type === 'password' ? 'text' : 'password';
  });

  $('#clearVisitLogBtn')?.addEventListener('click', () => {
    if (!adminUnlocked) return;
    localStorage.removeItem(ADMIN_VISIT_LOG_KEY);
    recordSiteVisit();
    renderAdminDashboard();
    toast('تم تحديث سجل الدخول.');
  });

  $('#saveGeminiKey').addEventListener('click', () => {
    if (!adminUnlocked) return toast('ادخل بباسوورد الأدمن أولًا.');
    const val = $('#geminiKey').value.trim();
    if (!val) {
      localStorage.removeItem(KEY_STORAGE);
      refreshAiBadge();
      return toast('تم تفعيل الوضع السحابي المجاني بدون مفتاح.');
    }
    localStorage.setItem(KEY_STORAGE, val);
    $('#geminiKey').type = 'password';
    refreshAiBadge();
    toast('تم حفظ مفتاح AI بأمان داخل صفحة الأدمن!');
  });

  $('#clearGeminiKey').addEventListener('click', () => {
    if (!adminUnlocked) return toast('ادخل بباسوورد الأدمن أولًا.');
    localStorage.removeItem(KEY_STORAGE);
    $('#geminiKey').value = '';
    refreshAiBadge();
    toast('تمت إزالة المفتاح والعودة للوضع السحابي المجاني.');
  });

  $('#testGeminiBtn').addEventListener('click', async () => {
    if (!adminUnlocked) return toast('ادخل بباسوورد الأدمن أولًا.');
    const val = ($('#geminiKey').value || localStorage.getItem(KEY_STORAGE) || '').trim();
    toast('جارٍ اختبار الاتصال...');
    try {
      const { model } = await callAI(val, 'Reply with OK', 15);
      if (val) localStorage.setItem(KEY_STORAGE, val);
      refreshAiBadge();
      toast(`الاتصال شغال عبر ${model} ✦`);
    } catch (err) {
      toast(`تنبيه: ${err.message}`);
    }
  });

  $('#studentName').value = data.profile.name;
  $('#schoolYear').value = data.profile.year;
  $('#track').value = data.profile.track;

  $('#profileForm').addEventListener('submit', e => {
    e.preventDefault();
    data.profile = {
      name: $('#studentName').value.trim() || 'طالب ATLAS',
      year: $('#schoolYear').value,
      track: $('#track').value
    };
    saveData();
    toast('تم حفظ البيانات.');
  });

  $('#langBtn').addEventListener('click', () => {
    data.language = data.language === 'ar' ? 'en' : 'ar';
    applyLanguage();
    saveData();
  });

  $('#exportData').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'atlas-v6-1-backup.json';
    a.click();
  });

  $('#resetData').addEventListener('click', () => {
    if (!confirm('إعادة ضبط جميع بيانات ATLAS V7.1.1؟')) return;
    localStorage.clear();
    location.reload();
  });
}

function init() {
  document.body.dataset.accent = data.accent || 'crimson';
  $$('.swatch').forEach(s => {
    s.classList.toggle('selected', s.dataset.accent === data.accent);
    s.addEventListener('click', () => applyAccent(s.dataset.accent));
  });

  $$('.dock-item').forEach(b => b.addEventListener('click', () => navigate(b.dataset.page)));
  $$('[data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)));

  $('#prevBookSheetBtn')?.addEventListener('click', () => {
    bookSheetIndex = Math.max(0, bookSheetIndex - 1);
    renderSummariesPage();
  });
  $('#nextBookSheetBtn')?.addEventListener('click', () => {
    const total = buildBookSheetsForLesson(data.currentLesson || getAvailableSummaryLessons()[0] || { lessonTitle: '', review: '' }).length;
    bookSheetIndex = Math.min(Math.max(0, total - 1), bookSheetIndex + 1);
    renderSummariesPage();
  });
  $('#toggleAllSheetsBtn')?.addEventListener('click', () => {
    showAllBookSheets = !showAllBookSheets;
    renderSummariesPage();
  });
  $('#summariesExportPdfBtn')?.addEventListener('click', () => {
    exportStudyPdf(data.currentLesson || getAvailableSummaryLessons()[0]);
  });

  $('#prevLessonBtn').addEventListener('click', () => runSingleLesson((data.currentLessonIndex || 0) - 1));
  $('#nextLessonBtn').addEventListener('click', () => runSingleLesson((data.currentLessonIndex || 0) + 1));
  $('#downloadLessonPdfBtn').addEventListener('click', () => exportStudyPdf(data.currentLesson));
  $('#startQuiz').addEventListener('click', archiveAndStartQuiz);
  $('#nextQuestion').addEventListener('click', advanceQuiz);
  $('#closeCelebration').addEventListener('click', () => $('#celebration').classList.add('hidden'));

  initSourceTabs();
  initAnalyzer();
  initSchedule();
  recordSiteVisit();
  initAdminAndSettings();
  applyLanguage();
  renderStudio();
  renderDashboard();

  window.addEventListener('resize', () => updateDockIndicator($('.dock-item.active')));
  requestAnimationFrame(() => updateDockIndicator($('.dock-item.active')));


  if (isProxyValidationErrorText(data.sourceText)) {
    data.sourceText = '';
    data.currentLesson = null;
    data.lessonsQueue = [];
    saveData();
  }

  if (data.sourceText) {
    $('#extractedText').value = data.sourceText;
    updateCharCounter();
    $('#sendToStudio').disabled = false;
  }
}

init();
