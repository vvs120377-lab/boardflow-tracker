(() => {
  'use strict';

  /* =========================================================
     Constants & data model
     ========================================================= */
  const STORAGE_KEY = 'boardflow.v1';
  const APP_VERSION = 1;

  const STATUSES = {
    done: { key: 'done', label: 'Готово', color: '#10B981' },
    progress: { key: 'progress', label: 'В работе', color: '#F59E0B' },
    review: { key: 'review', label: 'На проверке', color: '#3B82F6' },
    stuck: { key: 'stuck', label: 'Застряло', color: '#EF4444' },
    todo: { key: 'todo', label: 'Не начато', color: '#94A3B8' }
  };
  const STATUS_KEYS = ['done', 'progress', 'review', 'stuck', 'todo'];

  const PRIORITIES = {
    critical: { key: 'critical', label: 'Критический', color: '#DC2626' },
    high: { key: 'high', label: 'Высокий', color: '#7C3AED' },
    medium: { key: 'medium', label: 'Средний', color: '#2563EB' },
    low: { key: 'low', label: 'Низкий', color: '#0EA5E9' }
  };
  const PRIORITY_KEYS = ['critical', 'high', 'medium', 'low'];

  const BOARD_ICONS = {
    rocket: 'rocket',
    code: 'code',
    megaphone: 'megaphone',
    layers: 'layers'
  };

  const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const MONTHS_FULL = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

  /* =========================================================
     Helpers
     ========================================================= */
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(124, 58, 237, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function uid(prefix) {
    const random = Math.random().toString(36).slice(2, 8);
    return `${prefix || 'id'}-${Date.now().toString(36)}-${random}`;
  }

  function toISODate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function dateOffset(days) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + days);
    return toISODate(date);
  }

  function parseISODate(iso) {
    if (!iso || typeof iso !== 'string') return null;
    const parts = iso.split('-').map(Number);
    if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function startOfToday() {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
  }

  function isOverdue(task) {
    if (!task || !task.deadline || task.status === 'done') return false;
    const date = parseISODate(task.deadline);
    return Boolean(date && date < startOfToday());
  }

  function isDeadlineToday(task) {
    if (!task || !task.deadline || task.status === 'done') return false;
    const date = parseISODate(task.deadline);
    return Boolean(date && date.getTime() === startOfToday().getTime());
  }

  function formatDeadline(iso) {
    const date = parseISODate(iso);
    if (!date) return 'Без срока';
    const today = startOfToday();
    const diff = Math.round((date - today) / 86400000);
    if (diff === 0) return 'Сегодня';
    if (diff === 1) return 'Завтра';
    if (diff === -1) return 'Вчера';
    const sameYear = date.getFullYear() === today.getFullYear();
    const base = `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
    return sameYear ? base : `${base} ${date.getFullYear()}`;
  }

  function formatFullDate(iso) {
    const date = parseISODate(iso);
    if (!date) return 'Без срока';
    return `${date.getDate()} ${MONTHS_FULL[date.getMonth()]} ${date.getFullYear()}`;
  }

  function formatNumber(value) {
    return new Intl.NumberFormat('ru-RU').format(Number(value) || 0);
  }

  function formatHours(value) {
    return `${formatNumber(value)} ч`;
  }

  function plural(count, one, few, many) {
    const n = Math.abs(Number(count)) % 100;
    const n1 = n % 10;
    if (n > 10 && n < 20) return many;
    if (n1 > 1 && n1 < 5) return few;
    if (n1 === 1) return one;
    return many;
  }

  function formatTaskCount(count) {
    return `${count} ${plural(count, 'задача', 'задачи', 'задач')}`;
  }

  function getInitials(name) {
    const words = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return '—';
    return words.slice(0, 2).map((word) => word[0]).join('').toUpperCase();
  }

  function getEmployee(employeeId) {
    return state.employees.find((employee) => employee.id === employeeId) || {
      id: 'unassigned',
      name: 'Без ответственного',
      role: 'Не назначен',
      color: '#94A3B8'
    };
  }

  function getActiveBoard() {
    return state.boards.find((board) => board.id === state.activeBoardId) || state.boards[0];
  }

  function getBoardTasks(board) {
    return board.groups.reduce((tasks, group) => tasks.concat(group.tasks), []);
  }

  function countBoardTasks(board) {
    return board.groups.reduce((total, group) => total + group.tasks.length, 0);
  }

  function findTask(taskId) {
    for (const board of state.boards) {
      for (const group of board.groups) {
        const task = group.tasks.find((item) => item.id === taskId);
        if (task) return { task, group, board };
      }
    }
    return null;
  }

  function truncate(value, length) {
    const text = String(value || '');
    return text.length > length ? `${text.slice(0, length - 1)}…` : text;
  }

  function hasActiveFilters() {
    return Boolean(filters.search.trim()) || filters.status !== 'all' || filters.assignee !== 'all';
  }

  /* =========================================================
     Demo data
     ========================================================= */
  function createEmployees() {
    return [
      { id: 'emp-anna', name: 'Анна Соколова', role: 'Product Lead', color: '#7C3AED' },
      { id: 'emp-maxim', name: 'Максим Орлов', role: 'Frontend-разработчик', color: '#0EA5E9' },
      { id: 'emp-daria', name: 'Дарья Лебедева', role: 'Product Designer', color: '#EC4899' },
      { id: 'emp-ilya', name: 'Илья Морозов', role: 'Backend-разработчик', color: '#10B981' },
      { id: 'emp-sofia', name: 'София Волкова', role: 'Marketing Lead', color: '#F59E0B' },
      { id: 'emp-artem', name: 'Артём Кузнецов', role: 'QA-инженер', color: '#6366F1' }
    ];
  }

  function seedTask(id, title, assigneeId, status, priority, deadlineDays, budget) {
    return {
      id,
      title,
      assigneeId,
      status,
      priority,
      deadline: dateOffset(deadlineDays),
      budget
    };
  }

  function createSeedState(theme) {
    return {
      version: APP_VERSION,
      theme: theme === 'dark' ? 'dark' : 'light',
      activeBoardId: 'board-launch',
      employees: createEmployees(),
      boards: [
        {
          id: 'board-launch',
          title: 'Запуск продукта и маркетинг',
          tag: 'Маркетинг',
          description: 'Вывод продукта на рынок: запуск, коммуникации и первая волна роста.',
          accent: '#7C3AED',
          icon: 'rocket',
          groups: [
            {
              id: 'group-launch-sprint',
              title: 'Текущий спринт',
              accent: '#7C3AED',
              tasks: [
                seedTask('task-launch-01', 'Финальный лендинг продукта', 'emp-anna', 'progress', 'critical', 4, 42),
                seedTask('task-launch-02', 'Бренд-кампания «Новый ритм»', 'emp-sofia', 'review', 'high', 6, 68),
                seedTask('task-launch-03', 'Email-цепочка прогрева', 'emp-daria', 'todo', 'medium', 11, 24),
                seedTask('task-launch-04', 'Пресс-кит и медиаплан', 'emp-anna', 'stuck', 'high', -5, 36)
              ]
            },
            {
              id: 'group-launch-queue',
              title: 'В очереди',
              accent: '#0EA5E9',
              tasks: [
                seedTask('task-launch-05', 'Сегментация базы и CRM-триггеры', 'emp-sofia', 'todo', 'medium', 16, 30),
                seedTask('task-launch-06', 'A/B тест посадочной страницы', 'emp-maxim', 'todo', 'low', 14, 18),
                seedTask('task-launch-07', 'Партнёрский вебинар', 'emp-anna', 'progress', 'medium', 8, 22)
              ]
            },
            {
              id: 'group-launch-done',
              title: 'Завершено',
              accent: '#10B981',
              tasks: [
                seedTask('task-launch-08', 'Исследование аудитории', 'emp-daria', 'done', 'high', -14, 26),
                seedTask('task-launch-09', 'Позиционирование и tone of voice', 'emp-anna', 'done', 'medium', -12, 20)
              ]
            }
          ]
        },
        {
          id: 'board-platform',
          title: 'Разработка веб-платформы',
          tag: 'Разработка',
          description: 'Разработка веб-платформы: от онбординга до стабильного релиза.',
          accent: '#2563EB',
          icon: 'code',
          groups: [
            {
              id: 'group-platform-sprint',
              title: 'Текущий спринт',
              accent: '#2563EB',
              tasks: [
                seedTask('task-platform-01', 'Онбординг и авторизация', 'emp-ilya', 'progress', 'critical', 2, 54),
                seedTask('task-platform-02', 'Дашборд аналитики', 'emp-maxim', 'review', 'high', 5, 46),
                seedTask('task-platform-03', 'Рефакторинг API платежей', 'emp-ilya', 'stuck', 'critical', -2, 38),
                seedTask('task-platform-04', 'Мобильная адаптация кабинета', 'emp-maxim', 'progress', 'high', 9, 32)
              ]
            },
            {
              id: 'group-platform-queue',
              title: 'В очереди',
              accent: '#F59E0B',
              tasks: [
                seedTask('task-platform-05', 'Уведомления в реальном времени', 'emp-ilya', 'todo', 'medium', 15, 28),
                seedTask('task-platform-06', 'E2E-тесты критических сценариев', 'emp-artem', 'todo', 'high', 13, 34)
              ]
            },
            {
              id: 'group-platform-done',
              title: 'Завершено',
              accent: '#10B981',
              tasks: [
                seedTask('task-platform-07', 'Дизайн-система и UI-кит', 'emp-daria', 'done', 'high', -9, 40),
                seedTask('task-platform-08', 'Настройка CI/CD', 'emp-ilya', 'done', 'medium', -7, 16)
              ]
            }
          ]
        },
        {
          id: 'board-content',
          title: 'Контент-план и SMM',
          tag: 'SMM',
          description: 'Контент-план, SMM и регулярные публикации для роста аудитории.',
          accent: '#F59E0B',
          icon: 'megaphone',
          groups: [
            {
              id: 'group-content-december',
              title: 'Декабрьская сетка',
              accent: '#F59E0B',
              tasks: [
                seedTask('task-content-01', 'Контент-план на декабрь', 'emp-sofia', 'done', 'high', -6, 14),
                seedTask('task-content-02', 'Серия Reels «За кулисами»', 'emp-daria', 'progress', 'medium', 3, 22),
                seedTask('task-content-03', 'Кейс клиента: как ускорили запуск', 'emp-sofia', 'review', 'high', 1, 18),
                seedTask('task-content-04', 'Календарь праздничных акций', 'emp-anna', 'todo', 'critical', 7, 20)
              ]
            },
            {
              id: 'group-content-production',
              title: 'Идеи и производство',
              accent: '#8B5CF6',
              tasks: [
                seedTask('task-content-05', 'Рубрика «Разбор недели»', 'emp-sofia', 'todo', 'low', 18, 12),
                seedTask('task-content-06', 'Съёмка продуктовых карточек', 'emp-daria', 'stuck', 'medium', -4, 26)
              ]
            },
            {
              id: 'group-content-published',
              title: 'Опубликовано',
              accent: '#10B981',
              tasks: [
                seedTask('task-content-07', 'Дайджест трендов ноября', 'emp-sofia', 'done', 'low', -8, 8),
                seedTask('task-content-08', 'Запуск Telegram-канала', 'emp-sofia', 'done', 'medium', -13, 10)
              ]
            }
          ]
        }
      ]
    };
  }

  /* =========================================================
     Persistence
     ========================================================= */
  function normalizeColor(value, fallback) {
    return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
  }

  function normalizeState(parsed) {
    if (!parsed || !Array.isArray(parsed.boards) || !parsed.boards.length) return null;
    if (!Array.isArray(parsed.employees) || !parsed.employees.length) return null;

    const boards = parsed.boards.filter((board) => {
      return board && typeof board.id === 'string' && Array.isArray(board.groups);
    }).map((board) => {
      board.title = typeof board.title === 'string' && board.title.trim() ? board.title : 'Новая доска';
      board.tag = typeof board.tag === 'string' && board.tag.trim() ? board.tag : 'Доска';
      board.description = typeof board.description === 'string' ? board.description : 'Рабочая доска команды.';
      board.accent = normalizeColor(board.accent, '#7C3AED');
      board.icon = BOARD_ICONS[board.icon] ? board.icon : 'layers';
      board.groups = board.groups.filter((group) => group && Array.isArray(group.tasks)).map((group) => {
        group.title = typeof group.title === 'string' && group.title.trim() ? group.title : 'Без названия';
        group.accent = normalizeColor(group.accent, board.accent);
        group.tasks = group.tasks
          .filter((task) => task && typeof task.id === 'string')
          .map((task) => ({
            id: task.id,
            title: typeof task.title === 'string' && task.title.trim() ? task.title : 'Без названия',
            assigneeId: typeof task.assigneeId === 'string' ? task.assigneeId : '',
            status: STATUSES[task.status] ? task.status : 'todo',
            priority: PRIORITIES[task.priority] ? task.priority : 'medium',
            deadline: typeof task.deadline === 'string' && task.deadline ? task.deadline : null,
            budget: Math.max(0, Math.round(Number(task.budget) || 0))
          }));
        return group;
      });
      return board;
    });

    if (!boards.length) return null;

    return {
      version: APP_VERSION,
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      activeBoardId: boards.some((board) => board.id === parsed.activeBoardId) ? parsed.activeBoardId : boards[0].id,
      employees: parsed.employees.filter((employee) => employee && typeof employee.id === 'string').map((employee) => ({
        id: employee.id,
        name: typeof employee.name === 'string' && employee.name.trim() ? employee.name : 'Без имени',
        role: typeof employee.role === 'string' ? employee.role : '',
        color: normalizeColor(employee.color, '#7C3AED')
      })),
      boards
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return normalizeState(JSON.parse(raw));
    } catch (error) {
      return null;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: APP_VERSION,
        theme: state.theme,
        activeBoardId: state.activeBoardId,
        employees: state.employees,
        boards: state.boards
      }));
    } catch (error) {
      // Storage may be unavailable in private mode; the interface still works in memory.
    }
  }

  function getInitialTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  /* =========================================================
     Runtime state
     ========================================================= */
  let state = loadState() || createSeedState(getInitialTheme());
  let filters = { search: '', status: 'all', assignee: 'all' };
  let popoverEl = null;
  let popoverTrigger = null;
  let highlightTaskId = null;
  let pendingQuickFocus = null;
  let animateGroupsOnce = true;
  let toastCounter = 0;
  const toastTimers = new Map();

  /* =========================================================
     Theme
     ========================================================= */
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const meta = $('#themeColorMeta');
    if (meta) meta.setAttribute('content', state.theme === 'dark' ? '#0F172A' : '#F4F6FB');

    const toggle = $('#themeToggle');
    if (toggle) toggle.setAttribute('aria-pressed', String(state.theme === 'dark'));

    const iconUse = $('#themeIcon use');
    if (iconUse) iconUse.setAttribute('href', state.theme === 'dark' ? '#icon-sun' : '#icon-moon');
  }

  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    saveState();
  }

  /* =========================================================
     Sidebar / team / page heading
     ========================================================= */
  function renderSidebar() {
    const boardList = $('#boardList');
    const boardCount = $('#boardCount');
    if (!boardList) return;

    if (boardCount) boardCount.textContent = String(state.boards.length);

    boardList.innerHTML = state.boards.map((board) => {
      const isActive = board.id === state.activeBoardId;
      const icon = BOARD_ICONS[board.icon] || 'layers';
      return `
        <button class="board-item${isActive ? ' is-active' : ''}" type="button"
          data-action="select-board" data-board-id="${escapeHtml(board.id)}"
          ${isActive ? 'aria-current="page"' : ''}>
          <span class="board-icon" style="background:linear-gradient(135deg, ${board.accent}, ${hexToRgba(board.accent, .7)})">
            <svg class="icon"><use href="#icon-${icon}"></use></svg>
          </span>
          <span class="board-name">${escapeHtml(board.title)}</span>
          <span class="board-count">${countBoardTasks(board)}</span>
        </button>
      `;
    }).join('');
  }

  function renderTeamStacks() {
    const topbarTeam = $('#topbarTeam');
    const sidebarTeam = $('#sidebarTeam');
    const teamCount = $('#teamCount');

    if (teamCount) teamCount.textContent = String(state.employees.length);

    if (topbarTeam) {
      const visible = state.employees.slice(0, 4);
      const extra = state.employees.length - visible.length;
      topbarTeam.innerHTML = visible.map((employee) => `
        <span class="avatar avatar-sm" style="background:${employee.color}" title="${escapeHtml(employee.name)}">${escapeHtml(getInitials(employee.name))}</span>
      `).join('') + (extra > 0 ? `<span class="team-more">+${extra}</span>` : '');
    }

    if (sidebarTeam) {
      sidebarTeam.innerHTML = state.employees.map((employee) => `
        <span class="avatar" style="background:${employee.color}" title="${escapeHtml(employee.name)}">${escapeHtml(getInitials(employee.name))}</span>
      `).join('');
    }
  }

  function renderPageHead() {
    const board = getActiveBoard();
    const title = $('#boardTitle');
    const subtitle = $('#boardSubtitle');
    const tag = $('#boardTag');
    const breadcrumb = $('#breadcrumbBoard');
    const members = $('#boardMembers');

    if (title) title.textContent = board.title;
    if (subtitle) subtitle.textContent = board.description || 'Рабочая доска команды.';
    if (tag) tag.textContent = board.tag || 'Доска';
    if (breadcrumb) breadcrumb.textContent = board.title;
    document.title = `${board.title} — BoardFlow`;

    if (members) {
      const uniqueIds = [...new Set(getBoardTasks(board).map((task) => task.assigneeId))].filter(Boolean);
      const employees = uniqueIds.map(getEmployee).slice(0, 4);
      const extra = Math.max(0, uniqueIds.length - employees.length);

      if (!employees.length) {
        members.innerHTML = `
          <span class="avatar avatar-sm" style="background:#94A3B8"><svg class="icon" style="width:13px;height:13px"><use href="#icon-users"></use></svg></span>
          <span class="board-members-copy"><strong>Нет участников</strong><span>Добавьте первую задачу</span></span>
        `;
      } else {
        members.innerHTML = `
          <div class="avatar-stack">
            ${employees.map((employee) => `<span class="avatar avatar-sm" style="background:${employee.color}" title="${escapeHtml(employee.name)}">${escapeHtml(getInitials(employee.name))}</span>`).join('')}
            ${extra ? `<span class="avatar avatar-sm" style="background:var(--surface-3);color:var(--muted)" title="Ещё ${extra}">+${extra}</span>` : ''}
          </div>
          <span class="board-members-copy">
            <strong>${uniqueIds.length} ${plural(uniqueIds.length, 'участник', 'участника', 'участников')}</strong>
            <span>работают над доской</span>
          </span>
        `;
      }
    }
  }

  /* =========================================================
     KPI analytics
     ========================================================= */
  function renderKpis() {
    const grid = $('#kpiGrid');
    if (!grid) return;

    const board = getActiveBoard();
    const tasks = getBoardTasks(board);
    const total = tasks.length;
    const counts = { done: 0, progress: 0, review: 0, stuck: 0, todo: 0 };
    tasks.forEach((task) => {
      if (counts[task.status] != null) counts[task.status] += 1;
    });

    const done = counts.done;
    const percent = total ? Math.round((done / total) * 100) : 0;
    const overdue = tasks.filter(isOverdue).length;
    const budget = tasks.reduce((sum, task) => sum + (Number(task.budget) || 0), 0);
    const activeCount = counts.progress + counts.review;

    const distribution = STATUS_KEYS.map((key) => {
      if (!counts[key]) return '';
      return `<span style="width:${(counts[key] / Math.max(total, 1) * 100).toFixed(2)}%;background:${STATUSES[key].color}"></span>`;
    }).join('') || `<span style="width:100%;background:var(--surface-3)"></span>`;

    const circumference = 2 * Math.PI * 29;
    const targetOffset = circumference * (1 - percent / 100);

    grid.innerHTML = `
      <article class="kpi-card" style="--card-accent:#7C3AED;--card-soft:rgba(124,58,237,.09)">
        <div class="kpi-head">
          <span class="kpi-icon"><svg class="icon"><use href="#icon-target"></use></svg></span>
          <span class="kpi-label">Всего задач</span>
          <span class="kpi-chip">${board.groups.length} ${plural(board.groups.length, 'группа', 'группы', 'групп')}</span>
        </div>
        <div class="kpi-value">${total}<small>${plural(total, 'задача', 'задачи', 'задач')}</small></div>
        <div class="kpi-mini-progress">${distribution}</div>
        <div class="kpi-bottom">
          <span class="kpi-sub"><span class="kpi-dot" style="background:#F59E0B"></span>${counts.progress} в работе</span>
          <span class="kpi-sub">${counts.todo} не начато</span>
        </div>
      </article>

      <article class="kpi-card" style="--card-accent:#10B981;--card-soft:rgba(16,185,129,.09)">
        <div class="kpi-head">
          <span class="kpi-icon"><svg class="icon"><use href="#icon-check-circle"></use></svg></span>
          <span class="kpi-label">Выполнено</span>
          <span class="kpi-chip">${done} ${plural(done, 'закрыта', 'закрыты', 'закрыто')}</span>
        </div>
        <div class="kpi-ring-row">
          <div class="ring-wrap">
            <svg class="ring-svg" viewBox="0 0 72 72" role="img" aria-label="Выполнено ${percent}% задач">
              <defs>
                <linearGradient id="ringGradient" x1="10" y1="10" x2="62" y2="62" gradientUnits="userSpaceOnUse">
                  <stop stop-color="#34D399"/><stop offset="1" stop-color="#0EA5E9"/>
                </linearGradient>
              </defs>
              <circle class="ring-track" cx="36" cy="36" r="29"></circle>
              <circle class="ring-value" cx="36" cy="36" r="29" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${circumference.toFixed(2)}" data-ring-target="${targetOffset.toFixed(2)}"></circle>
            </svg>
            <div class="ring-center"><strong>${percent}%</strong><span>готово</span></div>
          </div>
          <div class="kpi-ring-copy">
            <strong>${done} из ${total}</strong>
            <span>задач выполнено</span>
            <small>Прогресс доски в реальном времени</small>
          </div>
        </div>
      </article>

      <article class="kpi-card" style="--card-accent:#F59E0B;--card-soft:rgba(245,158,11,.09)">
        <div class="kpi-head">
          <span class="kpi-icon"><svg class="icon"><use href="#icon-clock"></use></svg></span>
          <span class="kpi-label">В работе / проверке</span>
          <span class="kpi-chip">${activeCount} активны</span>
        </div>
        <div class="kpi-split">
          <div class="kpi-split-stat">
            <span><span class="kpi-dot" style="background:#F59E0B"></span>В работе</span>
            <strong>${counts.progress}</strong>
          </div>
          <div class="kpi-split-stat">
            <span><span class="kpi-dot" style="background:#3B82F6"></span>На проверке</span>
            <strong>${counts.review}</strong>
          </div>
        </div>
        <div class="kpi-bottom">
          <span class="kpi-sub">${total ? Math.round((activeCount / total) * 100) : 0}% задач в движении</span>
          <span class="kpi-sub">${counts.todo} в бэклоге</span>
        </div>
      </article>

      <article class="kpi-card" style="--card-accent:#EF4444;--card-soft:rgba(239,68,68,.09)">
        <div class="kpi-head">
          <span class="kpi-icon"><svg class="icon"><use href="#icon-alert"></use></svg></span>
          <span class="kpi-label">Застряло / Просрочено</span>
          <span class="kpi-chip">${overdue ? 'Внимание' : 'По плану'}</span>
        </div>
        <div class="kpi-split">
          <div class="kpi-split-stat">
            <span><span class="kpi-dot" style="background:#EF4444"></span>Застряло</span>
            <strong>${counts.stuck}</strong>
          </div>
          <div class="kpi-split-stat">
            <span><span class="kpi-dot" style="background:#DC2626"></span>Просрочено</span>
            <strong class="${overdue ? 'kpi-overdue' : ''}">${overdue}</strong>
          </div>
        </div>
        <div class="kpi-budget">
          <svg class="icon"><use href="#icon-wallet"></use></svg>
          Бюджет доски
          <strong>${formatHours(budget)}</strong>
        </div>
      </article>
    `;

    const ring = $('.ring-value', grid);
    if (ring) {
      const target = Number(ring.dataset.ringTarget) || 0;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          ring.style.strokeDashoffset = String(target);
        });
      });
    }
  }

  /* =========================================================
     Filters
     ========================================================= */
  function populateFilters() {
    const statusFilter = $('#statusFilter');
    const assigneeFilter = $('#assigneeFilter');
    if (!statusFilter || !assigneeFilter) return;

    statusFilter.innerHTML = `<option value="all">Все статусы</option>` + STATUS_KEYS.map((key) => {
      return `<option value="${key}">${STATUSES[key].label}</option>`;
    }).join('');

    assigneeFilter.innerHTML = `<option value="all">Все ответственные</option>` + state.employees.map((employee) => {
      return `<option value="${escapeHtml(employee.id)}">${escapeHtml(employee.name)}</option>`;
    }).join('');
  }

  function syncFilters() {
    const searchInput = $('#searchInput');
    const statusFilter = $('#statusFilter');
    const assigneeFilter = $('#assigneeFilter');
    if (searchInput) searchInput.value = filters.search;
    if (statusFilter) statusFilter.value = filters.status;
    if (assigneeFilter) assigneeFilter.value = filters.assignee;
  }

  function updateFilterChrome(visibleCount, totalCount) {
    const active = hasActiveFilters();
    const searchClear = $('#searchClear');
    const clearFilters = $('#clearFilters');
    const resultCount = $('#resultCount');

    if (searchClear) searchClear.hidden = !filters.search;
    if (clearFilters) clearFilters.hidden = !active;
    if (resultCount) {
      resultCount.textContent = active
        ? `Найдено ${visibleCount} из ${totalCount}`
        : formatTaskCount(totalCount);
    }
  }

  function clearSearch() {
    filters.search = '';
    const input = $('#searchInput');
    if (input) {
      input.value = '';
      input.focus();
    }
    renderGroups();
  }

  function clearFilters() {
    filters = { search: '', status: 'all', assignee: 'all' };
    syncFilters();
    renderGroups();
    const input = $('#searchInput');
    if (input) input.focus();
  }

  function selectBoard(boardId) {
    if (!state.boards.some((board) => board.id === boardId)) return;
    if (state.activeBoardId !== boardId) {
      state.activeBoardId = boardId;
      filters = { search: '', status: 'all', assignee: 'all' };
      animateGroupsOnce = true;
      saveState();
      closePopover();
      renderAll();
    }
    closeSidebar();
  }

  /* =========================================================
     Group / table rendering
     ========================================================= */
  function taskMatchesFilters(task) {
    const query = filters.search.trim().toLowerCase();
    if (query && !String(task.title).toLowerCase().includes(query)) return false;
    if (filters.status !== 'all' && task.status !== filters.status) return false;
    if (filters.assignee !== 'all' && task.assigneeId !== filters.assignee) return false;
    return true;
  }

  function taskRowTemplate(task, group) {
    const employee = getEmployee(task.assigneeId);
    const status = STATUSES[task.status] || STATUSES.todo;
    const priority = PRIORITIES[task.priority] || PRIORITIES.medium;
    const overdue = isOverdue(task);
    const today = isDeadlineToday(task);
    const dateClass = overdue ? ' is-overdue' : today ? ' is-today' : '';
    const prioritySoft = hexToRgba(priority.color, .09);
    const priorityHover = hexToRgba(priority.color, .14);
    const priorityBorder = hexToRgba(priority.color, .2);
    const safeTitle = escapeHtml(task.title);

    return `
      <tr class="task-row${task.id === highlightTaskId ? ' is-highlighted' : ''}" data-task-id="${escapeHtml(task.id)}">
        <td>
          <div class="task-main">
            <span class="task-title" title="${safeTitle}" data-task-id="${escapeHtml(task.id)}">${safeTitle}</span>
            <div class="task-actions">
              <button class="task-action" type="button" data-action="edit-title" data-task-id="${escapeHtml(task.id)}" aria-label="Редактировать задачу" title="Редактировать">
                <svg class="icon"><use href="#icon-pencil"></use></svg>
              </button>
              <button class="task-action delete" type="button" data-action="delete-task" data-task-id="${escapeHtml(task.id)}" aria-label="Удалить задачу" title="Удалить">
                <svg class="icon"><use href="#icon-trash"></use></svg>
              </button>
            </div>
          </div>
        </td>
        <td>
          <button class="assignee-btn" type="button" data-action="open-assignee" data-task-id="${escapeHtml(task.id)}" aria-haspopup="menu" aria-expanded="false" title="Сменить ответственного">
            <span class="avatar" style="background:${employee.color}">${escapeHtml(getInitials(employee.name))}</span>
            <span class="assignee-name">${escapeHtml(employee.name)}</span>
          </button>
        </td>
        <td>
          <button class="status-btn" type="button" data-action="open-status" data-task-id="${escapeHtml(task.id)}" data-status="${status.key}" style="--status-color:${status.color}" aria-haspopup="menu" aria-expanded="false" title="Изменить статус">
            <span>${status.label}</span>
            <svg class="icon"><use href="#icon-chevron-down"></use></svg>
          </button>
        </td>
        <td>
          <button class="priority-pill" type="button" data-action="open-priority" data-task-id="${escapeHtml(task.id)}" style="--priority-color:${priority.color};--priority-soft:${prioritySoft};--priority-soft-hover:${priorityHover};--priority-border:${priorityBorder}" aria-haspopup="menu" aria-expanded="false" title="Изменить приоритет">
            <span class="priority-dot"></span>
            ${priority.label}
          </button>
        </td>
        <td>
          <div class="date-field${dateClass}" title="${escapeHtml(formatFullDate(task.deadline))}">
            <svg class="icon"><use href="#icon-calendar"></use></svg>
            <span>${escapeHtml(formatDeadline(task.deadline))}</span>
            <input class="deadline-input" type="date" value="${escapeHtml(task.deadline || '')}" data-task-id="${escapeHtml(task.id)}" aria-label="Дедлайн задачи ${safeTitle}">
          </div>
        </td>
        <td>
          <div class="budget-field">
            <input class="budget-input" type="number" min="0" step="1" value="${Number(task.budget) || 0}" data-task-id="${escapeHtml(task.id)}" aria-label="Бюджет или часы задачи ${safeTitle}">
            <span>ч</span>
          </div>
        </td>
      </tr>
    `;
  }

  function renderGroups() {
    const root = $('#groupsRoot');
    if (!root) return;

    if (popoverEl && popoverTrigger && !popoverTrigger.isConnected) closePopover();

    if (animateGroupsOnce) {
      animateGroupsOnce = false;
      root.classList.add('is-fresh');
      window.setTimeout(() => root.classList.remove('is-fresh'), 700);
    } else {
      root.classList.remove('is-fresh');
    }

    const board = getActiveBoard();
    const totalTasks = countBoardTasks(board);
    const active = hasActiveFilters();
    const groupsToRender = active
      ? board.groups.filter((group) => group.tasks.some(taskMatchesFilters))
      : board.groups;

    let visibleCount = 0;

    if (!groupsToRender.length) {
      root.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon"><svg class="icon"><use href="#icon-search"></use></svg></div>
          <h3>Ничего не найдено</h3>
          <p>Попробуйте изменить запрос, выбрать другого ответственного или сбросить фильтры.</p>
          <button class="btn btn-secondary" type="button" data-action="clear-filters">
            <svg class="icon"><use href="#icon-refresh"></use></svg>
            Сбросить фильтры
          </button>
        </div>
      `;
      updateFilterChrome(0, totalTasks);
      return;
    }

    root.innerHTML = groupsToRender.map((group) => {
      const visibleTasks = active ? group.tasks.filter(taskMatchesFilters) : group.tasks.slice();
      visibleCount += visibleTasks.length;

      const statusCounts = { done: 0, progress: 0, review: 0, stuck: 0, todo: 0 };
      visibleTasks.forEach((task) => {
        if (statusCounts[task.status] != null) statusCounts[task.status] += 1;
      });

      const groupDone = statusCounts.done;
      const groupPercent = visibleTasks.length ? Math.round((groupDone / visibleTasks.length) * 100) : 0;
      const groupBudget = visibleTasks.reduce((sum, task) => sum + (Number(task.budget) || 0), 0);
      const accent = group.accent || board.accent || '#7C3AED';
      const accentSoft = hexToRgba(accent, .07);
      const accentBorder = hexToRgba(accent, .15);

      const segments = visibleTasks.length
        ? STATUS_KEYS.map((key) => {
          if (!statusCounts[key]) return '';
          return `<span class="progress-segment" style="width:${(statusCounts[key] / visibleTasks.length * 100).toFixed(2)}%;background:${STATUSES[key].color}" title="${STATUSES[key].label}: ${statusCounts[key]}"></span>`;
        }).join('')
        : '';

      const legend = STATUS_KEYS.filter((key) => statusCounts[key] > 0).map((key) => `
        <span class="legend-item"><span class="legend-dot" style="background:${STATUSES[key].color}"></span>${STATUSES[key].label} · ${statusCounts[key]}</span>
      `).join('');

      const progressMetaLeft = active && visibleTasks.length !== group.tasks.length
        ? `Показано ${visibleTasks.length} из ${group.tasks.length}`
        : `${groupDone} из ${visibleTasks.length} ${plural(visibleTasks.length, 'задачи', 'задач', 'задач')} готово`;

      const emptyRow = `
        <tr>
          <td colspan="6">
            <div class="table-empty">
              <svg class="icon"><use href="#icon-plus"></use></svg>
              В этой группе пока нет задач — добавьте первую.
            </div>
          </td>
        </tr>
      `;

      return `
        <article class="group-card" style="--accent:${accent};--accent-soft:${accentSoft};--accent-strong:${accentBorder}" data-group-card="${escapeHtml(group.id)}">
          <header class="group-head">
            <div class="group-title-wrap">
              <span class="group-accent-dot"></span>
              <h2>${escapeHtml(group.title)}</h2>
              <span class="group-count" title="${formatTaskCount(group.tasks.length)}">${visibleTasks.length}</span>
            </div>
            <div class="group-head-right">
              <span class="group-done-chip${groupPercent === 100 && visibleTasks.length ? ' is-complete' : ''}">
                <svg class="icon"><use href="#icon-check-circle"></use></svg>
                ${visibleTasks.length ? `${groupPercent}% готово` : 'Нет задач'}
              </span>
            </div>
          </header>

          <div class="table-scroll">
            <table class="tasks-table" aria-label="Задачи группы ${escapeHtml(group.title)}">
              <thead>
                <tr>
                  <th>Задача</th>
                  <th>Ответственный</th>
                  <th>Статус</th>
                  <th>Приоритет</th>
                  <th>Дедлайн</th>
                  <th>Бюджет / Часы</th>
                </tr>
              </thead>
              <tbody>
                ${visibleTasks.length ? visibleTasks.map((task) => taskRowTemplate(task, group)).join('') : emptyRow}
              </tbody>
            </table>
          </div>

          <div class="group-footer">
            <div class="group-progress">
              <div class="progress-meta">
                <span>Прогресс группы</span>
                <strong>${progressMetaLeft}</strong>
              </div>
              <div class="multi-progress">${segments}</div>
              ${legend ? `<div class="progress-legend">${legend}</div>` : ''}
            </div>
            <div class="group-total">
              <span>${active && visibleTasks.length !== group.tasks.length ? 'Бюджет выборки' : 'Бюджет группы'}</span>
              <strong>${formatHours(groupBudget)}</strong>
            </div>
          </div>

          <form class="quick-add" data-group-id="${escapeHtml(group.id)}" autocomplete="off">
            <span class="quick-add-icon"><svg class="icon"><use href="#icon-plus"></use></svg></span>
            <input class="quick-add-input" type="text" name="title" maxlength="140" placeholder="Быстро добавить задачу в «${escapeHtml(group.title)}»..." aria-label="Название новой задачи">
            <kbd>Enter</kbd>
            <button class="quick-add-btn" type="submit">Добавить</button>
          </form>
        </article>
      `;
    }).join('');

    updateFilterChrome(visibleCount, totalTasks);

    if (highlightTaskId) {
      const idToClear = highlightTaskId;
      const row = root.querySelector(`.task-row[data-task-id="${idToClear}"]`);
      if (row) {
        window.setTimeout(() => {
          row.classList.remove('is-highlighted');
          if (highlightTaskId === idToClear) highlightTaskId = null;
        }, 1900);
      }
    }

    if (pendingQuickFocus) {
      const groupId = pendingQuickFocus;
      pendingQuickFocus = null;
      window.requestAnimationFrame(() => {
        const form = root.querySelector(`.quick-add[data-group-id="${groupId}"]`);
        const input = form ? form.querySelector('.quick-add-input') : null;
        if (input) input.focus();
      });
    }
  }

  function renderAll() {
    applyTheme();
    renderSidebar();
    renderTeamStacks();
    renderPageHead();
    renderKpis();
    syncFilters();
    renderGroups();
  }

  /* =========================================================
     Popovers
     ========================================================= */
  function closePopover() {
    if (popoverEl) {
      popoverEl.remove();
      popoverEl = null;
    }
    if (popoverTrigger) {
      popoverTrigger.setAttribute('aria-expanded', 'false');
      popoverTrigger.classList.remove('is-open');
      popoverTrigger = null;
    }
  }

  function positionPopover(popover, trigger) {
    const gap = 6;
    const margin = 10;
    const rect = trigger.getBoundingClientRect();
    const popoverRect = popover.getBoundingClientRect();
    let left = rect.left;
    let top = rect.bottom + gap;

    if (left + popoverRect.width > window.innerWidth - margin) {
      left = window.innerWidth - popoverRect.width - margin;
    }
    if (left < margin) left = margin;

    if (top + popoverRect.height > window.innerHeight - margin) {
      const above = rect.top - popoverRect.height - gap;
      top = above >= margin ? above : Math.max(margin, window.innerHeight - popoverRect.height - margin);
    }
    if (top < margin) top = margin;

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
    popover.style.visibility = 'visible';
  }

  function openPopover(type, trigger, taskId) {
    const found = findTask(taskId);
    if (!found) return;

    if (popoverTrigger === trigger) {
      closePopover();
      return;
    }

    closePopover();
    const task = found.task;
    let html = '';
    let wide = false;

    if (type === 'status') {
      html = `<div class="popover-head">Статус задачи</div>` + STATUS_KEYS.map((key) => {
        const status = STATUSES[key];
        const active = task.status === key;
        return `
          <button class="popover-option${active ? ' is-active' : ''}" type="button" role="menuitemradio" aria-checked="${active}"
            data-action="choose-status" data-task-id="${escapeHtml(task.id)}" data-value="${key}">
            <span class="popover-status-dot" style="background:${status.color}"></span>
            <span>${status.label}</span>
            ${active ? '<svg class="icon check-icon"><use href="#icon-check"></use></svg>' : ''}
          </button>
        `;
      }).join('');
    }

    if (type === 'priority') {
      html = `<div class="popover-head">Приоритет</div>` + PRIORITY_KEYS.map((key) => {
        const priority = PRIORITIES[key];
        const active = task.priority === key;
        return `
          <button class="popover-option${active ? ' is-active' : ''}" type="button" role="menuitemradio" aria-checked="${active}"
            data-action="choose-priority" data-task-id="${escapeHtml(task.id)}" data-value="${key}">
            <span class="popover-priority-dot" style="background:${priority.color}"></span>
            <span>${priority.label}</span>
            ${active ? '<svg class="icon check-icon"><use href="#icon-check"></use></svg>' : ''}
          </button>
        `;
      }).join('');
    }

    if (type === 'assignee') {
      wide = true;
      html = `<div class="popover-head">Ответственный</div>` + state.employees.map((employee) => {
        const active = task.assigneeId === employee.id;
        return `
          <button class="popover-option${active ? ' is-active' : ''}" type="button" role="menuitemradio" aria-checked="${active}"
            data-action="choose-assignee" data-task-id="${escapeHtml(task.id)}" data-value="${escapeHtml(employee.id)}">
            <span class="avatar popover-avatar" style="background:${employee.color}">${escapeHtml(getInitials(employee.name))}</span>
            <span class="popover-person">
              <strong>${escapeHtml(employee.name)}</strong>
              <span>${escapeHtml(employee.role)}</span>
            </span>
            ${active ? '<svg class="icon check-icon"><use href="#icon-check"></use></svg>' : ''}
          </button>
        `;
      }).join('');
    }

    if (!html) return;

    const popover = document.createElement('div');
    popover.className = `popover${wide ? ' popover-wide' : ''}`;
    popover.setAttribute('role', 'menu');
    popover.style.visibility = 'hidden';
    popover.innerHTML = html;
    document.body.appendChild(popover);

    popoverEl = popover;
    popoverTrigger = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    trigger.classList.add('is-open');
    positionPopover(popover, trigger);
  }

  /* =========================================================
     Task mutations
     ========================================================= */
  function chooseStatus(button) {
    const found = findTask(button.dataset.taskId);
    const value = button.dataset.value;
    if (!found || !STATUSES[value]) return;
    if (found.task.status === value) {
      closePopover();
      return;
    }

    found.task.status = value;
    saveState();
    closePopover();
    renderKpis();
    renderGroups();
    showToast(`Статус «${truncate(found.task.title, 32)}» изменён на «${STATUSES[value].label}»`, 'success');
  }

  function choosePriority(button) {
    const found = findTask(button.dataset.taskId);
    const value = button.dataset.value;
    if (!found || !PRIORITIES[value]) return;
    if (found.task.priority === value) {
      closePopover();
      return;
    }

    found.task.priority = value;
    saveState();
    closePopover();
    renderGroups();
  }

  function chooseAssignee(button) {
    const found = findTask(button.dataset.taskId);
    const value = button.dataset.value;
    if (!found || !state.employees.some((employee) => employee.id === value)) return;
    if (found.task.assigneeId === value) {
      closePopover();
      return;
    }

    found.task.assigneeId = value;
    saveState();
    closePopover();
    renderPageHead();
    renderGroups();
  }

  function deleteTask(taskId) {
    const found = findTask(taskId);
    if (!found) return;

    const index = found.group.tasks.findIndex((task) => task.id === taskId);
    const deletedTask = found.group.tasks.splice(index, 1)[0];
    const boardId = found.board.id;
    const groupId = found.group.id;

    closePopover();
    saveState();
    renderAll();

    showToast(`Задача «${truncate(deletedTask.title, 34)}» удалена`, 'info', {
      actionLabel: 'Вернуть',
      duration: 5200,
      onAction: () => {
        const board = state.boards.find((item) => item.id === boardId);
        const group = board ? board.groups.find((item) => item.id === groupId) : null;
        if (!group) return;
        group.tasks.splice(Math.min(index, group.tasks.length), 0, deletedTask);
        saveState();
        renderAll();
        showToast('Задача восстановлена', 'success');
      }
    });
  }

  function startTitleEdit(taskId) {
    const row = document.querySelector(`.task-row[data-task-id="${taskId}"]`);
    if (!row) return;
    const titleEl = row.querySelector('.task-title');
    if (!titleEl) return;

    const original = titleEl.textContent;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'title-inline-input';
    input.value = original;
    input.maxLength = 140;
    input.setAttribute('aria-label', 'Название задачи');

    titleEl.replaceWith(input);
    input.focus();
    input.select();

    let finished = false;

    const cancel = () => {
      if (finished) return;
      finished = true;
      input.replaceWith(titleEl);
    };

    const commit = () => {
      if (finished) return;
      const value = input.value.trim();
      if (!value) {
        cancel();
        showToast('Название задачи не может быть пустым', 'warning');
        return;
      }
      finished = true;
      if (value === original) {
        input.replaceWith(titleEl);
        return;
      }

      const found = findTask(taskId);
      if (!found) {
        input.replaceWith(titleEl);
        return;
      }
      found.task.title = value;
      saveState();
      renderGroups();
      showToast('Название задачи обновлено', 'success');
    };

    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        commit();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        cancel();
      }
    });
    input.addEventListener('blur', commit);
  }

  function addQuickTask(form) {
    const groupId = form.dataset.groupId;
    const board = getActiveBoard();
    const group = board.groups.find((item) => item.id === groupId);
    const input = form.querySelector('.quick-add-input');
    if (!group || !input) return;

    const title = input.value.trim();
    if (!title) {
      input.focus();
      showToast('Введите название задачи', 'warning');
      return;
    }

    const task = {
      id: uid('task'),
      title,
      assigneeId: state.employees[0] ? state.employees[0].id : '',
      status: 'todo',
      priority: 'medium',
      deadline: dateOffset(7),
      budget: 0
    };

    group.tasks.push(task);
    filters = { search: '', status: 'all', assignee: 'all' };
    highlightTaskId = task.id;
    pendingQuickFocus = groupId;
    saveState();
    renderAll();
    showToast(`Задача «${truncate(title, 36)}» добавлена`, 'success');
  }

  /* =========================================================
     Toasts
     ========================================================= */
  function dismissToast(toast, immediate) {
    if (!toast || !toast.isConnected) return;
    const id = toast.dataset.toastId;
    if (id && toastTimers.has(id)) {
      clearTimeout(toastTimers.get(id));
      toastTimers.delete(id);
    }

    if (immediate) {
      toast.remove();
      return;
    }

    toast.classList.add('is-leaving');
    window.setTimeout(() => toast.remove(), 230);
  }

  function clearToasts() {
    const root = $('#toastRoot');
    if (root) root.innerHTML = '';
    toastTimers.forEach((timer) => clearTimeout(timer));
    toastTimers.clear();
  }

  function showToast(message, type, options) {
    const root = $('#toastRoot');
    if (!root) return;

    const config = options || {};
    const toastType = type || 'success';
    const duration = Number(config.duration) || 3800;
    const id = `toast-${++toastCounter}`;
    const iconMap = {
      success: 'check-circle',
      info: 'info',
      warning: 'alert',
      danger: 'alert'
    };

    const existing = $$('.toast', root);
    if (existing.length >= 3) dismissToast(existing[0], true);

    const toast = document.createElement('div');
    toast.className = `toast toast-${toastType}`;
    toast.dataset.toastId = id;
    toast.innerHTML = `
      <span class="toast-icon"><svg class="icon"><use href="#icon-${iconMap[toastType] || 'info'}"></use></svg></span>
      <div class="toast-content">${escapeHtml(message)}</div>
      ${config.actionLabel ? `<button class="toast-action" type="button">${escapeHtml(config.actionLabel)}</button>` : ''}
      <button class="toast-close" type="button" aria-label="Закрыть уведомление">
        <svg class="icon"><use href="#icon-x"></use></svg>
      </button>
      <span class="toast-progress" style="animation-duration:${duration}ms"></span>
    `;

    root.appendChild(toast);

    const closeButton = toast.querySelector('.toast-close');
    if (closeButton) closeButton.addEventListener('click', () => dismissToast(toast));

    const actionButton = toast.querySelector('.toast-action');
    if (actionButton) {
      actionButton.addEventListener('click', () => {
        dismissToast(toast, true);
        if (typeof config.onAction === 'function') config.onAction();
      });
    }

    const timer = window.setTimeout(() => dismissToast(toast), duration);
    toastTimers.set(id, timer);
  }

  /* =========================================================
     Modals
     ========================================================= */
  function closeModal() {
    const root = $('#modalRoot');
    if (root) root.innerHTML = '';
    document.body.classList.remove('modal-open');
  }

  function showModal(html) {
    const root = $('#modalRoot');
    if (!root) return;
    closePopover();
    closeSidebar();
    root.innerHTML = `<div class="modal-backdrop">${html}</div>`;
    document.body.classList.add('modal-open');

    const backdrop = root.querySelector('.modal-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', (event) => {
        if (event.target === backdrop) closeModal();
      });
    }

    window.requestAnimationFrame(() => {
      const autofocus = root.querySelector('[autofocus]');
      const fallback = root.querySelector('.modal-card input, .modal-card select, .modal-card button');
      const focusable = autofocus || fallback;
      if (focusable) focusable.focus();
    });
  }

  function openAddTaskModal(groupId) {
    const board = getActiveBoard();
    const defaultGroup = board.groups.find((group) => group.id === groupId) || board.groups[0];
    if (!defaultGroup) return;

    const groupOptions = board.groups.map((group) => {
      return `<option value="${escapeHtml(group.id)}"${group.id === defaultGroup.id ? ' selected' : ''}>${escapeHtml(group.title)}</option>`;
    }).join('');

    const employeeOptions = state.employees.map((employee) => {
      return `<option value="${escapeHtml(employee.id)}">${escapeHtml(employee.name)} — ${escapeHtml(employee.role)}</option>`;
    }).join('');

    const statusOptions = STATUS_KEYS.map((key) => {
      return `<option value="${key}"${key === 'todo' ? ' selected' : ''}>${STATUSES[key].label}</option>`;
    }).join('');

    const priorityOptions = PRIORITY_KEYS.map((key) => {
      return `<option value="${key}"${key === 'medium' ? ' selected' : ''}>${PRIORITIES[key].label}</option>`;
    }).join('');

    showModal(`
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="addTaskTitle">
        <div class="modal-head">
          <span class="modal-head-icon"><svg class="icon"><use href="#icon-plus"></use></svg></span>
          <div class="modal-title-wrap">
            <h2 id="addTaskTitle">Новая задача</h2>
            <p>Добавьте задачу в «${escapeHtml(board.title)}»</p>
          </div>
          <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="Закрыть">
            <svg class="icon"><use href="#icon-x"></use></svg>
          </button>
        </div>
        <div class="modal-body">
          <form id="addTaskForm">
            <div class="form-grid">
              <div class="field full">
                <label for="taskTitleInput">Название задачи</label>
                <input id="taskTitleInput" name="title" type="text" maxlength="140" placeholder="Например, подготовить релизные заметки" required autofocus>
              </div>
              <div class="field">
                <label for="taskGroupInput">Группа</label>
                <select id="taskGroupInput" name="groupId">${groupOptions}</select>
              </div>
              <div class="field">
                <label for="taskAssigneeInput">Ответственный</label>
                <select id="taskAssigneeInput" name="assigneeId">${employeeOptions}</select>
              </div>
              <div class="field">
                <label for="taskStatusInput">Статус</label>
                <select id="taskStatusInput" name="status">${statusOptions}</select>
              </div>
              <div class="field">
                <label for="taskPriorityInput">Приоритет</label>
                <select id="taskPriorityInput" name="priority">${priorityOptions}</select>
              </div>
              <div class="field">
                <label for="taskDeadlineInput">Дедлайн</label>
                <input id="taskDeadlineInput" name="deadline" type="date" value="${dateOffset(7)}">
              </div>
              <div class="field">
                <label for="taskBudgetInput">Бюджет / Часы</label>
                <input id="taskBudgetInput" name="budget" type="number" min="0" step="1" value="0" inputmode="numeric">
                <span class="field-hint">Укажите оценку в часах</span>
              </div>
            </div>
            <div class="modal-actions">
              <button class="btn btn-secondary" type="button" data-action="close-modal">Отмена</button>
              <button class="btn btn-primary" type="submit">
                <svg class="icon"><use href="#icon-plus"></use></svg>
                Создать задачу
              </button>
            </div>
          </form>
        </div>
      </div>
    `);
  }

  function handleAddTaskSubmit(form) {
    const formData = new FormData(form);
    const title = String(formData.get('title') || '').trim();
    if (!title) {
      const input = form.querySelector('[name="title"]');
      if (input) input.focus();
      showToast('Введите название задачи', 'warning');
      return;
    }

    const board = getActiveBoard();
    const group = board.groups.find((item) => item.id === formData.get('groupId')) || board.groups[0];
    if (!group) return;

    const status = STATUSES[formData.get('status')] ? formData.get('status') : 'todo';
    const priority = PRIORITIES[formData.get('priority')] ? formData.get('priority') : 'medium';
    const deadline = String(formData.get('deadline') || '');
    const budget = Math.max(0, Math.round(Number(formData.get('budget')) || 0));

    const task = {
      id: uid('task'),
      title,
      assigneeId: String(formData.get('assigneeId') || ''),
      status,
      priority,
      deadline: deadline || null,
      budget
    };

    group.tasks.push(task);
    filters = { search: '', status: 'all', assignee: 'all' };
    highlightTaskId = task.id;
    saveState();
    closeModal();
    renderAll();
    showToast(`Задача «${truncate(title, 34)}» добавлена в «${truncate(group.title, 24)}»`, 'success');
  }

  function openNewBoardModal() {
    const colors = ['#7C3AED', '#2563EB', '#10B981', '#F59E0B', '#EC4899'];
    const colorOptions = colors.map((color, index) => `
      <label class="color-option" style="--swatch:${color}">
        <input type="radio" name="accent" value="${color}"${index === 0 ? ' checked' : ''}>
        <span><svg class="icon"><use href="#icon-check"></use></svg></span>
      </label>
    `).join('');

    showModal(`
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="newBoardTitle">
        <div class="modal-head">
          <span class="modal-head-icon"><svg class="icon"><use href="#icon-layers"></use></svg></span>
          <div class="modal-title-wrap">
            <h2 id="newBoardTitle">Новая доска</h2>
            <p>Создайте пространство для новой инициативы</p>
          </div>
          <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="Закрыть">
            <svg class="icon"><use href="#icon-x"></use></svg>
          </button>
        </div>
        <div class="modal-body">
          <form id="newBoardForm">
            <div class="form-grid">
              <div class="field full">
                <label for="boardNameInput">Название доски</label>
                <input id="boardNameInput" name="title" type="text" maxlength="80" placeholder="Например, Запуск нового направления" required autofocus>
                <span class="field-hint">Внутри появятся группы «Текущий спринт», «В очереди» и «Завершено».</span>
              </div>
              <div class="field full">
                <label>Акцентный цвет</label>
                <div class="color-options">${colorOptions}</div>
              </div>
            </div>
            <div class="modal-actions">
              <button class="btn btn-secondary" type="button" data-action="close-modal">Отмена</button>
              <button class="btn btn-primary" type="submit">
                <svg class="icon"><use href="#icon-plus"></use></svg>
                Создать доску
              </button>
            </div>
          </form>
        </div>
      </div>
    `);
  }

  function handleNewBoardSubmit(form) {
    const formData = new FormData(form);
    const title = String(formData.get('title') || '').trim();
    if (!title) {
      const input = form.querySelector('[name="title"]');
      if (input) input.focus();
      showToast('Введите название доски', 'warning');
      return;
    }

    const allowedColors = ['#7C3AED', '#2563EB', '#10B981', '#F59E0B', '#EC4899'];
    const requestedAccent = String(formData.get('accent') || '');
    const accent = allowedColors.includes(requestedAccent) ? requestedAccent : '#7C3AED';

    const board = {
      id: uid('board'),
      title,
      tag: 'Новая доска',
      description: 'Новая доска для совместной работы команды.',
      accent,
      icon: 'layers',
      groups: [
        { id: uid('group'), title: 'Текущий спринт', accent, tasks: [] },
        { id: uid('group'), title: 'В очереди', accent: '#0EA5E9', tasks: [] },
        { id: uid('group'), title: 'Завершено', accent: '#10B981', tasks: [] }
      ]
    };

    state.boards.push(board);
    state.activeBoardId = board.id;
    filters = { search: '', status: 'all', assignee: 'all' };
    animateGroupsOnce = true;
    saveState();
    closeModal();
    renderAll();
    showToast(`Доска «${truncate(title, 36)}» создана`, 'success');
  }

  function openResetModal() {
    showModal(`
      <div class="modal-card modal-sm" role="dialog" aria-modal="true" aria-labelledby="resetTitle">
        <div class="modal-head">
          <span class="modal-head-icon danger"><svg class="icon"><use href="#icon-refresh"></use></svg></span>
          <div class="modal-title-wrap">
            <h2 id="resetTitle">Сбросить демо-данные?</h2>
            <p>Все текущие изменения будут заменены исходным набором</p>
          </div>
          <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="Закрыть">
            <svg class="icon"><use href="#icon-x"></use></svg>
          </button>
        </div>
        <div class="modal-body">
          <p>Вернутся три демонстрационные доски, шесть сотрудников и 25 задач с реалистичными статусами, приоритетами и сроками.</p>
          <div class="reset-callout">
            <svg class="icon"><use href="#icon-alert"></use></svg>
            <span>Добавленные вами доски, задачи и изменения в существующих задачах будут удалены без возможности восстановления.</span>
          </div>
          <div class="modal-actions">
            <button class="btn btn-secondary" type="button" data-action="close-modal">Оставить как есть</button>
            <button class="btn btn-danger" type="button" data-action="confirm-reset">
              <svg class="icon"><use href="#icon-refresh"></use></svg>
              Сбросить данные
            </button>
          </div>
        </div>
      </div>
    `);
  }

  function resetDemoData() {
    const theme = state.theme;
    state = createSeedState(theme);
    filters = { search: '', status: 'all', assignee: 'all' };
    animateGroupsOnce = true;
    populateFilters();
    saveState();
    closeModal();
    closeSidebar();
    clearToasts();
    renderAll();
    showToast('Демо-данные восстановлены', 'success');
  }

  /* =========================================================
     Event handlers
     ========================================================= */
  function openSidebar() {
    document.body.classList.add('sidebar-open');
  }

  function closeSidebar() {
    document.body.classList.remove('sidebar-open');
  }

  function toggleSidebar() {
    document.body.classList.toggle('sidebar-open');
  }

  function handleDocumentClick(event) {
    const target = event.target;
    const actionEl = target.closest('[data-action]');

    if (!actionEl) {
      const dateField = target.closest('.date-field');
      if (dateField) {
        const dateInput = dateField.querySelector('.deadline-input');
        if (dateInput && typeof dateInput.showPicker === 'function') {
          try {
            dateInput.showPicker();
          } catch (error) {
            // The picker may already be open or the browser may require a direct gesture.
          }
        }
      }
      if (!target.closest('.popover')) closePopover();
      return;
    }

    const action = actionEl.dataset.action;

    switch (action) {
      case 'toggle-sidebar':
        toggleSidebar();
        break;
      case 'close-sidebar':
        closeSidebar();
        break;
      case 'select-board':
        selectBoard(actionEl.dataset.boardId);
        break;
      case 'toggle-theme':
        toggleTheme();
        break;
      case 'reset-demo':
        closePopover();
        openResetModal();
        break;
      case 'confirm-reset':
        resetDemoData();
        break;
      case 'new-board':
        closePopover();
        openNewBoardModal();
        break;
      case 'open-add-task':
        closePopover();
        openAddTaskModal(actionEl.dataset.groupId || null);
        break;
      case 'clear-search':
        clearSearch();
        break;
      case 'clear-filters':
        clearFilters();
        break;
      case 'close-modal':
        closeModal();
        break;
      case 'open-status':
        event.preventDefault();
        openPopover('status', actionEl, actionEl.dataset.taskId);
        break;
      case 'open-priority':
        event.preventDefault();
        openPopover('priority', actionEl, actionEl.dataset.taskId);
        break;
      case 'open-assignee':
        event.preventDefault();
        openPopover('assignee', actionEl, actionEl.dataset.taskId);
        break;
      case 'choose-status':
        event.preventDefault();
        chooseStatus(actionEl);
        break;
      case 'choose-priority':
        event.preventDefault();
        choosePriority(actionEl);
        break;
      case 'choose-assignee':
        event.preventDefault();
        chooseAssignee(actionEl);
        break;
      case 'edit-title':
        closePopover();
        startTitleEdit(actionEl.dataset.taskId);
        break;
      case 'delete-task':
        closePopover();
        deleteTask(actionEl.dataset.taskId);
        break;
      default:
        break;
    }
  }

  function handleDoubleClick(event) {
    const title = event.target.closest('.task-title');
    if (!title) return;
    const row = title.closest('.task-row');
    if (row) startTitleEdit(row.dataset.taskId);
  }

  function handleInput(event) {
    if (event.target.id === 'searchInput') {
      filters.search = event.target.value;
      renderGroups();
    }
  }

  function handleChange(event) {
    const target = event.target;

    if (target.id === 'statusFilter') {
      filters.status = target.value;
      renderGroups();
      return;
    }

    if (target.id === 'assigneeFilter') {
      filters.assignee = target.value;
      renderGroups();
      return;
    }

    if (target.classList.contains('deadline-input')) {
      const found = findTask(target.dataset.taskId);
      if (!found) return;
      found.task.deadline = target.value || null;
      saveState();
      renderKpis();
      renderGroups();
      return;
    }

    if (target.classList.contains('budget-input')) {
      const found = findTask(target.dataset.taskId);
      if (!found) return;
      const value = Math.max(0, Math.round(Number(target.value) || 0));
      found.task.budget = value;
      target.value = String(value);
      saveState();
      renderKpis();
      renderGroups();
    }
  }

  function handleSubmit(event) {
    const form = event.target;

    if (form.classList.contains('quick-add')) {
      event.preventDefault();
      addQuickTask(form);
      return;
    }

    if (form.id === 'addTaskForm') {
      event.preventDefault();
      handleAddTaskSubmit(form);
      return;
    }

    if (form.id === 'newBoardForm') {
      event.preventDefault();
      handleNewBoardSubmit(form);
    }
  }

  function handleKeydown(event) {
    if (event.key !== 'Escape') return;

    if (popoverEl) {
      closePopover();
      return;
    }
    if ($('#modalRoot') && $('#modalRoot').children.length) {
      closeModal();
      return;
    }
    if (document.body.classList.contains('sidebar-open')) closeSidebar();
  }

  function updateTodayLabel() {
    const label = $('#todayLabel');
    if (!label) return;
    const today = new Date();
    label.textContent = `Сегодня, ${today.getDate()} ${MONTHS_FULL[today.getMonth()]}`;
  }

  function handleViewportChange() {
    if (!popoverEl || !popoverTrigger) return;
    if (!popoverTrigger.isConnected) {
      closePopover();
      return;
    }
    const rect = popoverTrigger.getBoundingClientRect();
    const outside = rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth;
    if (outside) {
      closePopover();
      return;
    }
    positionPopover(popoverEl, popoverTrigger);
  }

  function bindGlobalEvents() {
    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('dblclick', handleDoubleClick);
    document.addEventListener('input', handleInput);
    document.addEventListener('change', handleChange);
    document.addEventListener('submit', handleSubmit);
    document.addEventListener('keydown', handleKeydown);

    window.addEventListener('resize', handleViewportChange);
    document.addEventListener('scroll', handleViewportChange, true);

    window.addEventListener('storage', (event) => {
      if (event.key !== STORAGE_KEY) return;
      const nextState = loadState();
      if (!nextState) return;
      state = nextState;
      filters = { search: '', status: 'all', assignee: 'all' };
      populateFilters();
      closePopover();
      clearToasts();
      renderAll();
    });
  }

  /* =========================================================
     Init
     ========================================================= */
  function init() {
    applyTheme();
    populateFilters();
    syncFilters();
    updateTodayLabel();
    bindGlobalEvents();
    renderAll();
    saveState();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
