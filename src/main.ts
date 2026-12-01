import { applyRename, createPresetBackup, DEFAULT_SETTINGS, parsePresetBackup, previewRename, readPresets, writePresets, type RenameSettings, type SavedPreset } from './logic';

type Scope = 'all' | 'selected';
type PanelBackground = 'default' | 'light' | 'dark';
interface AppearanceSettings { accent: string; background: PanelBackground; resetAfterRename: boolean }
const $ = <T extends HTMLElement = HTMLElement>(id: string, _type?: { new(): T }): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};

const APPEARANCE_KEY = 'com.fourdogslong.batch_track_rename.appearance.v1';
const ACCENT_COLORS = ['#e5b747', '#8c6245', '#cc594f', '#9060a8', '#5d75bd', '#42a5b5', '#76a74f', '#9a9a9a'];
const DEFAULT_APPEARANCE: AppearanceSettings = { accent: ACCENT_COLORS[0], background: 'default', resetAfterRename: false };
function readAppearance(): AppearanceSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(APPEARANCE_KEY) ?? '{}') as Partial<AppearanceSettings>;
    return {
      accent: ACCENT_COLORS.includes(saved.accent ?? '') ? saved.accent! : DEFAULT_APPEARANCE.accent,
      background: saved.background === 'light' || saved.background === 'dark' ? saved.background : 'default',
      resetAfterRename: saved.resetAfterRename === true,
    };
  } catch { return { ...DEFAULT_APPEARANCE }; }
}

let luna: Luna.Client;
let session: Luna.Session | undefined;
let scope: Scope = 'all';
let settings: RenameSettings = { ...DEFAULT_SETTINGS };
let presets: SavedPreset[] = [];
let loadedPresetId: string | undefined;
let releases: Luna.Unsubscribe[] = [];
let appearance = readAppearance();
const keep = (release: Luna.Unsubscribe): void => { releases.push(release); };
function releaseSession(): void { releases.forEach((fn) => fn()); releases = []; }

function textInputFrom(target: EventTarget | null): HTMLInputElement | HTMLTextAreaElement | undefined {
  if (target instanceof HTMLTextAreaElement) return target;
  if (target instanceof HTMLInputElement && ['text', 'search', 'url', 'tel', 'password'].includes(target.type.toLowerCase())) return target;
  return undefined;
}

function adjacentTextBoundary(text: string, offset: number, direction: 'left' | 'right'): number {
  const segments = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text));
  if (direction === 'left') {
    let boundary = 0;
    for (const segment of segments) {
      if (segment.index >= offset) break;
      boundary = segment.index;
    }
    return boundary;
  }
  for (const segment of segments) {
    if (segment.index >= offset) return segment.index + segment.segment.length;
    if (segment.index + segment.segment.length > offset) return segment.index + segment.segment.length;
  }
  return text.length;
}

function handleTextArrow(event: KeyboardEvent): void {
  if (event.isComposing || !['ArrowLeft', 'ArrowRight'].includes(event.key) || event.metaKey || event.ctrlKey || event.altKey) return;
  const field = textInputFrom(event.target);
  if (!field) return;
  const text = field.value;
  const start = field.selectionStart ?? 0;
  const end = field.selectionEnd ?? start;
  const direction = event.key === 'ArrowLeft' ? 'left' : 'right';
  event.preventDefault();
  if (!event.shiftKey) {
    const caret = start !== end ? (direction === 'left' ? start : end) : adjacentTextBoundary(text, start, direction);
    field.setSelectionRange(caret, caret);
    return;
  }
  let anchor = start;
  let focus = end;
  if (start !== end && field.selectionDirection === 'backward') {
    anchor = end;
    focus = start;
  }
  const nextFocus = adjacentTextBoundary(text, focus, direction);
  field.setSelectionRange(Math.min(anchor, nextFocus), Math.max(anchor, nextFocus), nextFocus < anchor ? 'backward' : 'forward');
}

