import type { RenderGauge, RenderSparkline } from '@report-designer/core';

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildSparklineSvgMarkup(
  sparkline: Pick<RenderSparkline, 'sparklineType' | 'values' | 'lineColor' | 'fillColor' | 'highlightMaxColor' | 'highlightMinColor' | 'lineWidth' | 'showPoints'>,
  width: number,
  height: number,
): string {
  const w = Math.max(10, width);
  const h = Math.max(6, height);
  const vals = sparkline.values ?? [];
  const lineColor = sparkline.lineColor || '#1677ff';
  const fillColor = sparkline.fillColor || 'rgba(22, 119, 255, 0.18)';
  const maxColor = sparkline.highlightMaxColor || '#16a34a';
  const minColor = sparkline.highlightMinColor || '#dc2626';
  const strokeW = Math.max(0.25, sparkline.lineWidth ?? 0.5);

  if (vals.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none"><line x1="2" y1="${h / 2}" x2="${w - 2}" y2="${h / 2}" stroke="#cbd5e1" stroke-width="0.4" stroke-dasharray="1.5 1.5"/></svg>`;
  }

  const padX = Math.min(2, w * 0.05);
  const padY = Math.min(2, h * 0.12);
  const innerW = Math.max(1, w - padX * 2);
  const innerH = Math.max(1, h - padY * 2);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const maxIdx = vals.indexOf(max);
  const minIdx = vals.indexOf(min);

  const parts: string[] = [];

  if (sparkline.sparklineType === 'bar' || sparkline.sparklineType === 'winLoss') {
    const step = innerW / Math.max(1, vals.length);
    const barW = Math.max(0.8, step * 0.72);
    const midY = padY + innerH / 2;
    vals.forEach((v, idx) => {
      const bx = padX + idx * step + (step - barW) / 2;
      if (sparkline.sparklineType === 'winLoss') {
        const bh = innerH * 0.42;
        const by = v >= 0 ? midY - bh : midY;
        const color = v >= 0 ? maxColor : minColor;
        parts.push(`<rect x="${bx.toFixed(2)}" y="${by.toFixed(2)}" width="${barW.toFixed(2)}" height="${bh.toFixed(2)}" rx="0.3" fill="${esc(color)}"/>`);
      } else {
        const ratio = Math.max(0.08, (v - Math.min(0, min)) / (Math.max(0, max) - Math.min(0, min) || 1));
        const bh = innerH * ratio;
        const by = padY + innerH - bh;
        const color = idx === maxIdx ? maxColor : idx === minIdx ? minColor : lineColor;
        parts.push(`<rect x="${bx.toFixed(2)}" y="${by.toFixed(2)}" width="${barW.toFixed(2)}" height="${bh.toFixed(2)}" rx="0.3" fill="${esc(color)}"/>`);
      }
    });
  } else {
    const pts = vals.map((v, idx) => {
      const px = vals.length === 1 ? padX + innerW / 2 : padX + (idx / (vals.length - 1)) * innerW;
      const py = padY + innerH - ((v - min) / span) * innerH;
      return { x: px, y: py, idx };
    });
    const polylinePoints = pts.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
    if (sparkline.sparklineType === 'area' && pts.length > 1) {
      const areaPoints = `${pts[0].x.toFixed(2)},${(padY + innerH).toFixed(2)} ${polylinePoints} ${pts[pts.length - 1].x.toFixed(2)},${(padY + innerH).toFixed(2)}`;
      parts.push(`<polygon points="${areaPoints}" fill="${esc(fillColor)}"/>`);
    }
    parts.push(`<polyline fill="none" stroke="${esc(lineColor)}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round" points="${polylinePoints}"/>`);

    const r = Math.max(0.7, strokeW * 1.6);
    if (sparkline.showPoints) {
      for (const p of pts) {
        const fill = p.idx === maxIdx ? maxColor : p.idx === minIdx ? minColor : lineColor;
        parts.push(`<circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="${r.toFixed(2)}" fill="${esc(fill)}"/>`);
      }
    } else if (pts.length > 1) {
      parts.push(`<circle cx="${pts[maxIdx].x.toFixed(2)}" cy="${pts[maxIdx].y.toFixed(2)}" r="${r.toFixed(2)}" fill="${esc(maxColor)}"/>`);
      parts.push(`<circle cx="${pts[minIdx].x.toFixed(2)}" cy="${pts[minIdx].y.toFixed(2)}" r="${r.toFixed(2)}" fill="${esc(minColor)}"/>`);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none">${parts.join('')}</svg>`;
}

export function buildGaugeSvgMarkup(
  gauge: Pick<RenderGauge, 'gaugeType' | 'value' | 'min' | 'max' | 'target' | 'label' | 'unit' | 'accentColor' | 'trackColor' | 'warningThreshold' | 'dangerThreshold'>,
  width: number,
  height: number,
): string {
  const w = Math.max(16, width);
  const h = Math.max(10, height);
  const min = Number.isFinite(gauge.min) ? gauge.min : 0;
  const max = Number.isFinite(gauge.max) && gauge.max > min ? gauge.max : min + 100;
  const value = Number.isFinite(gauge.value) ? gauge.value : min;
  const ratio = Math.max(0, Math.min(1, (value - min) / (max - min)));

  let activeColor = gauge.accentColor || '#1677ff';
  if (gauge.dangerThreshold !== undefined && value <= gauge.dangerThreshold) {
    activeColor = '#dc2626';
  } else if (gauge.warningThreshold !== undefined && value <= gauge.warningThreshold) {
    activeColor = '#f59e0b';
  }
  const trackColor = gauge.trackColor || '#e2e8f0';
  const valueText = `${Number.isInteger(value) ? value : Math.round(value * 10) / 10}${gauge.unit ?? ''}`;

  if (gauge.gaugeType === 'linear') {
    const barY = h * 0.45;
    const barH = Math.max(2.5, h * 0.24);
    const padX = Math.max(2, w * 0.05);
    const trackW = Math.max(4, w - padX * 2);
    const fillW = trackW * ratio;
    const fontSize = Math.max(2.6, Math.min(4.2, h * 0.25));
    const targetTick = gauge.target !== undefined
      ? (() => {
          const tRatio = Math.max(0, Math.min(1, (gauge.target! - min) / (max - min)));
          const tx = padX + trackW * tRatio;
          return `<line x1="${tx.toFixed(2)}" y1="${(barY - 1).toFixed(2)}" x2="${tx.toFixed(2)}" y2="${(barY + barH + 1).toFixed(2)}" stroke="#1e293b" stroke-width="0.6"/>`;
        })()
      : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%">
      ${gauge.label ? `<text x="${padX}" y="${(barY - 1.8).toFixed(2)}" font-size="${(fontSize * 0.85).toFixed(2)}" fill="#475569" font-family="Microsoft YaHei, Arial, sans-serif">${esc(gauge.label)}</text>` : ''}
      <text x="${(w - padX).toFixed(2)}" y="${(barY - 1.8).toFixed(2)}" font-size="${fontSize.toFixed(2)}" font-weight="700" fill="${esc(activeColor)}" text-anchor="end" font-family="Microsoft YaHei, Arial, sans-serif">${esc(valueText)}</text>
      <rect x="${padX}" y="${barY.toFixed(2)}" width="${trackW.toFixed(2)}" height="${barH.toFixed(2)}" rx="${(barH / 2).toFixed(2)}" fill="${esc(trackColor)}"/>
      <rect x="${padX}" y="${barY.toFixed(2)}" width="${fillW.toFixed(2)}" height="${barH.toFixed(2)}" rx="${(barH / 2).toFixed(2)}" fill="${esc(activeColor)}"/>
      ${targetTick}
    </svg>`;
  }

  // Semicircle or Radial arc gauge
  const isFull = gauge.gaugeType === 'radial';
  const cx = w / 2;
  const cy = isFull ? h * 0.5 : h * 0.72;
  const r = Math.max(4, (isFull ? Math.min(w, h) * 0.38 : Math.min(w * 0.42, h * 0.6)));
  const strokeW = Math.max(1.8, r * 0.22);

  const startDeg = isFull ? 135 : 180;
  const sweepDeg = isFull ? 270 : 180;
  const endDeg = startDeg + sweepDeg;
  const valDeg = startDeg + sweepDeg * ratio;

  const polar = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const arcPath = (fromDeg: number, toDeg: number) => {
    const p1 = polar(fromDeg);
    const p2 = polar(toDeg);
    const largeArc = Math.abs(toDeg - fromDeg) > 180 ? 1 : 0;
    return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  };

  const valFont = Math.max(3, r * 0.42);
  const labelFont = Math.max(2.2, r * 0.24);
  const valueY = isFull ? cy + valFont * 0.35 : cy - valFont * 0.15;
  const labelY = isFull ? cy + r * 0.75 : cy + labelFont * 1.25;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%">
    <path d="${arcPath(startDeg, endDeg)}" fill="none" stroke="${esc(trackColor)}" stroke-width="${strokeW.toFixed(2)}" stroke-linecap="round"/>
    ${ratio > 0.005 ? `<path d="${arcPath(startDeg, valDeg)}" fill="none" stroke="${esc(activeColor)}" stroke-width="${strokeW.toFixed(2)}" stroke-linecap="round"/>` : ''}
    <text x="${cx.toFixed(2)}" y="${valueY.toFixed(2)}" font-size="${valFont.toFixed(2)}" font-weight="700" fill="#0f172a" text-anchor="middle" font-family="Microsoft YaHei, Arial, sans-serif">${esc(valueText)}</text>
    ${gauge.label ? `<text x="${cx.toFixed(2)}" y="${labelY.toFixed(2)}" font-size="${labelFont.toFixed(2)}" fill="#64748b" text-anchor="middle" font-family="Microsoft YaHei, Arial, sans-serif">${esc(gauge.label)}</text>` : ''}
  </svg>`;
}
