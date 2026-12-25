import type { BoardObject } from './services/collaboration';

export async function exportBoard(notes: BoardObject[], format: string) {
  const shapes = notes.filter((n) => n.type !== 'connector');
  if (!shapes.length) throw Error('Empty board');
  const left = Math.min(...shapes.map((n) => n.x)) - 24,
    top = Math.min(...shapes.map((n) => n.y)) - 24;
  const width = Math.ceil(Math.max(...shapes.map((n) => n.x + n.w)) - left + 24);
  const height = Math.ceil(Math.max(...shapes.map((n) => n.y + n.h)) - top + 24);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', [left, top, width, height].join(' '));
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  function add(tag: string, attrs: Record<string, string | number>) {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    svg.append(node);
    return node;
  }
  add('rect', { x: left, y: top, width, height, fill: 'white' });
  const index = new Map(notes.map((n) => [n.id, n]));
  for (const edge of notes.filter((n) => n.type === 'connector')) {
    const a = index.get(edge.sourceId!),
      b = index.get(edge.targetId!);
    if (!a || !b) continue;
    const x = a.x + a.w / 2,
      y = a.y + a.h / 2,
      dx = b.x + b.w / 2 - x,
      dy = b.y + b.h / 2 - y;
    if (!dx && !dy) continue;
    const t = 1 - Math.min(b.w / 2 / Math.abs(dx), b.h / 2 / Math.abs(dy));
    const x2 = x + t * dx,
      y2 = y + t * dy;
    add('line', { x1: x, y1: y, x2, y2, stroke: '#64748b', 'stroke-width': 3 });
    add('path', {
      d: 'M0 0L-12 -6V6Z',
      fill: '#64748b',
      transform:
        'translate(' + x2 + ' ' + y2 + ') rotate(' + (Math.atan2(dy, dx) * 180) / Math.PI + ')',
    });
  }
  for (const { type, x, y, w, h, color, text } of shapes) {
    const fill = /^#[0-9a-f]{3,8}$/i.test(color) ? color : '#dbeafe';
    if (type === 'ellipse')
      add('ellipse', {
        cx: x + w / 2,
        cy: y + h / 2,
        rx: w / 2,
        ry: h / 2,
        fill,
        stroke: '#94a3b8',
      });
    else if (type !== 'text')
      add('rect', {
        x,
        y,
        width: w,
        height: h,
        fill: type === 'frame' ? 'none' : fill,
        stroke: '#94a3b8',
      });
    const lines = String(text)
      .split('\n')
      .flatMap(
        (line) =>
          line.match(new RegExp('.{1,' + Math.max(1, Math.floor((w - 16) / 8)) + '}', 'gu')) ?? [
            '',
          ],
      );
    lines.slice(0, Math.max(1, Math.floor((h - 10) / 18))).forEach((line, i) => {
      add('text', {
        x: x + 9,
        y: y + 21 + 18 * i,
        'font-family': 'sans-serif',
        'font-size': 14,
        fill: '#172033',
      }).textContent = line;
    });
  }
  if (format === 'pdf') {
    const page = window.open();
    if (!page) throw Error('Allow popups to print');
    page.document.body.append(svg);
    svg.style.cssText = 'width:100%;height:94vh';
    page.print();
    return;
  }
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }),
  );
  try {
    const link = document.createElement('a');
    link.download = 'Mirro.' + format;
    link.href = url;
    if (format === 'png') {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement('canvas'),
        scale = Math.min(1, 6000 / Math.max(width, height));
      canvas.width = Math.max(1, width * scale);
      canvas.height = Math.max(1, height * scale);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      link.href = canvas.toDataURL();
    }
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