function applyAppearance(): void {
  document.documentElement.dataset.background = appearance.background;
  document.documentElement.style.setProperty('--active', appearance.accent);
  $('panel-background', HTMLSelectElement).value = appearance.background;
  $('reset-after-rename-input', HTMLInputElement).checked = appearance.resetAfterRename;
  const palette = $('accent-palette');
  palette.replaceChildren(...ACCENT_COLORS.map((color) => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.title = `Accent ${color}`;
    swatch.setAttribute('aria-label', `Accent ${color}`);
    swatch.setAttribute('aria-pressed', String(appearance.accent === color));
    swatch.style.setProperty('--swatch', color);
    swatch.onclick = () => { appearance.accent = color; saveAppearance(); };
    return swatch;
  }));
}

function saveAppearance(): void {
  try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance)); }
  catch { /* Keep the current appearance for this open session if storage is unavailable. */ }
  applyAppearance();
}

function selectedTracks(): Luna.Track[] {
  if (!session) return [];
  const tracks = session.visibleTracks;
  if (scope === 'all') return tracks;
  const selected = new Set(session.context.selectionTracks.value ?? []);
  return tracks.filter((track) => selected.has(track.id));
}

function readForm(): RenameSettings {
  return {
    find: $('find', HTMLTextAreaElement).value,
    replace: $('replace', HTMLInputElement).value,
    caseSensitive: $('case-sensitive', HTMLInputElement).checked,
    eraseAll: $('erase-all', HTMLInputElement).checked,
    removeFirst: Math.max(0, Number.parseInt($('remove-first', HTMLInputElement).value, 10) || 0),
    removeLast: Math.max(0, Number.parseInt($('remove-last', HTMLInputElement).value, 10) || 0),
    specialMode: ($('special-mode') as HTMLSelectElement).value as RenameSettings['specialMode'],
    sequenceMode: ($('sequence-mode') as HTMLSelectElement).value as RenameSettings['sequenceMode'],
    sequenceStart: Math.max(1, Number.parseInt($('sequence-start', HTMLInputElement).value, 10) || 1),
    sequenceWidth: Math.min(8, Math.max(1, Number.parseInt($('sequence-width', HTMLSelectElement).value, 10) || 1)),
    sequencePosition: ($('sequence-position') as HTMLSelectElement).value as RenameSettings['sequencePosition'],
    sequenceSeparator: ($('sequence-separator') as HTMLSelectElement).value as RenameSettings['sequenceSeparator'],
    prependText: $('prepend-text', HTMLInputElement).value,
    appendText: $('append-text', HTMLInputElement).value,
  };
}

function writeForm(value: RenameSettings): void {
  settings = { ...DEFAULT_SETTINGS, ...value };
  $('find', HTMLTextAreaElement).value = settings.find;
  $('replace', HTMLInputElement).value = settings.replace;
  $('case-sensitive', HTMLInputElement).checked = settings.caseSensitive;
  $('erase-all', HTMLInputElement).checked = settings.eraseAll;
  $('remove-first', HTMLInputElement).value = String(settings.removeFirst);
  $('remove-last', HTMLInputElement).value = String(settings.removeLast);
  $('special-mode', HTMLSelectElement).value = settings.specialMode;
  $('sequence-mode', HTMLSelectElement).value = settings.sequenceMode;
  $('sequence-start', HTMLInputElement).value = String(settings.sequenceStart);
  $('sequence-width', HTMLSelectElement).value = String(settings.sequenceWidth);
  $('sequence-position', HTMLSelectElement).value = settings.sequencePosition;
  $('sequence-separator', HTMLSelectElement).value = settings.sequenceSeparator;
  $('prepend-text', HTMLInputElement).value = settings.prependText;
  $('append-text', HTMLInputElement).value = settings.appendText;
  updateControls();
  renderPreview();
}

