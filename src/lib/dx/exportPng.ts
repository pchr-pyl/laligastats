/**
 * Client-side 2x Retina PNG exporter for SVGs (scatter quadrants, passing maps,
 * Recharts line/bar charts) and HTML data tables (Rank heatmap, compare tables).
 * Zero external dependencies; works cleanly on iOS Safari, Android, and desktop.
 */

const imgDataCache = new Map<string, Promise<string | null>>();

function fetchAsDataUrl(url: string): Promise<string | null> {
  if (!url) return Promise.resolve(null);
  if (url.startsWith('data:')) return Promise.resolve(url);
  let p = imgDataCache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.blob() : null))
      .then(
        (blob) =>
          new Promise<string | null>((resolve) => {
            if (!blob) return resolve(null);
            const reader = new FileReader();
            reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
          }),
      )
      .catch(() => null);
    imgDataCache.set(url, p);
  }
  return p;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function getThemeColors() {
  const cs = getComputedStyle(document.documentElement);
  const read = (v: string, fb: string) => cs.getPropertyValue(v).trim() || fb;
  return {
    bg: read('--surface', '#ffffff'),
    bgAlt: read('--bg-secondary', '#f1f2f4'),
    text: read('--text', '#18181b'),
    secondary: read('--text-secondary', '#52525b'),
    muted: read('--text-muted', '#71717a'),
    border: read('--border', '#e4e4e7'),
  };
}

function triggerDownload(canvas: HTMLCanvasElement, filename: string) {
  const safe = filename.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'laligastats-chart';
  const name = safe.endsWith('.png') ? safe : `${safe}.png`;
  const link = document.createElement('a');
  link.download = name;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export interface ExportOptions {
  filename: string;
  title?: string;
  subtitle?: string;
  legend?: { label: string; color: string }[];
}

const SVG_STYLE_PROPS = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'text-anchor',
  'dominant-baseline',
  'paint-order',
] as const;

