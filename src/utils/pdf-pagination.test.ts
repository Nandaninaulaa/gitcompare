import { describe, it, expect } from 'vitest';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  calculatePdfPageLayout,
  safeFilenamePart,
} from './pdf-pagination';

describe('safeFilenamePart', () => {
  it('preserves alphanumeric characters and hyphens while replacing unsafe characters', () => {
    expect(safeFilenamePart('octocat-dev')).toBe('octocat-dev');
    expect(safeFilenamePart('user/../name?foo=bar')).toBe('user____name_foo_bar');
    expect(safeFilenamePart('   ')).toBe('unknown');
  });
});

describe('calculatePdfPageLayout', () => {
  it('fits a short capture onto a single A4 page with margins', () => {
    const layout = calculatePdfPageLayout(1000, 800);

    expect(layout.pageWidthMm).toBe(A4_WIDTH_MM);
    expect(layout.pageHeightMm).toBe(A4_HEIGHT_MM);
    expect(layout.pages).toHaveLength(1);
    expect(layout.pages[0]).toMatchObject({
      pageNumber: 1,
      totalPages: 1,
      sourceY: 0,
      sourceHeight: 800,
      renderXMm: layout.marginMm,
      renderYMm: layout.marginMm,
      renderWidthMm: layout.contentWidthMm,
    });
    expect(layout.pages[0].renderHeightMm).toBeLessThanOrEqual(layout.contentHeightMm);
  });

  it('handles an exact-fit capture on a single page without spilling to page 2', () => {
    const contentWidthMm = 190;
    const contentHeightMm = 269;
    const canvasWidth = 1900; // 0.1 mm per px
    const exactCanvasHeight = 2690;

    const layout = calculatePdfPageLayout(canvasWidth, exactCanvasHeight, {
      marginMm: 10,
      footerHeightMm: 8,
    });

    expect(layout.contentWidthMm).toBe(contentWidthMm);
    expect(layout.contentHeightMm).toBe(contentHeightMm);
    expect(layout.pages).toHaveLength(1);
    expect(layout.pages[0].sourceY).toBe(0);
    expect(layout.pages[0].sourceHeight).toBe(exactCanvasHeight);
    expect(layout.pages[0].renderHeightMm).toBeCloseTo(contentHeightMm, 5);
  });

  it('splits tall captures into contiguous multi-page slices without clipping or gaps', () => {
    const canvasWidth = 1600;
    const canvasHeight = 5200;
    const layout = calculatePdfPageLayout(canvasWidth, canvasHeight);

    expect(layout.pages.length).toBeGreaterThan(1);

    let expectedY = 0;
    for (let i = 0; i < layout.pages.length; i++) {
      const page = layout.pages[i];
      expect(page.pageNumber).toBe(i + 1);
      expect(page.totalPages).toBe(layout.pages.length);
      expect(page.sourceY).toBe(expectedY);
      expect(page.sourceHeight).toBeGreaterThan(0);
      expect(page.renderHeightMm).toBeLessThanOrEqual(layout.contentHeightMm + 1e-9);
      expectedY += page.sourceHeight;
    }

    expect(expectedY).toBe(canvasHeight);
  });

  it('rejects non-positive canvas dimensions or invalid margins', () => {
    expect(() => calculatePdfPageLayout(0, 500)).toThrow();
    expect(() => calculatePdfPageLayout(500, -10)).toThrow();
    expect(() => calculatePdfPageLayout(500, 500, { marginMm: 110 })).toThrow();
  });
});
