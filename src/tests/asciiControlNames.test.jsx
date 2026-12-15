import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AsciiConverter from '../components/AsciiConverter';
import { changeLocale } from '../i18n/index.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  await changeLocale('en-US');
});

const cellTitle = (code) => [...container.querySelectorAll('button[title]')]
  .map((button) => button.getAttribute('title'))
  .find((title) => title.startsWith(`${code} (`));

describe('ASCII reference names', () => {
  it('names control and printable codes in English', async () => {
    await act(async () => root.render(<AsciiConverter />));
    expect(cellTitle(0)).toBe('0 (0x00) · Null');
    expect(cellTitle(27)).toBe('27 (0x1B) · Escape');
    expect(cellTitle(65)).toBe('65 (0x41) · Character A');
  });

  it('names control and printable codes in Traditional Chinese', async () => {
    await act(async () => changeLocale('zh-TW'));
    await act(async () => root.render(<AsciiConverter />));
    expect(cellTitle(0)).toBe('0 (0x00) · 空字元');
    expect(cellTitle(32)).toBe('32 (0x20) · 空格');
    expect(cellTitle(65)).toBe('65 (0x41) · 字元 A');
  });
});