export async function exportSvgToPng(svgEl: SVGSVGElement, opts: ExportOptions): Promise<boolean> {
  const theme = getThemeColors();
  const clone = svgEl.cloneNode(true) as SVGSVGElement;

  // Determine natural dimensions
  const vb = svgEl.viewBox?.baseVal;
  const rect = svgEl.getBoundingClientRect();
  const srcW = vb && vb.width > 0 ? vb.width : Math.max(rect.width, 640);
  const srcH = vb && vb.height > 0 ? vb.height : Math.max(rect.height, 360);
  // Target crisp output width (at least 960 logical px before 2x Retina DPR)
  const scaleToLogical = srcW < 720 ? 960 / srcW : 1;
  const drawW = Math.round(srcW * scaleToLogical);
  const drawH = Math.round(srcH * scaleToLogical);

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('width', String(drawW));
  clone.setAttribute('height', String(drawH));
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${srcW} ${srcH}`);
  }

  // Inline computed styles on every descendant
  const origEls = [svgEl, ...Array.from(svgEl.querySelectorAll('*'))];
  const cloneEls = [clone, ...Array.from(clone.querySelectorAll('*'))];
  for (let i = 0; i < origEls.length && i < cloneEls.length; i++) {
    const o = origEls[i];
    const c = cloneEls[i] as SVGElement;
    const cs = getComputedStyle(o);
    for (const prop of SVG_STYLE_PROPS) {
      const val = cs.getPropertyValue(prop);
      if (val && val !== 'normal' && val !== 'auto') {
        c.style.setProperty(prop, val);
      }
    }
  }

  // Inline external <image> URLs as base64 data URIs
  const images = Array.from(clone.querySelectorAll('image'));
  await Promise.all(
    images.map(async (imgNode) => {
      const href = imgNode.getAttribute('href') || imgNode.getAttribute('xlink:href');
      if (!href) return;
      const absUrl = href.startsWith('http') || href.startsWith('data:') ? href : new URL(href, window.location.origin).href;
      const dataUrl = await fetchAsDataUrl(absUrl);
      if (dataUrl) {
        imgNode.setAttribute('href', dataUrl);
        imgNode.removeAttribute('xlink:href');
      }
    }),
  );

  const xml = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(svgBlob);
  try {
    const img = await loadImage(blobUrl);
    if (!img) return false;

    const pad = 28;
    const headerH = opts.title ? (opts.subtitle ? 58 : 38) : 0;
    const legendRows = opts.legend?.length ? Math.ceil(opts.legend.length / 4) : 0;
    const legendH = legendRows > 0 ? legendRows * 22 + 12 : 0;
    const footerH = 26;
    const totalW = drawW + pad * 2;
    const totalH = headerH + drawH + legendH + footerH + pad * 2;

    const dpr = 2;
    const canvas = document.createElement('canvas');
    canvas.width = totalW * dpr;
    canvas.height = totalH * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, totalW, totalH);

    // Header
    let y = pad;
    if (opts.title) {
      ctx.fillStyle = theme.text;
      ctx.font = '700 20px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText(opts.title, pad, y + 20);
      if (opts.subtitle) {
        ctx.fillStyle = theme.muted;
        ctx.font = '500 13px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx.fillText(opts.subtitle, pad, y + 40);
      }
      y += headerH;
    }

    // SVG Graphic
    ctx.drawImage(img, pad, y, drawW, drawH);
    y += drawH;

    // Optional Legend
    if (opts.legend?.length) {
      y += 12;
      ctx.font = '600 12px system-ui, -apple-system, Segoe UI, sans-serif';
      let lx = pad;
      let ly = y + 12;
      for (const item of opts.legend) {
        const w = ctx.measureText(item.label).width + 26;
        if (lx + w > totalW - pad) {
          lx = pad;
          ly += 22;
        }
        ctx.fillStyle = item.color;
        ctx.beginPath();
        ctx.arc(lx + 5, ly - 4, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.secondary;
        ctx.fillText(item.label, lx + 14, ly);
        lx += w + 8;
      }
      y += legendH;
    }

    // Footer watermark
    ctx.fillStyle = theme.muted;
    ctx.font = '500 11px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('laligastats.pages.dev', totalW - pad, totalH - pad + 6);

    triggerDownload(canvas, opts.filename);
    return true;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export async function exportTableToPng(tableEl: HTMLTableElement, opts: ExportOptions): Promise<boolean> {
  const theme = getThemeColors();
  const rows = Array.from(tableEl.querySelectorAll('tr'));
  if (!rows.length) return false;

  // Measure real rendered geometry of every cell relative to the table
  const tRect = tableEl.getBoundingClientRect();
  if (tRect.width === 0 || tRect.height === 0) return false;

  // If the table is currently CSS-scaled down (Fit mode), divide out the scale factor
  const scaleX = tRect.width / Math.max(1, tableEl.offsetWidth);
  const scaleY = tRect.height / Math.max(1, tableEl.offsetHeight);
  const naturalW = Math.ceil(tableEl.offsetWidth);
  const naturalH = Math.ceil(tableEl.offsetHeight);

  // Preload all <img> inside the table (club crests)
  const imgNodes = Array.from(tableEl.querySelectorAll('img'));
  const loadedImgs = new Map<HTMLImageElement, HTMLImageElement>();
  await Promise.all(
    imgNodes.map(async (node) => {
      const src = node.currentSrc || node.getAttribute('src') || '';
      if (!src) return;
      const dataUrl = await fetchAsDataUrl(src);
      if (!dataUrl) return;
      const loaded = await loadImage(dataUrl);
      if (loaded) loadedImgs.set(node, loaded);
    }),
  );

  const pad = 28;
  const headerH = opts.title ? (opts.subtitle ? 58 : 38) : 0;
  const footerH = 26;
  const totalW = naturalW + pad * 2;
  const totalH = headerH + naturalH + footerH + pad * 2;

  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = totalW * dpr;
  canvas.height = totalH * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.scale(dpr, dpr);

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, totalW, totalH);

  let yOff = pad;
  if (opts.title) {
    ctx.fillStyle = theme.text;
    ctx.font = '700 20px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(opts.title, pad, yOff + 20);
    if (opts.subtitle) {
      ctx.fillStyle = theme.muted;
      ctx.font = '500 13px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText(opts.subtitle, pad, yOff + 40);
    }
    yOff += headerH;
  }

  // Draw each cell using its exact layout box & computed styles
  const cells = Array.from(tableEl.querySelectorAll('th, td'));
  for (const cell of cells) {
    const r = cell.getBoundingClientRect();
    const x = pad + (r.left - tRect.left) / scaleX;
    const y = yOff + (r.top - tRect.top) / scaleY;
    const w = r.width / scaleX;
    const h = r.height / scaleY;
    const cs = getComputedStyle(cell);

    // Cell background (including heatmap colors!)
    const bg = cs.backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1), 4);
      ctx.fill();
    }

    // Bottom border if styled
    if (parseFloat(cs.borderBottomWidth) > 0) {
      ctx.strokeStyle = cs.borderBottomColor || theme.border;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w, y + h);
      ctx.stroke();
    }
    if (parseFloat(cs.borderTopWidth) > 0) {
      ctx.strokeStyle = cs.borderTopColor || theme.border;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.stroke();
    }

    // Draw club crest image if present in cell
    const imgInCell = cell.querySelector('img');
    let textLeftPad = parseFloat(cs.paddingLeft) || 6;
    if (imgInCell && loadedImgs.has(imgInCell)) {
      const ir = imgInCell.getBoundingClientRect();
      const ix = pad + (ir.left - tRect.left) / scaleX;
      const iy = yOff + (ir.top - tRect.top) / scaleY;
      const iw = ir.width / scaleX;
      const ih = ir.height / scaleY;
      ctx.drawImage(loadedImgs.get(imgInCell)!, ix, iy, iw, ih);
      textLeftPad = ix - x + iw + 5;
    }

    // Draw text
    const txt = (cell.textContent || '').replace(/\s+/g, ' ').trim();
    if (txt) {
      const fSize = Math.max(10, parseFloat(cs.fontSize) || 12);
      const fWeight = cs.fontWeight || '500';
      ctx.font = `${fWeight} ${fSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
      ctx.fillStyle = cs.color || theme.text;
      ctx.textBaseline = 'middle';
      const align = cs.textAlign;
      if (align === 'center') {
        ctx.textAlign = 'center';
        ctx.fillText(txt, x + w / 2, y + h / 2, Math.max(10, w - 4));
      } else if (align === 'right' || align === 'end') {
        ctx.textAlign = 'right';
        ctx.fillText(txt, x + w - (parseFloat(cs.paddingRight) || 6), y + h / 2, Math.max(10, w - 8));
      } else {
        ctx.textAlign = 'left';
        ctx.fillText(txt, x + textLeftPad, y + h / 2, Math.max(10, w - textLeftPad - 4));
      }
    }
  }

  // Footer watermark
  ctx.fillStyle = theme.muted;
  ctx.font = '500 11px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('laligastats.pages.dev', totalW - pad, totalH - pad + 6);

  triggerDownload(canvas, opts.filename);
  return true;
}

/** Auto-pick best export strategy (Table or primary SVG) for any visual container. */
export async function exportVisualToPng(containerEl: HTMLElement | null, opts: ExportOptions): Promise<boolean> {
  if (!containerEl) return false;
  const table = containerEl.querySelector('table');
  // Pick the largest SVG (avoids tiny Lucide icon SVGs)
  const svgs = Array.from(containerEl.querySelectorAll('svg'));
  let bestSvg: SVGSVGElement | null = null;
  let bestArea = 0;
  for (const s of svgs) {
    const r = s.getBoundingClientRect();
    const area = r.width * r.height;
    if (area > bestArea && r.width >= 120 && r.height >= 80) {
      bestArea = area;
      bestSvg = s;
    }
  }
  if (bestSvg && (!table || bestArea > 40000)) {
    return exportSvgToPng(bestSvg, opts);
  }
  if (table) {
    return exportTableToPng(table, opts);
  }
  if (bestSvg) {
    return exportSvgToPng(bestSvg, opts);
  }
  return false;
}
