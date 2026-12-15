import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ColorConverter from '../components/ColorConverter';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

beforeEach(() => {
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  localStorage.clear();
});

const sliderValues = () => Array.from(container.querySelectorAll('input[type="range"]')).map((input) => Number(input.value));

async function chooseModel(model) {
  const select = Array.from(container.querySelectorAll('select'))
    .find((candidate) => Array.from(candidate.options).some((option) => option.value === model));
  await act(async () => {
    select.value = model;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('colour converter default sliders', () => {
  it('starts the sliders on the same colour as the default input', async () => {
    await act(async () => root.render(<ColorConverter />));
    await chooseModel('RGB');
    expect(sliderValues()).toEqual([79, 70, 229]);
    await chooseModel('HSL');
    expect(sliderValues()).toEqual([243, 75, 59]);
  });
});
