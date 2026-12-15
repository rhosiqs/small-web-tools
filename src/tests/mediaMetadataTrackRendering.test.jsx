import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../i18n/index.js';

vi.mock('../components/VideoMeta/lib/videoMetadata', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    parseMediaFile: vi.fn(async (file) => ({
      id: 'video-1',
      name: file.name,
      size: file.size,
      formattedSize: '1 KB',
      ext: 'mp4',
      format: 'MP4',
      type: 'video',
      videoTracks: [{ codec: 'H.264', width: 320, height: 240, duration: 4, sampleCount: 100 }],
      audioTracks: [{ codec: 'AAC', codecFourCC: 'mp4a', channels: 2, sampleRate: 44100, language: 'und' }],
      subtitleTracks: [],
      timecodeTracks: [],
      otherTracks: [],
      brand: 'isom',
      compatibleBrands: [],
      containerDuration: 4,
      metadata: {},
    })),
  };
});

import AudioMeta from '../components/AudioMeta.jsx';
import VideoMeta from '../components/VideoMeta.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

function stereoWav() {
  const buffer = new ArrayBuffer(48);
  const view = new DataView(buffer);
  const ascii = (offset, text) => [...text].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  ascii(0, 'RIFF'); view.setUint32(4, 40, true); ascii(8, 'WAVE');
  ascii(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 2, true); view.setUint32(24, 44100, true); view.setUint32(28, 176400, true);
  view.setUint16(32, 4, true); view.setUint16(34, 16, true);
  ascii(36, 'data'); view.setUint32(40, 4, true);
  const file = new File([buffer], 'stereo.wav', { type: 'audio/wav' });
  // jsdom's File has no arrayBuffer(); the parser reads through it.
  if (!file.arrayBuffer) file.arrayBuffer = async () => buffer;
  return file;
}

async function upload(file) {
  const input = container.querySelector('input[type="file"]');
  Object.defineProperty(input, 'files', { configurable: true, value: [file] });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  for (let attempt = 0; attempt < 20 && container.textContent.includes('Parsing files'); attempt += 1) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
  }
}

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:test');
  globalThis.URL.revokeObjectURL = vi.fn();
  // jsdom never loads media, so report a metadata error at once instead of
  // waiting out the parser's five-second duration probe.
  vi.spyOn(HTMLMediaElement.prototype, 'src', 'set').mockImplementation(function fail() {
    queueMicrotask(() => this.onerror?.());
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  vi.restoreAllMocks();
  act(() => root.unmount());
  container.remove();
});

describe('media metadata track rendering', () => {
  it('shows the channel layout of a stereo WAV instead of crashing', async () => {
    await act(async () => root.render(<AudioMeta />));
    await upload(stereoWav());
    expect(container.textContent).toContain('Stereo');
    expect(container.textContent).not.toContain('Something went wrong');
  });

  it('labels each audio track of a video with the translated track name', async () => {
    await act(async () => root.render(<VideoMeta />));
    await upload(new File([new Uint8Array(16)], 'clip.mp4', { type: 'video/mp4' }));
    expect(container.textContent).toContain('Track 1');
    expect(container.textContent).toContain('AAC');
    expect(container.textContent).not.toContain('Something went wrong');
  });
});
