/* ── State ─────────────────────────────────────────────────── */
var tasks = [];
var currentFilter = 'all';
var searchQuery = '';
var pendingDeleteId = null;

/* ── Pure Functions ────────────────────────────────────────── */
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function createTask(title, description, dueDate) {
  return {
    id: generateId(),
    title: title.trim(),
    description: (description || '').trim(),
    dueDate: dueDate || null,
    completed: false,
    createdAt: new Date().toISOString(),
  };
}

function filterTasks(taskList, filter) {
  if (filter === 'completed') return taskList.filter(function(t) { return t.completed; });
  if (filter === 'pending')   return taskList.filter(function(t) { return !t.completed; });
  return taskList.slice();
}

function searchTasks(taskList, query) {
  if (!query || !query.trim()) return taskList;
  var q = query.toLowerCase().trim();
  return taskList.filter(function(t) {
    return t.title.toLowerCase().indexOf(q) !== -1 ||
           t.description.toLowerCase().indexOf(q) !== -1;
  });
}

function toggleTaskComplete(task) {
  return Object.assign({}, task, { completed: !task.completed });
}

function updateTask(task, updates) {
  return Object.assign({}, task, updates);
}

function deleteTask(taskList, id) {
  return taskList.filter(function(t) { return t.id !== id; });
}

