'use strict';

// Minimal DOM scaffold required by init() which runs on require in jsdom
document.documentElement.setAttribute('data-theme', 'light');
document.body.innerHTML = `
  <span id="themeIcon"></span>
  <div id="taskList"></div>
  <div id="emptyState" hidden><p id="emptyMessage"></p></div>
  <span id="totalStat"></span>
  <span id="pendingStat"></span>
  <span id="doneStat"></span>
  <input id="searchInput" />
  <button id="searchClear" hidden></button>
  <button id="addTaskBtn"></button>
  <form id="taskForm">
    <input id="editTaskId" />
    <input id="taskTitle" />
    <textarea id="taskDescription"></textarea>
    <input id="taskDueDate" />
    <span id="titleError" hidden></span>
    <button id="saveBtn"></button>
    <button id="cancelBtn"></button>
  </form>
  <button id="modalClose"></button>
  <div id="modalOverlay" hidden><h2 id="modalTitle"></h2></div>
  <div id="deleteOverlay" hidden></div>
  <button id="deleteClose"></button>
  <button id="deleteCancelBtn"></button>
  <button id="deleteConfirmBtn"></button>
  <button id="themeToggle"></button>
`;

const {
  generateId,
  createTask,
  filterTasks,
  searchTasks,
  toggleTaskComplete,
  updateTask,
  deleteTask,
  sortTasks,
  formatDate,
  isDueDateOverdue,
  getStats,
  escapeHtml,
  saveTasks,
  loadTasks,
  saveTheme,
  loadTheme,
} = require('./app');

// ── generateId ────────────────────────────────────────────────
describe('generateId', () => {
  test('returns a non-empty string', () => {
    expect(typeof generateId()).toBe('string');
    expect(generateId().length).toBeGreaterThan(0);
  });

  test('returns unique values on successive calls', () => {
    const ids = new Set(Array.from({ length: 100 }, generateId));
    expect(ids.size).toBe(100);
  });
});

// ── createTask ────────────────────────────────────────────────
describe('createTask', () => {
  test('trims title and sets defaults', () => {
    const task = createTask('  Buy milk  ', '', null);
    expect(task.title).toBe('Buy milk');
    expect(task.description).toBe('');
    expect(task.dueDate).toBeNull();
    expect(task.completed).toBe(false);
  });

  test('stores description and dueDate when provided', () => {
    const task = createTask('Test', 'details', '2025-12-31');
    expect(task.description).toBe('details');
    expect(task.dueDate).toBe('2025-12-31');
  });

  test('generates a unique id and a valid ISO createdAt timestamp', () => {
    const task = createTask('T');
    expect(typeof task.id).toBe('string');
    expect(task.id.length).toBeGreaterThan(0);
    expect(() => new Date(task.createdAt)).not.toThrow();
    expect(new Date(task.createdAt).toISOString()).toBe(task.createdAt);
  });

  test('trims description', () => {
    const task = createTask('T', '  spaced  ');
    expect(task.description).toBe('spaced');
  });
});

// ── filterTasks ───────────────────────────────────────────────
describe('filterTasks', () => {
  const tasks = [
    { id: '1', completed: false },
    { id: '2', completed: true },
    { id: '3', completed: false },
  ];

  test('"all" returns every task', () => {
    expect(filterTasks(tasks, 'all')).toHaveLength(3);
  });

  test('"pending" returns only incomplete tasks', () => {
    const result = filterTasks(tasks, 'pending');
    expect(result).toHaveLength(2);
    result.forEach(t => expect(t.completed).toBe(false));
  });

  test('"completed" returns only completed tasks', () => {
    const result = filterTasks(tasks, 'completed');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('2');
  });

  test('does not mutate the original array', () => {
    const copy = tasks.slice();
    filterTasks(tasks, 'all');
    expect(tasks).toEqual(copy);
  });
});

