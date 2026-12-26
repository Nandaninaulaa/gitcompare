export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
export const DEFAULT_PDF_MARGIN_MM = 10;
export const DEFAULT_FOOTER_HEIGHT_MM = 8;

export interface PdfLayoutOptions {
  pageWidthMm?: number;
  pageHeightMm?: number;
  marginMm?: number;
  footerHeightMm?: number;
}

export interface PdfPageSlice {
  pageNumber: number;
  totalPages: number;
  sourceY: number;
  sourceHeight: number;
  renderXMm: number;
  renderYMm: number;
  renderWidthMm: number;
  renderHeightMm: number;
}

export interface PdfPageLayout {
  pageWidthMm: number;
  pageHeightMm: number;
  marginMm: number;
  footerHeightMm: number;
  contentWidthMm: number;
  contentHeightMm: number;
  pages: PdfPageSlice[];
}

export function safeFilenamePart(value: string): string {
  const sanitized = value.trim().replace(/[^a-zA-Z0-9-]/g, '_');
  return sanitized.length > 0 ? sanitized : 'unknown';
}

export function calculatePdfPageLayout(
  canvasWidth: number,
  canvasHeight: number,
  options: PdfLayoutOptions = {}
): PdfPageLayout {
  if (!Number.isFinite(canvasWidth) || canvasWidth <= 0) {
    throw new Error('canvasWidth must be a positive finite number');
  }
  if (!Number.isFinite(canvasHeight) || canvasHeight <= 0) {
    throw new Error('canvasHeight must be a positive finite number');
  }

  const pageWidthMm = options.pageWidthMm ?? A4_WIDTH_MM;
  const pageHeightMm = options.pageHeightMm ?? A4_HEIGHT_MM;
  const marginMm = options.marginMm ?? DEFAULT_PDF_MARGIN_MM;
  const footerHeightMm = options.footerHeightMm ?? DEFAULT_FOOTER_HEIGHT_MM;

  const contentWidthMm = pageWidthMm - marginMm * 2;
  const contentHeightMm = pageHeightMm - marginMm * 2 - footerHeightMm;

  if (contentWidthMm <= 0 || contentHeightMm <= 0) {
    throw new Error('Printable PDF area must be positive');
  }

  const mmPerPx = contentWidthMm / canvasWidth;
  const maxSliceHeightPx = Math.max(1, Math.floor(contentHeightMm / mmPerPx));

  const rawSlices: Array<{ sourceY: number; sourceHeight: number }> = [];
  let offsetY = 0;

  while (offsetY < canvasHeight) {
    const remainingPx = canvasHeight - offsetY;
    const sourceHeight = Math.min(maxSliceHeightPx, remainingPx);
    rawSlices.push({ sourceY: offsetY, sourceHeight });
    offsetY += sourceHeight;
  }

  const totalPages = rawSlices.length;
  const pages: PdfPageSlice[] = rawSlices.map((slice, index) => ({
    pageNumber: index + 1,
    totalPages,
    sourceY: slice.sourceY,
    sourceHeight: slice.sourceHeight,
    renderXMm: marginMm,
    renderYMm: marginMm,
    renderWidthMm: contentWidthMm,
    renderHeightMm: slice.sourceHeight * mmPerPx,
  }));

  return {
    pageWidthMm,
    pageHeightMm,
    marginMm,
    footerHeightMm,
    contentWidthMm,
    contentHeightMm,
    pages,
  };
}
