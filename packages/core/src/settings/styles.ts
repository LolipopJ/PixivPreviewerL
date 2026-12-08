export const settingsPanelCss = `
  #pp-settings-panel {
    --pp-settings-bg: #fff;
    --pp-settings-fg: #222;
    --pp-settings-muted: #666;
    --pp-settings-border: #ddd;
    --pp-settings-surface: #f7f9fb;
    --pp-settings-action: #006eb8;
    --pp-settings-action-fg: #fff;
    --pp-settings-accent-bg: rgba(0, 110, 184, .08);
    --pp-settings-accent-border: rgba(0, 110, 184, .38);
    --pp-settings-danger: #c62828;
    --pp-settings-danger-bg: rgba(198, 40, 40, .08);
    --pp-settings-success: #1b5e20;
    --pp-settings-success-bg: rgba(27, 94, 32, .08);
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 100001;
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    width: min(460px, calc(100vw - 24px));
    max-height: min(680px, calc(100vh - 24px));
    box-sizing: border-box;
    border: 1px solid var(--pp-settings-border);
    border-radius: 12px;
    background: var(--pp-settings-bg);
    color: var(--pp-settings-fg);
    box-shadow: 0 12px 36px rgba(0, 0, 0, .24);
    font: 13px/1.45 sans-serif;
  }
  #pp-settings-panel *, #pp-settings-panel *::before, #pp-settings-panel *::after {
    box-sizing: border-box;
  }
  #pp-settings-panel [hidden] {
    display: none;
  }
  #pp-settings-panel header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--pp-settings-border);
    flex-shrink: 0;
  }
  #pp-settings-panel h2 {
    margin: 0;
    font-size: 16px;
    color: inherit;
  }
  #pp-settings-panel .pp-settings-body {
    flex: 1;
    min-height: 0;
    min-width: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 12px 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  #pp-settings-panel .pp-settings-group {
    border: 1px solid var(--pp-settings-border);
    border-radius: 8px;
    padding: 10px 12px;
    background: var(--pp-settings-surface);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  #pp-settings-panel .pp-settings-group h3 {
    margin: 0;
    font-size: 14px;
    color: inherit;
  }
  #pp-settings-panel .pp-settings-advanced-toggle {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    font-weight: 600;
    background: var(--pp-settings-surface);
  }
  #pp-settings-panel .pp-settings-advanced-toggle[data-modified="true"] {
    color: var(--pp-settings-action);
    border-color: var(--pp-settings-accent-border);
    background: var(--pp-settings-accent-bg);
  }
  #pp-settings-panel .pp-settings-advanced-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  #pp-settings-panel .pp-settings-advanced-body[hidden] {
    display: none;
  }
  #pp-settings-panel .pp-settings-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px;
    border-radius: 6px;
    border-top: 1px solid var(--pp-settings-border);
  }
  #pp-settings-panel .pp-settings-field:first-of-type {
    border-top: 0;
  }
  #pp-settings-panel .pp-settings-field[data-modified="true"] {
    background: var(--pp-settings-accent-bg);
    box-shadow: inset 3px 0 0 var(--pp-settings-action);
  }
  #pp-settings-panel .pp-settings-field[data-modified="true"] .pp-settings-label {
    color: var(--pp-settings-action);
  }
  #pp-settings-panel .pp-settings-field[data-modified="true"] input[type="text"]:not([aria-invalid="true"]),
  #pp-settings-panel .pp-settings-field[data-modified="true"] select:not([aria-invalid="true"]) {
    border-color: var(--pp-settings-action);
  }
  #pp-settings-panel .pp-settings-field[data-modified="true"] input[type="checkbox"] {
    accent-color: var(--pp-settings-action);
  }
  #pp-settings-panel .pp-settings-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  #pp-settings-panel .pp-settings-label {
    font-weight: 600;
    flex: 1;
    min-width: 0;
    cursor: pointer;
  }
  #pp-settings-panel .pp-color-tiers {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 4px;
    outline: none;
  }
  #pp-settings-panel .pp-color-tiers-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  #pp-settings-panel .pp-color-tier-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  #pp-settings-panel .pp-color-input {
    width: 28px;
    height: 24px;
    padding: 0;
    border: 1px solid var(--pp-settings-border);
    border-radius: 6px;
    background: transparent;
    cursor: pointer;
    flex-shrink: 0;
  }
  #pp-settings-panel .pp-color-tier-op {
    color: var(--pp-settings-muted);
    font-weight: 600;
    width: 14px;
    text-align: center;
    flex-shrink: 0;
  }
  #pp-settings-panel .pp-color-tier-max {
    width: 96px;
    text-align: right;
  }
  #pp-settings-panel .pp-color-tier-remove {
    width: 24px;
    height: 24px;
    padding: 0;
    margin-left: auto;
    color: var(--pp-settings-muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 15px;
    line-height: 1;
  }
  #pp-settings-panel .pp-color-tier-remove:hover {
    color: var(--pp-settings-danger);
    border-color: var(--pp-settings-danger);
  }
  #pp-settings-panel .pp-color-tier-overflow {
    padding-top: 4px;
    border-top: 1px dashed var(--pp-settings-border);
  }
  #pp-settings-panel .pp-color-tier-overflow-label {
    color: var(--pp-settings-muted);
    font-size: 12px;
  }
  #pp-settings-panel .pp-color-tier-add {
    align-self: flex-start;
    font-size: 12px;
    padding: 3px 10px;
    color: var(--pp-settings-action);
    border-color: var(--pp-settings-accent-border);
  }
  #pp-settings-panel .pp-settings-control {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  #pp-settings-panel .pp-settings-field[data-control="text"] .pp-settings-row {
    flex-wrap: wrap;
  }
  #pp-settings-panel .pp-settings-field[data-control="text"] .pp-settings-control {
    width: 100%;
  }
  #pp-settings-panel input[type="text"],
  #pp-settings-panel select {
    padding: 4px 8px;
    border: 1px solid var(--pp-settings-border);
    border-radius: 6px;
    background: var(--pp-settings-bg);
    color: var(--pp-settings-fg);
    font: inherit;
  }
  #pp-settings-panel .pp-settings-field[data-control="number"] input[type="text"] {
    width: 96px;
    text-align: right;
  }
  #pp-settings-panel .pp-settings-field[data-control="text"] input[type="text"] {
    flex: 1;
    min-width: 0;
  }
  #pp-settings-panel input[aria-invalid="true"],
  #pp-settings-panel select[aria-invalid="true"] {
    border-color: var(--pp-settings-danger);
  }
  #pp-settings-panel .pp-settings-unit {
    color: var(--pp-settings-muted);
    font-size: 12px;
    white-space: nowrap;
  }
  #pp-settings-panel .pp-settings-desc {
    color: var(--pp-settings-muted);
    font-size: 12px;
  }
  #pp-settings-panel .pp-settings-error {
    color: var(--pp-settings-danger);
    font-size: 12px;
  }
  #pp-settings-panel button {
    border: 1px solid var(--pp-settings-border);
    border-radius: 6px;
    padding: 4px 8px;
    background: var(--pp-settings-bg);
    color: var(--pp-settings-fg);
    cursor: pointer;
    font: inherit;
    white-space: nowrap;
  }
  #pp-settings-panel button:hover {
    border-color: var(--pp-settings-action);
  }
  #pp-settings-panel button.pp-settings-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 24px;
    height: 24px;
    padding: 4px;
    color: var(--pp-settings-muted);
  }
  #pp-settings-panel button.pp-settings-icon-btn[hidden] {
    display: none;
  }
  #pp-settings-panel button.pp-settings-icon-btn svg {
    display: block;
    width: 14px;
    height: 14px;
  }
  #pp-settings-panel button.pp-settings-revert-one {
    color: var(--pp-settings-action);
    border-color: var(--pp-settings-accent-border);
  }
  #pp-settings-panel button.pp-settings-primary {
    border-color: var(--pp-settings-action);
    background: var(--pp-settings-action);
    color: var(--pp-settings-action-fg);
    font-weight: 600;
    padding: 6px 14px;
  }
  #pp-settings-panel button:focus-visible,
  #pp-settings-panel input:focus-visible,
  #pp-settings-panel select:focus-visible {
    outline: 2px solid var(--pp-settings-action);
    outline-offset: 2px;
  }
  #pp-settings-panel footer {
    border-top: 1px solid var(--pp-settings-border);
    padding: 10px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex-shrink: 0;
  }
  #pp-settings-panel .pp-settings-status {
    padding: 6px 8px;
    border-radius: 6px;
    font-size: 12px;
  }
  #pp-settings-panel .pp-settings-status[data-state="success"] {
    color: var(--pp-settings-success);
    background: var(--pp-settings-success-bg);
  }
  #pp-settings-panel .pp-settings-status[data-state="error"] {
    color: var(--pp-settings-danger);
    background: var(--pp-settings-danger-bg);
  }
  #pp-settings-panel .pp-settings-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
  }
  #pp-settings-panel .pp-settings-actions .pp-settings-restore-all {
    margin-right: auto;
  }
  @media (prefers-color-scheme: dark) {
    #pp-settings-panel {
      --pp-settings-bg: #222;
      --pp-settings-fg: #eee;
      --pp-settings-muted: #bbb;
      --pp-settings-border: #444;
      --pp-settings-surface: #2a2a2a;
      --pp-settings-action: #4ea8de;
      --pp-settings-action-fg: #111;
      --pp-settings-accent-bg: rgba(78, 168, 222, .14);
      --pp-settings-accent-border: rgba(78, 168, 222, .5);
      --pp-settings-danger: #ff7b7b;
      --pp-settings-danger-bg: rgba(255, 123, 123, .14);
      --pp-settings-success: #7ee787;
      --pp-settings-success-bg: rgba(126, 231, 135, .14);
    }
  }
`;
