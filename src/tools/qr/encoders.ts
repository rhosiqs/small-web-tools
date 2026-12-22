/**
 * The bwip-js encoders behind each barcode format. Naming them here, instead of importing the whole
 * library and picking one by id, leaves its other hundred or so symbologies out of the download.
 */
import {
  code39,
  code128,
  type DrawingContext,
  drawingSVG,
  ean8,
  ean13,
  interleaved2of5,
  type RenderOptions,
  upca,
} from 'bwip-js/browser';
import type { BarcodeFormat } from './barcode';

type Encoder = (options: RenderOptions, drawing: DrawingContext<string>) => string;

const ENCODERS: Record<BarcodeFormat, Encoder> = {
  code128: (options, drawing) => code128(options, drawing),
  ean13: (options, drawing) => ean13(options, drawing),
  ean8: (options, drawing) => ean8(options, drawing),
  upca: (options, drawing) => upca(options, drawing),
  code39: (options, drawing) => code39(options, drawing),
  itf: (options, drawing) => interleaved2of5(options, drawing),
};

/** `bcid` only matters to the library's lookup by id, which a named encoder skips. */
export const drawBarcode = (format: BarcodeFormat, options: Omit<RenderOptions, 'bcid'>) =>
  ENCODERS[format](options as RenderOptions, drawingSVG());