function sortTasks(taskList) {
  return taskList.slice().sort(function(a, b) {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
}

function formatDate(isoString) {
  if (!isoString) return '';
  var parts = isoString.split('T');
  var date;
  if (parts.length === 1) {
    var seg = parts[0].split('-').map(Number);
    date = new Date(seg[0], seg[1] - 1, seg[2]);
  } else {
    date = new Date(isoString);
  }
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function isDueDateOverdue(dueDate) {
  if (!dueDate) return false;
  var seg = dueDate.split('-').map(Number);
  var due = new Date(seg[0], seg[1] - 1, seg[2]);
  var today = new Date();
  today.setHours(0, 0, 0, 0);
  return due < today;
}

function getStats(taskList) {
  var total     = taskList.length;
  var completed = taskList.filter(function(t) { return t.completed; }).length;
  var pending   = total - completed;
  return { total: total, completed: completed, pending: pending };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/* ── Storage ───────────────────────────────────────────────── */
function saveTasks(taskList) {
  try { localStorage.setItem('todos', JSON.stringify(taskList)); } catch (e) { /* quota exceeded */ }
}

function loadTasks() {
  try {
    var raw = localStorage.getItem('todos');
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}

function saveTheme(theme) {
  try { localStorage.setItem('theme', theme); } catch (e) { /* noop */ }
}

function loadTheme() {
  try { return localStorage.getItem('theme') || 'light'; } catch (e) { return 'light'; }
}

/* ── DOM Rendering ─────────────────────────────────────────── */
function renderTasks() {
  var taskList   = document.getElementById('taskList');
  var emptyState = document.getElementById('emptyState');
  var emptyMsg   = document.getElementById('emptyMessage');

  var visible = filterTasks(tasks, currentFilter);
  visible = searchTasks(visible, searchQuery);
  visible = sortTasks(visible);

  updateStats();

  if (visible.length === 0) {
    taskList.innerHTML = '';
    emptyState.hidden = false;
    if (searchQuery) {
      emptyMsg.textContent = 'No tasks match "' + searchQuery + '".';
    } else if (currentFilter !== 'all') {
      emptyMsg.textContent = 'No ' + currentFilter + ' tasks yet.';
    } else {
      emptyMsg.textContent = 'Add your first task to get started!';
    }
    return;
  }

  emptyState.hidden = true;
  taskList.innerHTML = visible.map(renderTaskCard).join('');

  taskList.querySelectorAll('.task-checkbox').forEach(function(btn) {
    btn.addEventListener('click', function() { handleToggle(btn.dataset.id); });
  });
  taskList.querySelectorAll('.edit-btn').forEach(function(btn) {
    btn.addEventListener('click', function() { openEditModal(btn.dataset.id); });
  });
  taskList.querySelectorAll('.delete-btn').forEach(function(btn) {
    btn.addEventListener('click', function() { openDeleteConfirm(btn.dataset.id); });
  });
}

function renderTaskCard(task) {
  var overdue = !task.completed && isDueDateOverdue(task.dueDate);
  var dueDateHtml = task.dueDate
    ? '<span class="task-due' + (overdue ? ' overdue' : '') + '">' +
        (overdue ? '⚠ Overdue · ' : '') + 'Due ' + formatDate(task.dueDate) +
      '</span>'
    : '';

  return (
    '<div class="task-card' + (task.completed ? ' completed' : '') + '" data-id="' + task.id + '">' +
      '<button class="task-checkbox' + (task.completed ? ' checked' : '') + '" ' +
        'data-id="' + task.id + '" ' +
        'aria-label="' + (task.completed ? 'Mark as pending' : 'Mark as complete') + '" ' +
        'title="' + (task.completed ? 'Mark as pending' : 'Mark as complete') + '">' +
        (task.completed ? '✓' : '') +
      '</button>' +
      '<div class="task-content">' +
        '<div class="task-title">' + escapeHtml(task.title) + '</div>' +
        (task.description
          ? '<div class="task-description">' + escapeHtml(task.description) + '</div>'
          : '') +
        '<div class="task-meta">' +
          '<span class="task-date">Created ' + formatDate(task.createdAt) + '</span>' +
          dueDateHtml +
          '<span class="task-badge ' + (task.completed ? 'completed' : 'pending') + '">' +
            (task.completed ? 'Done' : 'Pending') +
          '</span>' +
        '</div>' +
      '</div>' +
      '<div class="task-actions">' +
        '<button class="action-btn edit-btn" data-id="' + task.id + '" aria-label="Edit task" title="Edit">✏️</button>' +
        '<button class="action-btn delete-btn delete" data-id="' + task.id + '" aria-label="Delete task" title="Delete">🗑️</button>' +
      '</div>' +
    '</div>'
  );
}

function updateStats() {
  var s = getStats(tasks);
  document.getElementById('totalStat').textContent   = s.total     + ' task' + (s.total !== 1 ? 's' : '');
  document.getElementById('pendingStat').textContent = s.pending   + ' pending';
  document.getElementById('doneStat').textContent    = s.completed + ' completed';
}

/* ── Modal Helpers ─────────────────────────────────────────── */
function showModal(id) {
  document.getElementById(id).hidden = false;
  document.body.style.overflow = 'hidden';
}

function hideModal(id) {
  document.getElementById(id).hidden = true;
  document.body.style.overflow = '';
}

function clearFormErrors() {
  document.getElementById('titleError').hidden = true;
  document.getElementById('taskTitle').classList.remove('error');
}

function openAddModal() {
  document.getElementById('modalTitle').textContent = 'New Task';
  document.getElementById('saveBtn').textContent    = 'Save Task';
  document.getElementById('editTaskId').value       = '';
  document.getElementById('taskTitle').value        = '';
  document.getElementById('taskDescription').value  = '';
  document.getElementById('taskDueDate').value      = '';
  clearFormErrors();
  showModal('modalOverlay');
  document.getElementById('taskTitle').focus();
}

function openEditModal(id) {
  var task = tasks.find(function(t) { return t.id === id; });
  if (!task) return;
  document.getElementById('modalTitle').textContent = 'Edit Task';
  document.getElementById('saveBtn').textContent    = 'Update Task';
  document.getElementById('editTaskId').value       = task.id;
  document.getElementById('taskTitle').value        = task.title;
  document.getElementById('taskDescription').value  = task.description;
  document.getElementById('taskDueDate').value      = task.dueDate || '';
  clearFormErrors();
  showModal('modalOverlay');
  document.getElementById('taskTitle').focus();
}

function openDeleteConfirm(id) {
  pendingDeleteId = id;
  showModal('deleteOverlay');
}

/* ── Event Handlers ────────────────────────────────────────── */
function handleToggle(id) {
  tasks = tasks.map(function(t) { return t.id === id ? toggleTaskComplete(t) : t; });
  saveTasks(tasks);
  renderTasks();
}

function handleSaveTask(e) {
  e.preventDefault();
  var title = document.getElementById('taskTitle').value.trim();

  if (!title) {
    document.getElementById('titleError').hidden = false;
    document.getElementById('taskTitle').classList.add('error');
    document.getElementById('taskTitle').focus();
    return;
  }

  clearFormErrors();
  var description = document.getElementById('taskDescription').value;
  var dueDate     = document.getElementById('taskDueDate').value || null;
  var editId      = document.getElementById('editTaskId').value;

  if (editId) {
    tasks = tasks.map(function(t) {
      return t.id === editId ? updateTask(t, { title: title, description: description, dueDate: dueDate }) : t;
    });
  } else {
    tasks = [createTask(title, description, dueDate)].concat(tasks);
  }

  saveTasks(tasks);
  hideModal('modalOverlay');
  renderTasks();
}

function handleDeleteConfirm() {
  if (!pendingDeleteId) return;
  tasks = deleteTask(tasks, pendingDeleteId);
  pendingDeleteId = null;
  saveTasks(tasks);
  hideModal('deleteOverlay');
  renderTasks();
}

function handleFilterChange(filter) {
  currentFilter = filter;
  document.querySelectorAll('.filter-tab').forEach(function(tab) {
    var active = tab.dataset.filter === filter;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  renderTasks();
}

function handleSearch(query) {
  searchQuery = query;
  document.getElementById('searchClear').hidden = !query;
  renderTasks();
}

function handleThemeToggle() {
  var html     = document.documentElement;
  var newTheme = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', newTheme);
  document.getElementById('themeIcon').textContent = newTheme === 'dark' ? '☀️' : '🌙';
  saveTheme(newTheme);
}

/* ── Initialization ────────────────────────────────────────── */
function init() {
  tasks = loadTasks();

  var theme = loadTheme();
  document.documentElement.setAttribute('data-theme', theme);
  document.getElementById('themeIcon').textContent = theme === 'dark' ? '☀️' : '🌙';

  renderTasks();

  document.getElementById('addTaskBtn').addEventListener('click', openAddModal);
  document.getElementById('taskForm').addEventListener('submit', handleSaveTask);
  document.getElementById('modalClose').addEventListener('click', function() { hideModal('modalOverlay'); });
  document.getElementById('cancelBtn').addEventListener('click', function() { hideModal('modalOverlay'); });
  document.getElementById('deleteClose').addEventListener('click', function() { hideModal('deleteOverlay'); });
  document.getElementById('deleteCancelBtn').addEventListener('click', function() { hideModal('deleteOverlay'); });
  document.getElementById('deleteConfirmBtn').addEventListener('click', handleDeleteConfirm);
  document.getElementById('themeToggle').addEventListener('click', handleThemeToggle);

  document.getElementById('searchInput').addEventListener('input', function(e) { handleSearch(e.target.value); });
  document.getElementById('searchClear').addEventListener('click', function() {
    document.getElementById('searchInput').value = '';
    handleSearch('');
  });

  document.querySelectorAll('.filter-tab').forEach(function(tab) {
    tab.addEventListener('click', function() { handleFilterChange(tab.dataset.filter); });
  });

  document.getElementById('modalOverlay').addEventListener('click', function(e) {
    if (e.target === e.currentTarget) hideModal('modalOverlay');
  });
  document.getElementById('deleteOverlay').addEventListener('click', function(e) {
    if (e.target === e.currentTarget) hideModal('deleteOverlay');
  });

  document.addEventListener('keydown', function(e) {
    if (e.key !== 'Escape') return;
    if (!document.getElementById('modalOverlay').hidden)  hideModal('modalOverlay');
    if (!document.getElementById('deleteOverlay').hidden) hideModal('deleteOverlay');
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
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
  };
}
