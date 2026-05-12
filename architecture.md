# TodoApp — Architecture

## Overview

A single-page Todo application built with vanilla HTML, CSS, and JavaScript.  
All data is persisted in `localStorage` so tasks and theme preference survive page reloads.  
No build step or external runtime dependencies are required — open `index.html` in any browser.

---

## File Structure

```
.
├── index.html       # Markup: app shell, task list container, modals
├── style.css        # Styles: CSS custom properties, dark mode, responsive layout
├── app.js           # Logic: pure functions, DOM renderer, event handlers, storage helpers
├── package.json     # Jest dev-dependency for unit-testing pure functions
└── architecture.md  # This document
```

---

## Layers

### 1. Presentation (`index.html` + `style.css`)
- Static markup defines the skeleton: header, controls bar, filter tabs, task list, and two modals (add/edit and delete-confirm).
- CSS custom properties (`--bg-primary`, `--accent`, etc.) power both light and dark themes via the `data-theme` attribute on `<html>`.
- All interactive regions use semantic roles and `aria-*` attributes for accessibility.

### 2. Business Logic — Pure Functions (`app.js`)
Stateless, side-effect-free functions that transform data:

| Function | Purpose |
|---|---|
| `createTask(title, desc, dueDate)` | Returns a new task object with a generated ID and ISO timestamp |
| `filterTasks(list, filter)` | Returns subset by `'all'`, `'pending'`, or `'completed'` |
| `searchTasks(list, query)` | Case-insensitive title + description search |
| `toggleTaskComplete(task)` | Returns task with flipped `completed` flag |
| `updateTask(task, updates)` | Shallow-merges updates into a task |
| `deleteTask(list, id)` | Returns list without the specified task |
| `sortTasks(list)` | Incomplete tasks first, then newest-first within each group |
| `getStats(list)` | Returns `{ total, completed, pending }` |
| `formatDate(iso)` | Locale-aware display string, handles date-only strings as local time |
| `isDueDateOverdue(dueDate)` | Compares YYYY-MM-DD string against today's midnight |
| `escapeHtml(str)` | XSS-safe string sanitization for innerHTML injection |

### 3. State
Three module-level variables hold runtime state:

```
tasks[]        — authoritative list of task objects
currentFilter  — 'all' | 'pending' | 'completed'
searchQuery    — current search string
```

### 4. Storage (`localStorage`)
- `todos`  → JSON-serialized task array
- `theme`  → `'light'` or `'dark'`

### 5. DOM Renderer
`renderTasks()` is the single re-render entry point.  
It applies filter → search → sort, then replaces `#taskList` innerHTML and rebinds event listeners.  
`updateStats()` keeps the stats bar in sync on every render.

### 6. Event Handlers
Thin functions that mutate state, call a pure function, persist, then call `renderTasks()`.

---

## Data Flow

```mermaid
flowchart TD
    User(("👤 User"))

    subgraph UI["Presentation (index.html + style.css)"]
        Header["Header · Theme Toggle"]
        Controls["Search Input · Add Button"]
        FilterTabs["Filter Tabs"]
        TaskCards["Task Cards (checkbox / edit / delete)"]
        AddEditModal["Add / Edit Modal"]
        DeleteModal["Delete Confirm Modal"]
    end

    subgraph Logic["app.js"]
        Handlers["Event Handlers\nhandleSaveTask · handleToggle\nhandleDeleteConfirm · handleSearch\nhandleFilterChange · handleThemeToggle"]
        PureFns["Pure Functions\ncreateTask · filterTasks · searchTasks\ntoggleTaskComplete · updateTask\ndeleteTask · sortTasks · getStats\nescapeHtml · formatDate · isDueDateOverdue"]
        State["App State\ntasks[] · currentFilter · searchQuery"]
        Renderer["DOM Renderer\nrenderTasks · renderTaskCard · updateStats"]
    end

    subgraph Persist["localStorage"]
        LS_Tasks["todos (JSON)"]
        LS_Theme["theme"]
    end

    User -->|"interactions"| UI
    UI -->|"DOM events"| Handlers
    Handlers -->|"calls"| PureFns
    PureFns -->|"returns new data"| State
    State -->|"saveTasks / saveTheme"| Persist
    State -->|"trigger"| Renderer
    Renderer -->|"innerHTML + listeners"| UI
    Persist -->|"loadTasks / loadTheme on init"| State
```

---

## Key Design Decisions

| Decision | Rationale |
|---|---|
| Vanilla JS, no framework | Zero build tooling, instant load, easy to audit |
| Pure functions for all data transforms | Testable in isolation with Jest, no DOM required |
| Single `renderTasks()` re-render | Simpler than fine-grained DOM diffing for this scale |
| `localStorage` persistence | No backend required; survives tab/browser restarts |
| CSS custom properties for theming | Theme switch is a one-attribute change, no JS class juggling |
| `escapeHtml` via string replace | Works identically in browser and Node/jsdom test environments |