function updateControls(): void {
  const sequenceOn = settings.sequenceMode !== 'none';
  for (const id of ['find', 'replace', 'case-sensitive', 'remove-first', 'remove-last', 'special-mode']) {
    $(id).toggleAttribute('disabled', settings.eraseAll);
  }
  $('sequence-start', HTMLInputElement).disabled = !sequenceOn;
  $('sequence-position', HTMLSelectElement).disabled = !sequenceOn;
  $('sequence-separator', HTMLSelectElement).disabled = !sequenceOn;
  $('sequence-width', HTMLSelectElement).disabled = !sequenceOn;
  document.querySelectorAll<HTMLElement>('.sequence-dependent').forEach((field) => {
    field.classList.toggle('sequence-disabled', !sequenceOn);
  });
}

function renderScope(): void {
  $('scope-all').classList.toggle('active', scope === 'all');
  $('scope-selected').classList.toggle('active', scope === 'selected');
  renderPreview();
}

function renderPreview(): void {
  const root = $('preview');
  root.replaceChildren();
  const tracks = selectedTracks();
  const rows = previewRename(tracks, settings);
  $('preview-count').textContent = `${rows.length} track${rows.length === 1 ? '' : 's'}`;
  const apply = $('apply', HTMLButtonElement);
  apply.disabled = rows.length === 0 || !rows.some((row) => row.before !== row.after);
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = scope === 'selected' ? 'Select tracks in LUNA to preview them.' : 'No tracks in this session.';
    root.append(empty);
    return;
  }
  for (const row of rows) {
    const item = document.createElement('div');
    item.className = 'preview-row';
    const before = document.createElement('span'); before.textContent = row.before;
    const arrow = document.createElement('span'); arrow.className = 'arrow'; arrow.textContent = '→';
    const after = document.createElement('span'); after.className = 'after'; after.textContent = row.after || '(empty name)';
    item.append(before, arrow, after);
    root.append(item);
  }
}

function persistPresets(): void {
  try { writePresets(localStorage, presets); $('preset-status').textContent = ''; }
  catch { $('preset-status').textContent = 'Could not save presets in this host.'; }
  renderPresets();
}

function renderPresets(): void {
  const select = $('presets', HTMLSelectElement);
  select.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = ''; placeholder.textContent = presets.length ? 'Choose a saved preset…' : 'No saved presets';
  select.append(placeholder);
  for (const preset of presets) {
    const option = document.createElement('option'); option.value = preset.id; option.textContent = preset.name; select.append(option);
  }
  select.value = loadedPresetId ?? '';
  const active = presets.find((preset) => preset.id === loadedPresetId);
  $('preset-name', HTMLInputElement).value = active?.name ?? '';
  $('rename-preset', HTMLButtonElement).disabled = !loadedPresetId;
  $('delete-preset', HTMLButtonElement).disabled = !loadedPresetId;
  updatePresetSaveButton();
}

function updatePresetSaveButton(): void {
  const button = $('save-preset', HTMLButtonElement);
  const active = presets.find((preset) => preset.id === loadedPresetId);
  const nameChanged = !!active && $('preset-name', HTMLInputElement).value.trim() !== active.name;
  button.textContent = active && !nameChanged ? 'Save' : 'Create';
  const unchanged = !!active && !nameChanged && JSON.stringify(readForm()) === JSON.stringify({ ...DEFAULT_SETTINGS, ...active.settings });
  button.setAttribute('aria-disabled', String(unchanged));
}

function exportPresets(): void {
  $('export-json', HTMLTextAreaElement).value = createPresetBackup(presets);
  $('export-dialog', HTMLDialogElement).showModal();
}

async function copyExport(): Promise<void> {
  const field = $('export-json', HTMLTextAreaElement);
  try {
    await navigator.clipboard.writeText(field.value);
    $('preset-status').textContent = 'Preset backup copied. Paste it into a text editor and save as .json.';
  } catch {
    field.focus(); field.select();
    const copied = document.execCommand('copy');
    $('preset-status').textContent = copied
      ? 'Preset backup copied. Paste it into a text editor and save as .json.'
      : 'Select and copy the backup text, then save it as a .json file.';
  }
}