// ── searchTasks ───────────────────────────────────────────────
describe('searchTasks', () => {
  const tasks = [
    { id: '1', title: 'Buy groceries', description: 'milk and eggs' },
    { id: '2', title: 'Read book',     description: 'finish chapter 3' },
    { id: '3', title: 'Exercise',      description: 'go for a run' },
  ];

  test('returns all tasks when query is empty', () => {
    expect(searchTasks(tasks, '')).toHaveLength(3);
    expect(searchTasks(tasks, '   ')).toHaveLength(3);
    expect(searchTasks(tasks, null)).toHaveLength(3);
  });

  test('matches against title (case-insensitive)', () => {
    expect(searchTasks(tasks, 'READ')).toHaveLength(1);
    expect(searchTasks(tasks, 'read')[0].id).toBe('2');
  });

  test('matches against description (case-insensitive)', () => {
    expect(searchTasks(tasks, 'MILK')).toHaveLength(1);
    expect(searchTasks(tasks, 'milk')[0].id).toBe('1');
  });

  test('returns empty array when nothing matches', () => {
    expect(searchTasks(tasks, 'zzznomatch')).toHaveLength(0);
  });

  test('trims the query before matching', () => {
    expect(searchTasks(tasks, '  run  ')).toHaveLength(1);
  });
});

// ── toggleTaskComplete ────────────────────────────────────────
describe('toggleTaskComplete', () => {
  test('flips completed from false to true', () => {
    const task = { id: '1', title: 'T', completed: false };
    expect(toggleTaskComplete(task).completed).toBe(true);
  });

  test('flips completed from true to false', () => {
    const task = { id: '1', title: 'T', completed: true };
    expect(toggleTaskComplete(task).completed).toBe(false);
  });

  test('returns a new object without mutating the original', () => {
    const task = { id: '1', completed: false };
    const result = toggleTaskComplete(task);
    expect(result).not.toBe(task);
    expect(task.completed).toBe(false);
  });

  test('preserves all other fields', () => {
    const task = { id: 'x', title: 'Keep me', description: 'desc', dueDate: '2025-01-01', completed: false };
    const result = toggleTaskComplete(task);
    expect(result.id).toBe('x');
    expect(result.title).toBe('Keep me');
    expect(result.description).toBe('desc');
    expect(result.dueDate).toBe('2025-01-01');
  });
});

// ── updateTask ────────────────────────────────────────────────
describe('updateTask', () => {
  const base = { id: '1', title: 'Old', description: 'old desc', dueDate: null, completed: false };

  test('merges updates into the task', () => {
    const result = updateTask(base, { title: 'New', dueDate: '2025-06-01' });
    expect(result.title).toBe('New');
    expect(result.dueDate).toBe('2025-06-01');
  });

  test('does not mutate the original', () => {
    updateTask(base, { title: 'Changed' });
    expect(base.title).toBe('Old');
  });

  test('preserves fields not included in updates', () => {
    const result = updateTask(base, { title: 'New' });
    expect(result.description).toBe('old desc');
    expect(result.completed).toBe(false);
  });
});

// ── deleteTask ────────────────────────────────────────────────
describe('deleteTask', () => {
  const tasks = [{ id: '1' }, { id: '2' }, { id: '3' }];

  test('removes the task with the given id', () => {
    const result = deleteTask(tasks, '2');
    expect(result.map(t => t.id)).toEqual(['1', '3']);
  });

  test('returns unchanged array when id is not found', () => {
    const result = deleteTask(tasks, 'nope');
    expect(result).toHaveLength(3);
  });

  test('does not mutate the original array', () => {
    deleteTask(tasks, '1');
    expect(tasks).toHaveLength(3);
  });
});

// ── sortTasks ─────────────────────────────────────────────────
describe('sortTasks', () => {
  test('places incomplete tasks before completed tasks', () => {
    const tasks = [
      { id: '1', completed: true,  createdAt: '2025-01-01T00:00:00.000Z' },
      { id: '2', completed: false, createdAt: '2025-01-02T00:00:00.000Z' },
    ];
    const sorted = sortTasks(tasks);
    expect(sorted[0].completed).toBe(false);
    expect(sorted[1].completed).toBe(true);
  });

  test('within the same completion status, newer tasks come first', () => {
    const tasks = [
      { id: 'old',   completed: false, createdAt: '2025-01-01T00:00:00.000Z' },
      { id: 'newer', completed: false, createdAt: '2025-06-01T00:00:00.000Z' },
    ];
    const sorted = sortTasks(tasks);
    expect(sorted[0].id).toBe('newer');
    expect(sorted[1].id).toBe('old');
  });

  test('does not mutate the original array', () => {
    const tasks = [
      { id: '1', completed: true,  createdAt: '2025-01-01T00:00:00.000Z' },
      { id: '2', completed: false, createdAt: '2025-01-02T00:00:00.000Z' },
    ];
    const original = tasks.slice();
    sortTasks(tasks);
    expect(tasks).toEqual(original);
  });
});

