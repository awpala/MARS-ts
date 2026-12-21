import { describe, expect, it } from 'vitest';
import {
  DISPLAY_SETTINGS_STORAGE_KEY,
  loadDisplaySettings,
  saveDisplaySettings
} from './DisplaySettings.js';

const settings = {
  autoSave: false,
  clearAllOutputsOnGo: true,
  promptClearBreakpoints: true,
  showRegisters: false,
  ascii: false,
  showLabels: true,
  showDataLabels: false,
  showTextLabels: true,
  labelSortState: 5,
  showLines: false,
  highlightCurrentLine: true,
  showHoverHints: true,
  hexValues: false,
  hexAddresses: false,
  speed: 12
};

describe('working display preference persistence', () => {
  it('accepts the original five-field record while preserving false values and defaulting later additions', () => {
    const original = {
      showLabels: false,
      showLines: false,
      hexValues: false,
      hexAddresses: false,
      speed: 0
    };
    const read = (value: unknown) =>
      loadDisplaySettings(() => ({ getItem: () => JSON.stringify(value), setItem() {} }));
    expect(read(original)).toEqual({
      ...original,
      autoSave: false,
      clearAllOutputsOnGo: false,
      promptClearBreakpoints: false,
      ascii: false,
      showRegisters: true,
      showDataLabels: true,
      showTextLabels: true,
      labelSortState: 0,
      highlightCurrentLine: true,
      showHoverHints: true
    });
    for (const key of Object.keys(original)) {
      const missing: Record<string, unknown> = { ...original };
      delete missing[key];
      expect(read(missing)).toBeUndefined();
    }
  });
  it('round-trips false values and retains only the supported fields', () => {
    const values = new Map<string, string>();
    const storage = () => ({
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      }
    });
    saveDisplaySettings({ ...settings, ...{ source: 'not a preference' } }, storage);
    expect(loadDisplaySettings(storage)).toEqual(settings);
    expect(JSON.parse(values.get(DISPLAY_SETTINGS_STORAGE_KEY)!)).toEqual(settings);
  });
  it('rejects partial, mistyped, and invalid slider data without coercing values', () => {
    for (const value of [
      null,
      {},
      { ...settings, showLines: 'false' },
      { ...settings, highlightCurrentLine: 'true' },
      { ...settings, showHoverHints: 'true' },
      { ...settings, autoSave: 'true' },
      { ...settings, clearAllOutputsOnGo: 'true' },
      { ...settings, promptClearBreakpoints: 'true' },
      { ...settings, showRegisters: 'false' },
      { ...settings, ascii: 'true' },
      { ...settings, speed: -1 },
      { ...settings, speed: 41 },
      { ...settings, speed: 1.5 },
      { ...settings, speed: '12' },
      { ...settings, showDataLabels: 'false' },
      { ...settings, labelSortState: 8 },
      { ...settings, labelSortState: -1 },
      { ...settings, labelSortState: 1.5 },
      { ...settings, labelSortState: null }
    ]) {
      expect(
        loadDisplaySettings(() => ({ getItem: () => JSON.stringify(value), setItem: () => {} }))
      ).toBeUndefined();
    }
    expect(
      loadDisplaySettings(() => ({ getItem: () => 'broken JSON', setItem: () => {} }))
    ).toBeUndefined();
  });
  it('preserves existing display preferences when adding label filter and sort defaults', () => {
    const { showDataLabels, showTextLabels, labelSortState, ...older } = settings;
    void showDataLabels;
    void showTextLabels;
    void labelSortState;
    expect(
      loadDisplaySettings(() => ({ getItem: () => JSON.stringify(older), setItem: () => {} }))
    ).toEqual({ ...older, showDataLabels: true, showTextLabels: true, labelSortState: 0 });
  });
  it('defaults current-line highlighting to on for older preferences', () => {
    const { highlightCurrentLine, ...older } = settings;
    void highlightCurrentLine;
    expect(
      loadDisplaySettings(() => ({ getItem: () => JSON.stringify(older), setItem: () => {} }))
    ).toEqual({ ...older, highlightCurrentLine: true });
  });
  it('retains an explicitly disabled current-line preference', () => {
    const values = new Map<string, string>();
    const storage = () => ({
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      }
    });
    const disabled = { ...settings, highlightCurrentLine: false };
    saveDisplaySettings(disabled, storage);
    expect(loadDisplaySettings(storage)).toEqual(disabled);
  });
  it('defaults hover hints to on for older preferences and retains an explicit off choice', () => {
    const { showHoverHints, ...older } = settings;
    void showHoverHints;
    expect(
      loadDisplaySettings(() => ({ getItem: () => JSON.stringify(older), setItem: () => {} }))
    ).toEqual({ ...older, showHoverHints: true });
    const values = new Map<string, string>();
    const storage = () => ({
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      }
    });
    const disabled = { ...settings, showHoverHints: false };
    saveDisplaySettings(disabled, storage);
    expect(loadDisplaySettings(storage)).toEqual(disabled);
  });
  it('defaults the register pane to shown for pre-toggle preferences', () => {
    const { showRegisters, ...older } = settings;
    void showRegisters;
    expect(
      loadDisplaySettings(() => ({ getItem: () => JSON.stringify(older), setItem: () => {} }))
    ).toEqual({ ...older, showRegisters: true });
  });
  it('defaults console clearing to unselected for older preferences', () => {
    const { clearAllOutputsOnGo, ...older } = settings;
    void clearAllOutputsOnGo;
    expect(
      loadDisplaySettings(() => ({ getItem: () => JSON.stringify(older), setItem: () => {} }))
    ).toEqual({ ...older, clearAllOutputsOnGo: false });
  });
  it('defaults the Clear all breakpoints prompt to unselected for older preferences', () => {
    const { promptClearBreakpoints, ...older } = settings;
    void promptClearBreakpoints;
    expect(
      loadDisplaySettings(() => ({ getItem: () => JSON.stringify(older), setItem: () => {} }))
    ).toEqual({ ...older, promptClearBreakpoints: false });
  });
  it('tolerates denied storage access and quota failures', () => {
    const denied = () => {
      throw new Error('Storage denied');
    };
    expect(loadDisplaySettings(denied)).toBeUndefined();
    expect(() => saveDisplaySettings(settings, denied)).not.toThrow();
    expect(() =>
      saveDisplaySettings(settings, () => ({
        getItem: () => null,
        setItem: () => {
          throw new Error('Quota exceeded');
        }
      }))
    ).not.toThrow();
  });
});