async function importPresets(file: File): Promise<void> {
  try {
    const incoming = parsePresetBackup(await file.text());
    const names = new Set(presets.map((preset) => preset.name.trim().toLocaleLowerCase()));
    const ids = new Set(presets.map((preset) => preset.id));
    const added = incoming.filter((preset) => {
      const name = preset.name.trim().toLocaleLowerCase();
      if (ids.has(preset.id) || names.has(name)) return false;
      ids.add(preset.id); names.add(name); return true;
    });
    presets = [...presets, ...added];
    persistPresets();
    const skipped = incoming.length - added.length;
    $('preset-status').textContent = `${added.length} preset${added.length === 1 ? '' : 's'} imported${skipped ? `; ${skipped} already existed` : ''}.`;
  } catch (error) {
    $('preset-status').textContent = `Import failed: ${String((error as Error).message ?? error)}`;
  }
}

function wireUI(): void {
  document.addEventListener('keydown', handleTextArrow, true);
  // Keep the preset-name field from blurring mid-click; its blur can change the
  // Save/Create state before the embedded WebView dispatches the button click.
  $('save-preset').addEventListener('mousedown', (event) => event.preventDefault());
  $('reset-button').onclick = () => {
    loadedPresetId = undefined;
    scope = 'all';
    $('preset-name', HTMLInputElement).value = '';
    $('preset-status').textContent = '';
    writeForm(DEFAULT_SETTINGS);
    renderPresets();
    renderScope();
  };
  $('settings-button').onclick = () => $('settings-dialog', HTMLDialogElement).showModal();
  $('close-settings').onclick = () => $('settings-dialog', HTMLDialogElement).close();
  $('open-presets').onclick = () => $('presets-dialog', HTMLDialogElement).showModal();
  $('close-presets').onclick = () => $('presets-dialog', HTMLDialogElement).close();
  $('presets-dialog', HTMLDialogElement).addEventListener('close', () => {
    $('preset-status').textContent = '';
  });
  $('export-presets').onclick = exportPresets;
  const closeExportDialog = (): void => {
    $('export-dialog', HTMLDialogElement).close();
    $('preset-status').textContent = '';
  };
  $('close-export').onclick = closeExportDialog;
  $('done-export').onclick = closeExportDialog;
  $('copy-export').onclick = () => { void copyExport(); };
  $('panel-background', HTMLSelectElement).onchange = () => {
    appearance.background = $('panel-background', HTMLSelectElement).value as PanelBackground;
    saveAppearance();
  };
  $('reset-after-rename-input', HTMLInputElement).onchange = () => {
    appearance.resetAfterRename = $('reset-after-rename-input', HTMLInputElement).checked;
    saveAppearance();
  };
  for (const id of ['find', 'replace', 'case-sensitive', 'erase-all', 'remove-first', 'remove-last', 'special-mode', 'sequence-mode', 'sequence-start', 'sequence-width', 'sequence-position', 'sequence-separator', 'prepend-text', 'append-text']) {
    $(id).addEventListener('input', () => {
      settings = readForm(); updateControls(); renderPreview(); updatePresetSaveButton();
    });
    $(id).addEventListener('change', () => {
      settings = readForm(); updateControls(); renderPreview(); updatePresetSaveButton();
    });
  }
  $('preset-name', HTMLInputElement).addEventListener('input', updatePresetSaveButton);
  $('preset-name', HTMLInputElement).addEventListener('change', updatePresetSaveButton);
  $('scope-all').onclick = () => { scope = 'all'; renderScope(); };
  $('scope-selected').onclick = () => { scope = 'selected'; renderScope(); };
  $('presets').onchange = () => {
    loadedPresetId = $('presets', HTMLSelectElement).value || undefined;
    const preset = presets.find((item) => item.id === loadedPresetId);
    if (preset) { $('preset-name', HTMLInputElement).value = preset.name; writeForm(preset.settings); }
    else $('preset-name', HTMLInputElement).value = '';
    renderPresets();
  };
  $('save-preset').onclick = () => {
    settings = readForm();
    const name = $('preset-name', HTMLInputElement).value.trim();
    const active = presets.find((item) => item.id === loadedPresetId);
    if (active && name === active.name && JSON.stringify(settings) === JSON.stringify({ ...DEFAULT_SETTINGS, ...active.settings })) {
      $('preset-status').textContent = 'No changes to save.';
      updatePresetSaveButton();
      return;
    } else if (active && name === active.name) {
      presets = presets.map((item) => item.id === loadedPresetId ? { ...item, settings: { ...settings } } : item);
    } else {
      if (!name) { $('preset-status').textContent = 'Enter a preset name first.'; return; }
      const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const preset = { id, name, settings: { ...settings }, spacingVersion: 2 };
      presets = [...presets, preset]; loadedPresetId = id;
    }
    persistPresets();
  };
  $('rename-preset').onclick = () => {
    const preset = presets.find((item) => item.id === loadedPresetId);
    if (!preset) return;
    const name = $('preset-name', HTMLInputElement).value.trim();
    if (name) { presets = presets.map((item) => item.id === preset.id ? { ...item, name } : item); persistPresets(); }
    else $('preset-status').textContent = 'Enter a preset name first.';
  };
  $('delete-preset').onclick = () => {
    if (!loadedPresetId) return;
    presets = presets.filter((item) => item.id !== loadedPresetId); loadedPresetId = undefined; persistPresets();
  };
  $('import-presets').onclick = () => $('preset-import-file', HTMLInputElement).click();
  $('preset-import-file', HTMLInputElement).onchange = () => {
    const input = $('preset-import-file', HTMLInputElement);
    const file = input.files?.[0];
    if (file) void importPresets(file);
    input.value = '';
  };
  $('apply').onclick = async () => {
    if (!session) return;
    settings = readForm();
    const tracks = selectedTracks();
    if (!tracks.length) return;
    const button = $('apply', HTMLButtonElement);
    button.disabled = true;
    $('status').textContent = 'Renaming…';
    try {
      const count = await applyRename(session, tracks, settings);
      $('status').textContent = `${count} track${count === 1 ? '' : 's'} renamed`;
      if (count > 0 && appearance.resetAfterRename) {
        writeForm(DEFAULT_SETTINGS);
        loadedPresetId = undefined;
        $('preset-name', HTMLInputElement).value = '';
        $('preset-status').textContent = '';
        renderPresets();
      }
    } catch (error) {
      $('status').textContent = `Rename failed: ${String((error as Error).message ?? error)}`;
    }
    renderPreview();
  };
}