// ── formatDate ────────────────────────────────────────────────
describe('formatDate', () => {
  test('returns empty string for falsy input', () => {
    expect(formatDate(null)).toBe('');
    expect(formatDate('')).toBe('');
    expect(formatDate(undefined)).toBe('');
  });

  test('returns a non-empty string for a valid date-only string', () => {
    const result = formatDate('2025-06-15');
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });

  test('returns a non-empty string for a full ISO timestamp', () => {
    const result = formatDate('2025-06-15T12:00:00.000Z');
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });
});

// ── isDueDateOverdue ──────────────────────────────────────────
describe('isDueDateOverdue', () => {
  test('returns false for null/empty input', () => {
    expect(isDueDateOverdue(null)).toBe(false);
    expect(isDueDateOverdue('')).toBe(false);
  });

  test('returns true for a clearly past date', () => {
    expect(isDueDateOverdue('2000-01-01')).toBe(true);
  });

  test('returns false for a clearly future date', () => {
    expect(isDueDateOverdue('2099-12-31')).toBe(false);
  });
});

// ── getStats ──────────────────────────────────────────────────
describe('getStats', () => {
  test('returns zeros for an empty list', () => {
    expect(getStats([])).toEqual({ total: 0, completed: 0, pending: 0 });
  });

  test('counts total, completed, and pending correctly', () => {
    const tasks = [
      { completed: true },
      { completed: false },
      { completed: false },
    ];
    expect(getStats(tasks)).toEqual({ total: 3, completed: 1, pending: 2 });
  });

  test('all completed', () => {
    const tasks = [{ completed: true }, { completed: true }];
    expect(getStats(tasks)).toEqual({ total: 2, completed: 2, pending: 0 });
  });

  test('none completed', () => {
    const tasks = [{ completed: false }, { completed: false }];
    expect(getStats(tasks)).toEqual({ total: 2, completed: 0, pending: 2 });
  });
});

// ── escapeHtml ────────────────────────────────────────────────
describe('escapeHtml', () => {
  test('escapes & < > " and single quote', () => {
    expect(escapeHtml('&')).toBe('&amp;');
    expect(escapeHtml('<')).toBe('&lt;');
    expect(escapeHtml('>')).toBe('&gt;');
    expect(escapeHtml('"')).toBe('&quot;');
    expect(escapeHtml("'")).toBe('&#039;');
  });

  test('escapes a combined attack string', () => {
    const input  = '<script>alert("xss")</script>';
    const output = escapeHtml(input);
    expect(output).not.toContain('<');
    expect(output).not.toContain('>');
    expect(output).not.toContain('"');
  });

  test('leaves plain text untouched', () => {
    expect(escapeHtml('Hello World 123')).toBe('Hello World 123');
  });

  test('coerces non-string input via String()', () => {
    expect(escapeHtml(42)).toBe('42');
    expect(escapeHtml(null)).toBe('null');
  });
});

// ── localStorage helpers (saveTasks / loadTasks / saveTheme / loadTheme) ──
describe('localStorage helpers', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('saveTasks + loadTasks round-trips an array of tasks', () => {
    const tasks = [
      { id: '1', title: 'A', description: '', dueDate: null, completed: false, createdAt: '2025-01-01T00:00:00.000Z' },
    ];
    saveTasks(tasks);
    expect(loadTasks()).toEqual(tasks);
  });

  test('loadTasks returns [] when nothing is stored', () => {
    expect(loadTasks()).toEqual([]);
  });

  test('saveTheme + loadTheme round-trips theme value', () => {
    saveTheme('dark');
    expect(loadTheme()).toBe('dark');
    saveTheme('light');
    expect(loadTheme()).toBe('light');
  });

  test('loadTheme returns "light" when nothing is stored', () => {
    expect(loadTheme()).toBe('light');
  });
});
