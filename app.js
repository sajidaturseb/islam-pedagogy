(() => {
  'use strict';

  const params = new URLSearchParams(location.search);
  const isRussian = params.get('lang') === 'ru';
  const t = (tt, ru) => isRussian ? ru : tt;
  const tatarLessons = Array.isArray(window.COURSE_DATA) ? window.COURSE_DATA : [];
  const lessons = isRussian ? (Array.isArray(window.COURSE_DATA_RU) ? window.COURSE_DATA_RU : []) : tatarLessons;
  const byNumber = new Map(lessons.map(lesson => [lesson.n, lesson]));
  const requested = Number(params.get('lesson'));
  let current = byNumber.get(requested) || lessons[0];
  let reviewIndex = 0;
  let quizIndex = 0;
  let quizAnswers = [];
  let openText = '';
  let checked = false;
  let startedAt = 0;
  let attemptId = '';
  let sent = false;
  let sending = false;
  const resultsEndpoint = 'https://kxwhwmxzmtvueksyayvz.supabase.co/functions/v1/submit-pedagogy-quiz';
  const $ = id => document.getElementById(id);
  function setupLanguage() {
    document.documentElement.lang = isRussian ? 'ru' : 'tt';
    const nav = document.createElement('nav');
    nav.className = 'language-switch';
    nav.setAttribute('aria-label', 'Язык / Тел');
    for (const [label, lang] of [['Татарча', 'tt'], ['Русский', 'ru']]) {
      const link = document.createElement('a');
      const url = new URL(location.href);
      if (lang === 'tt') url.searchParams.delete('lang');
      else url.searchParams.set('lang', 'ru');
      link.href = url.toString();
      link.textContent = label;
      link.lang = lang;
      if ((lang === 'ru') === isRussian) link.setAttribute('aria-current', 'page');
      nav.append(link);
    }
    document.querySelector('.top').insertBefore(nav, $('coursePill'));
    if (!isRussian) return;
    const set = (selector, value) => {
      const node = document.querySelector(selector);
      if (node) node.textContent = value;
    };
    const label = (selector, value) => {
      const node = document.querySelector(selector);
      if (node?.firstChild) node.firstChild.textContent = value;
    };
    set('.brand strong', 'Исламская педагогика');
    set('.brand small', '25 УРОКОВ');
    set('#home .grid > div > .eyebrow', 'Исламская педагогика');
    set('#home h1', 'Уроки и проверка знаний');
    set('#home .lead', 'На каждом уроке сначала повторяем тему по шести вопросам, затем проверяем знания и педагогические решения.');
    set('#home .teacher .eyebrow', 'Для преподавателя');
    set('#home .teacher h2', 'Ссылка на урок');
    set('#home .teacher > p:nth-of-type(2)', 'Выберите урок и группу, затем отправьте ученику готовую ссылку.');
    label('#home .teacher label:nth-of-type(1)', 'Урок');
    label('#home .teacher label:nth-of-type(2)', 'Группа');
    set('#copyLinkBtn', 'Скопировать ссылку');
    set('#home .teacher a', 'Журнал результатов →');
    set('#intro .eyebrow', 'Текст урока');
    set('#startReviewBtn', 'Перейти к вопросам');
    set('#review .eyebrow', 'Повторение по вопросам');
    set('#review .lead', 'Сначала обдумайте ответ сами, затем сравните с готовым.');
    set('#reviewAnswer strong', 'Ответ');
    set('#showAnswerBtn', 'Посмотреть ответ');
    set('#identity .eyebrow', 'Сведения об ученике');
    set('#identity h2', 'Кто проходит тест?');
    set('#identity .lead', 'Напишите имя и фамилию и выберите свою группу, чтобы результат был виден преподавателю.');
    label('#identity label:nth-of-type(1)', 'Имя и фамилия');
    label('#identity label:nth-of-type(2)', 'Группа');
    set('#startTestBtn', 'Начать тест');
    label('#openWrap label', 'Ваш ответ');
    $('openAnswer').placeholder = 'Напишите здесь своими словами';
    set('#result .eyebrow', 'Урок завершён');
    set('#result h1', 'Машааллах, вы прошли урок!');
    set('#result .score div:nth-child(1) span', 'Верных ответов');
    set('#result .score div:nth-child(2) span', 'Знание');
    set('#result .score div:nth-child(3) span', 'Педагогическая ситуация');
    set('#result .note', 'Практический шаг: результат не сводится к баллам. Попробуйте применить мысль из открытого задания на следующем занятии.');
    set('#result h2', 'Ваш открытый ответ');
    set('#sendResultBtn', 'Отправить ещё раз');
    set('#retryBtn', 'Пройти ещё раз');
  }
  function fillGroupSelect(id, placeholder) {
    const select = $(id);
    select.add(new Option(placeholder, ''));
    const block = document.createElement('optgroup');
    block.label = 'Остазлар, 1 курс';
    for (let number = 1; number <= 3; number++) {
      const value = `Остазлар, 1 курс — ${number} группа`;
      block.append(new Option(value, value));
    }
    select.add(block);
  }
  const screens = ['home', 'intro', 'review', 'identity', 'quiz', 'result'];
  const stageNames = {
    intro: t('Дәрес белән танышу', 'Знакомство с уроком'), review: t('Сораулар аша кабатлау', 'Повторение по вопросам'),
    identity: t('Укучы турында мәгълүмат', 'Сведения об ученике'), quiz: t('Белемне тикшерү', 'Проверка знаний'), result: t('Дәрес тәмам', 'Урок завершён')
  };

  function show(screen) {
    screens.forEach(name => $(name).classList.toggle('hidden', name !== screen));
    $('progress').classList.toggle('hidden', screen === 'home');
    if (screen !== 'home') {
      const step = screens.indexOf(screen);
      $('stageName').textContent = stageNames[screen];
      $('stageCount').textContent = `${step} / 5`;
      $('stageFill').style.width = `${step * 20}%`;
    }
    window.scrollTo(0, 0);
  }

  function setupHome() {
    const cards = $('lessonCards');
    lessons.forEach(lesson => {
      const link = document.createElement('a');
      link.className = 'card';
      link.href = `?lesson=${lesson.n}${isRussian ? '&lang=ru' : ''}`;
      const number = document.createElement('span');
      number.className = 'number';
      number.textContent = lesson.n;
      const title = document.createElement('strong');
      title.textContent = lesson.title;
      link.append(number, title);
      cards.append(link);
      const option = document.createElement('option');
      option.value = lesson.n;
      option.textContent = `${lesson.n}. ${lesson.title}`;
      $('teacherLesson').append(option);
    });
    if (current) $('teacherLesson').value = current.n;
  }

  function setupLesson() {
    if (!current) return;
    $('introTitle').textContent = !isRussian && current.n === 1 ? 'Ислам педагогикасы: асылы һәм максаты' : current.title;
    if (isRussian || current.n !== 1) {
      const reading = (isRussian ? window.READING_DATA_RU : window.READING_DATA)?.[current.n];
      const article = $('lessonReading');
      article.replaceChildren();
      if (!reading) {
        article.textContent = t('Бу дәреснең тексты әзер түгел.', 'Текст этого урока пока недоступен.');
      } else {
        const paragraph = (content, className) => {
          const element = document.createElement('p');
          element.textContent = content;
          if (className) element.className = className;
          return element;
        };
        const heading = content => {
          const element = document.createElement('h2');
          element.textContent = content;
          return element;
        };
        const card = (color, title, content) => {
          const element = document.createElement('div');
          element.className = `reading-card ${color}`;
          element.append(heading(title), paragraph(content));
          return element;
        };
        article.append(paragraph(reading.intro, 'reading-intro'));
        if (current.n === 1 && isRussian) {
          reading.sections.forEach((section, index) => {
            const container = index === 1 || index === 4 ? document.createElement('div') : article;
            if (container !== article) container.className = `reading-card ${index === 1 ? 'green' : 'yellow'}`;
            container.append(heading(section.title), ...section.paragraphs.map(item => paragraph(item)));
            if (section.source) {
              const source = paragraph('', 'reading-source');
              const link = document.createElement('a');
              link.href = 'https://quran.com/62/2';
              link.target = '_blank';
              link.rel = 'noopener noreferrer';
              link.textContent = section.source;
              source.append(link);
              container.append(source);
            }
            if (container !== article) article.append(container);
          });
          $('introInstructions').textContent = reading.instructions;
        } else {
          reading.sections.forEach(([title, content], index) => {
            article.append(heading(title), paragraph(content));
            if (index === 0) article.append(card('green', ...reading.principle));
          });
          article.append(card('yellow', t('Дәреснең төп фикере', 'Главная мысль урока'), reading.takeaway));
          $('introInstructions').textContent = t('Текстны укыгач, алты сорауга үзегез җавап биреп карагыз һәм әзер җавап белән чагыштырыгыз. Аннары белемне һәм педагогик карарны тикшерү башлана.', 'Прочитав текст, попробуйте самостоятельно ответить на шесть вопросов и сравните свои ответы с готовыми. Затем начнётся проверка знаний и педагогических решений.');
        }
      }
    }
    if (byNumber.has(requested)) {
      document.title = t(`${current.n} нче дәрес — Ислам педагогикасы`, `Урок ${current.n} — Исламская педагогика`);
      $('coursePill').textContent = t(`${current.n} нче дәрес`, `Урок ${current.n}`);
    } else {
      document.title = t('Ислам педагогикасы дәресләре', 'Уроки исламской педагогики');
      $('coursePill').textContent = t('25 дәрес', '25 уроков');
    }
  }

  function lessonUrl() {
    const url = new URL(location.href);
    url.search = '';
    url.searchParams.set('lesson', $('teacherLesson').value);
    if (isRussian) url.searchParams.set('lang', 'ru');
    const group = $('teacherGroup').value.trim();
    if (group) url.searchParams.set('group', group);
    return url.toString();
  }

  async function copyText(text, fallbackInput) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      if (fallbackInput) {
        fallbackInput.value = text;
        fallbackInput.classList.remove('hidden');
        fallbackInput.focus();
        fallbackInput.select();
      }
      return false;
    }
  }

  function renderReview() {
    const item = current.study[reviewIndex];
    $('reviewCounter').textContent = `${reviewIndex + 1} / ${current.study.length}`;
    $('reviewQuestion').textContent = `${reviewIndex + 1}. ${item.q}`;
    $('reviewAnswerText').textContent = item.a;
    $('reviewAnswer').classList.add('hidden');
    $('showAnswerBtn').classList.remove('hidden');
    $('nextReviewBtn').classList.add('hidden');
    $('nextReviewBtn').textContent = reviewIndex === current.study.length - 1 ? t('Тестка әзерләнергә', 'Перейти к тесту') : t('Киләсе сорау', 'Следующий вопрос');
  }

  function renderQuiz() {
    const isOpen = quizIndex === current.questions.length;
    checked = false;
    $('quizError').classList.add('hidden');
    $('quizFeedback').classList.add('hidden');
    $('quizOptions').replaceChildren();
    $('quizOptions').classList.toggle('hidden', isOpen);
    $('openWrap').classList.toggle('hidden', !isOpen);
    $('quizEyebrow').textContent = isOpen ? t('Гамәл · ачык бирем', 'Практика · открытое задание') : `${quizIndex < 3 ? t('Белем', 'Знание') : t('Педагогик хәл', 'Педагогическая ситуация')} · ${quizIndex + 1} / 5`;
    $('nextQuizBtn').textContent = isOpen ? t('Дәресне тәмамларга', 'Завершить урок') : t('Тикшерергә', 'Проверить');
    if (isOpen) {
      $('quizQuestion').textContent = current.open;
      $('openAnswer').value = openText;
      return;
    }
    const item = current.questions[quizIndex];
    $('quizQuestion').textContent = item.q;
    item.o.forEach((answer, index) => {
      const label = document.createElement('label');
      label.className = 'option';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'choice';
      input.value = String(index);
      const letter = document.createElement('span');
      letter.className = 'letter';
      letter.textContent = (isRussian ? ['А', 'Б', 'В'] : ['А', 'Ә', 'Б'])[index];
      const text = document.createElement('span');
      text.textContent = answer;
      label.append(input, letter, text);
      $('quizOptions').append(label);
    });
  }

  function finish() {
    const right = current.questions.map((question, index) => Number(quizAnswers[index] === question.a));
    $('scoreText').textContent = `${right.reduce((a, b) => a + b, 0)} / 5`;
    $('theoryText').textContent = `${right.slice(0, 3).reduce((a, b) => a + b, 0)} / 3`;
    $('situationText').textContent = `${right.slice(3).reduce((a, b) => a + b, 0)} / 2`;
    $('resultText').textContent = `${$('studentName').value.trim()} · ${$('studentGroup').value.trim()}. ${t('Җавапларны карап, дәресне кабат үтәргә мөмкин.', 'Вы можете просмотреть ответы и пройти урок ещё раз.')}`;
    $('openPreview').textContent = openText;
    $('sendResultBtn').disabled = false;
    $('sendResultBtn').classList.add('hidden');
    $('sendInstruction').textContent = '';
    $('sendInstruction').classList.add('hidden');
    $('resultSendNote').textContent = '';
    show('result');
    void sendResult();
  }

  if (!current || lessons.length !== 25) {
    document.querySelector('main').textContent = t('Дәрес мәгълүматларын йөкләп булмады.', 'Не удалось загрузить материалы урока.');
    return;
  }
  setupLanguage();
  setupHome();
  setupLesson();
  fillGroupSelect('teacherGroup', 'Группу выберет ученик');
  fillGroupSelect('studentGroup', 'Выберите группу');
  const presetGroup = params.get('group') || '';
  if (presetGroup && [...$('studentGroup').options].some(option => option.value === presetGroup)) {
    $('studentGroup').value = presetGroup;
  }

  $('copyLinkBtn').addEventListener('click', async () => {
    const copied = await copyText(lessonUrl(), $('teacherLink'));
    $('copyNote').textContent = copied ? t('Сылтама күчереп алынды.', 'Ссылка скопирована.') : t('Сылтаманы астагы юлдан күчереп алыгыз.', 'Скопируйте ссылку из поля ниже.');
  });
  for (const id of ['teacherLesson', 'teacherGroup']) {
    $(id).addEventListener('change', () => {
      $('teacherLink').classList.add('hidden');
      $('copyNote').textContent = '';
    });
  }
  $('startReviewBtn').addEventListener('click', () => { reviewIndex = 0; renderReview(); show('review'); });
  $('showAnswerBtn').addEventListener('click', () => {
    $('reviewAnswer').classList.remove('hidden');
    $('showAnswerBtn').classList.add('hidden');
    $('nextReviewBtn').classList.remove('hidden');
  });
  $('nextReviewBtn').addEventListener('click', () => {
    if (++reviewIndex < current.study.length) { renderReview(); window.scrollTo(0, 0); }
    else show('identity');
  });
  $('startTestBtn').addEventListener('click', () => {
    if (!$('studentName').value.trim() || !$('studentGroup').value.trim()) {
      $('identityError').textContent = t('Исем-фамилияне языгыз һәм группаны сайлагыз.', 'Напишите имя и фамилию и выберите группу.');
      $('identityError').classList.remove('hidden');
      return;
    }
    $('identityError').classList.add('hidden');
    quizIndex = 0;
    quizAnswers = Array(current.questions.length).fill(null);
    openText = '';
    startedAt = Date.now();
    attemptId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    sent = false;
    renderQuiz();
    show('quiz');
  });
  $('nextQuizBtn').addEventListener('click', () => {
    if (quizIndex < current.questions.length) {
      if (checked) { quizIndex++; renderQuiz(); window.scrollTo(0, 0); return; }
      const chosen = document.querySelector('input[name="choice"]:checked');
      if (!chosen) {
        $('quizError').textContent = t('Бер җавапны сайлагыз.', 'Выберите один ответ.');
        $('quizError').classList.remove('hidden');
        return;
      }
      const selected = Number(chosen.value);
      const item = current.questions[quizIndex];
      const correct = selected === item.a;
      quizAnswers[quizIndex] = selected;
      checked = true;
      document.querySelectorAll('.option').forEach((option, index) => {
        option.classList.add('locked');
        option.querySelector('input').disabled = true;
        if (index === item.a) option.classList.add('correct');
        if (index === selected && !correct) option.classList.add('wrong');
      });
      $('quizFeedback').className = `feedback ${correct ? 'right' : 'wrong'}`;
      $('feedbackTitle').textContent = correct ? t('Дөрес җавап!', 'Верный ответ!') : t('Бу җавап дөрес түгел.', 'Этот ответ неверен.');
      $('feedbackText').textContent = correct ? item.basis : `${t('Дөрес җавап:', 'Верный ответ:')} ${item.o[item.a]}. ${item.basis}`;
      $('quizError').classList.add('hidden');
      $('nextQuizBtn').textContent = t('Алга', 'Далее');
      return;
    }
    openText = $('openAnswer').value.trim();
    if (!openText) {
      $('quizError').textContent = t('Ачык биремгә җавап языгыз.', 'Напишите ответ на открытое задание.');
      $('quizError').classList.remove('hidden');
      return;
    }
    finish();
  });
  async function sendResult() {
    const button = $('sendResultBtn');
    if (sent || sending) return;
    button.disabled = true;
    sending = true;
    button.classList.add('hidden');
    $('sendInstruction').textContent = '';
    $('sendInstruction').classList.add('hidden');
    $('resultSendNote').textContent = '';
    const score = current.questions.reduce((sum, question, index) => sum + Number(quizAnswers[index] === question.a), 0);
    const payload = {
      attemptId,
      studentName: $('studentName').value.trim(),
      group: $('studentGroup').value.trim(),
      lessonId: current.n,
      lessonTitle: tatarLessons[current.n - 1].title,
      score,
      total: 5,
      durationSeconds: Math.min(86400, Math.max(1, Math.round((Date.now() - startedAt) / 1000))),
      answers: current.questions.map((question, index) => ({
        number: index + 1,
        selected: quizAnswers[index],
        correct: question.a,
        isCorrect: quizAnswers[index] === question.a
      })),
      openQuestion: current.open,
      openAnswer: openText
    };
    try {
      const response = await fetch(resultsEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || 'send_failed');
      sent = true;
      $('sendInstruction').textContent = t('Эшегез укытучы журналына теркәлде.', 'Ваша работа записана в журнале преподавателя.');
      $('sendInstruction').classList.remove('hidden');
      $('resultSendNote').textContent = '';
    } catch {
      button.disabled = false;
      button.textContent = t('Кабат җибәрергә', 'Отправить ещё раз');
      button.classList.remove('hidden');
      $('sendInstruction').textContent = t('Эшегез журналга теркәлмәде. Кабат җибәрергә кирәк.', 'Работа не записана в журнале. Отправьте ещё раз.');
      $('sendInstruction').classList.remove('hidden');
      $('resultSendNote').textContent = '';
    } finally {
      sending = false;
    }
  }
  $('sendResultBtn').addEventListener('click', sendResult);
  $('retryBtn').addEventListener('click', () => {
    if (!sent && !confirm(t('Нәтиҗә әле укытучыга җибәрелмәде. Чыннан да кабат үтәргәме?', 'Результат ещё не записан в журнале. Вы действительно хотите пройти урок заново?'))) return;
    reviewIndex = quizIndex = 0;
    quizAnswers = [];
    openText = '';
    $('openAnswer').value = '';
    show('intro');
  });
  show(byNumber.has(requested) ? 'intro' : 'home');
})();