async function bindSession(): Promise<void> {
  releaseSession();
  session = luna.sessions.current();
  if (!session) {
    $('status').textContent = 'Connect to a LUNA session';
    $('preview').replaceChildren(); $('apply', HTMLButtonElement).disabled = true; renderScope(); return;
  }
  $('status').textContent = 'Loading session…';
  await session.ready();
  presets = readPresets(localStorage);
  renderPresets();
  $('status').textContent = '';
  keep(session.tracks.onChange(() => renderScope()));
  keep(session.context.selectionTracks.onChange(renderScope));
  renderScope();
}

async function connect(): Promise<void> {
  for (;;) {
    try {
      luna = await Luna.connect();
      break;
    } catch (error) {
      if (!(error instanceof Luna.NotRunning)) {
        $('status').textContent = String((error as Error).message ?? error);
        return;
      }
      $('status').textContent = 'Waiting for LUNA…';
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  try {
    Luna.bindShortcuts(luna);
    await luna.sessions.ready();
    luna.sessions.focused.onChange(() => void bindSession());
    luna.sessions.items.onChange(() => void bindSession());
    luna.status.onChange(() => { if (luna.status.value === 'disconnected') $('status').textContent = 'Reconnecting…'; });
    wireUI(); applyAppearance(); renderPresets(); writeForm(DEFAULT_SETTINGS); await bindSession();
  } catch (error) {
    $('status').textContent = String((error as Error).message ?? error);
  }
}

void connect();
