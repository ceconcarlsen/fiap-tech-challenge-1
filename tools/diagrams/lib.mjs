// Tiny diagram DSL that emits both an Excalidraw scene and an SVG with the same geometry.
import { randomBytes } from 'node:crypto';

export const COLORS = {
  actor: '#fff3bf',
  command: '#a5d8ff',
  aggregate: '#ffec99',
  event: '#ffc078',
  policy: '#d0bfff',
  readmodel: '#b2f2bb',
  external: '#ffc9c9',
  hotspot: '#ff8787',
  context: '#e7f5ff',
  core: '#fff4e6',
  generic: '#f1f3f5',
  person: '#d0ebff',
  system: '#1971c2',
  container: '#4dabf7',
  db: '#a5d8ff',
  status: '#e9ecef',
  final: '#d3f9d8',
  note: '#fff9db',
  white: '#ffffff',
};

const rid = () => randomBytes(8).toString('hex');
const seed = () => Math.floor(Math.random() * 2 ** 31);

export class Diagram {
  constructor(title, { width = 1600, height = 900 } = {}) {
    this.title = title;
    this.width = width;
    this.height = height;
    this.nodes = [];
    this.arrows = [];
    this.texts = [];
  }

  /** Adds a box. opts: { fill, align: 'center'|'left', fontSize, stroke, dashed, textColor, bold } */
  box(x, y, w, h, text, opts = {}) {
    const node = { id: rid(), x, y, w, h, text, ...opts };
    this.nodes.push(node);
    return node;
  }

  text(x, y, text, opts = {}) {
    this.texts.push({ id: rid(), x, y, text, fontSize: 20, ...opts });
  }

  /** Arrow between two boxes. opts: { label, via: [[x,y],...], dashed } */
  arrow(from, to, opts = {}) {
    const a = { id: rid(), from, to, ...opts };
    this.arrows.push(a);
    return a;
  }

  // ---------- geometry ----------
  static center(n) {
    return [n.x + n.w / 2, n.y + n.h / 2];
  }

  static clip(n, [tx, ty]) {
    // intersection of the segment center->target with the rectangle border
    const [cx, cy] = Diagram.center(n);
    const dx = tx - cx;
    const dy = ty - cy;
    if (dx === 0 && dy === 0) return [cx, cy];
    const sx = dx !== 0 ? n.w / 2 / Math.abs(dx) : Infinity;
    const sy = dy !== 0 ? n.h / 2 / Math.abs(dy) : Infinity;
    const s = Math.min(sx, sy);
    return [cx + dx * s, cy + dy * s];
  }

  arrowPoints(a) {
    const via = a.via ?? [];
    const firstTarget = via[0] ?? Diagram.center(a.to);
    const lastSource = via[via.length - 1] ?? Diagram.center(a.from);
    const start = Diagram.clip(a.from, firstTarget);
    const end = Diagram.clip(a.to, lastSource);
    return [start, ...via, end];
  }

  // ---------- Excalidraw ----------
  toExcalidraw() {
    const elements = [];
    const base = (type, extra) => ({
      type,
      version: 1,
      versionNonce: seed(),
      isDeleted: false,
      angle: 0,
      strokeColor: '#1e1e1e',
      backgroundColor: 'transparent',
      fillStyle: 'solid',
      strokeWidth: 1,
      strokeStyle: 'solid',
      roughness: 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      seed: seed(),
      updated: Date.now(),
      link: null,
      locked: false,
      ...extra,
    });
    const textEl = (id, x, y, w, h, text, extra = {}) =>
      base('text', {
        id,
        x,
        y,
        width: w,
        height: h,
        text,
        originalText: text,
        fontSize: extra.fontSize ?? 16,
        fontFamily: 5,
        textAlign: extra.textAlign ?? 'center',
        verticalAlign: extra.verticalAlign ?? 'middle',
        containerId: extra.containerId ?? null,
        autoResize: true,
        lineHeight: 1.25,
        strokeColor: extra.strokeColor ?? '#1e1e1e',
        boundElements: null,
        roundness: null,
      });

    const boundArrows = new Map();
    for (const a of this.arrows) {
      for (const n of [a.from, a.to]) {
        boundArrows.set(n.id, [...(boundArrows.get(n.id) ?? []), { id: a.id, type: 'arrow' }]);
      }
    }

    for (const n of this.nodes) {
      const textId = rid();
      elements.push(
        base('rectangle', {
          id: n.id,
          x: n.x,
          y: n.y,
          width: n.w,
          height: n.h,
          backgroundColor: n.fill ?? COLORS.white,
          strokeColor: n.stroke ?? '#1e1e1e',
          strokeStyle: n.dashed ? 'dashed' : 'solid',
          roundness: { type: 3 },
          boundElements: [{ id: textId, type: 'text' }, ...(boundArrows.get(n.id) ?? [])],
        }),
      );
      const lines = n.text.split('\n').length;
      const fs = n.fontSize ?? 16;
      elements.push(
        textEl(
          textId,
          n.x + 8,
          n.y + n.h / 2 - (lines * fs * 1.25) / 2,
          n.w - 16,
          lines * fs * 1.25,
          n.text,
          {
            fontSize: fs,
            textAlign: n.align ?? 'center',
            verticalAlign: n.align === 'left' ? 'top' : 'middle',
            containerId: n.id,
            strokeColor: n.textColor,
          },
        ),
      );
    }

    for (const a of this.arrows) {
      const pts = this.arrowPoints(a);
      const [x0, y0] = pts[0];
      const rel = pts.map(([x, y]) => [x - x0, y - y0]);
      const xs = rel.map((p) => p[0]);
      const ys = rel.map((p) => p[1]);
      const labelId = a.label ? rid() : null;
      elements.push(
        base('arrow', {
          id: a.id,
          x: x0,
          y: y0,
          width: Math.max(...xs) - Math.min(...xs),
          height: Math.max(...ys) - Math.min(...ys),
          points: rel,
          strokeStyle: a.dashed ? 'dashed' : 'solid',
          roundness: a.via ? { type: 2 } : null,
          startBinding: { elementId: a.from.id, focus: 0, gap: 4 },
          endBinding: { elementId: a.to.id, focus: 0, gap: 4 },
          startArrowhead: null,
          endArrowhead: 'arrow',
          lastCommittedPoint: null,
          boundElements: labelId ? [{ id: labelId, type: 'text' }] : [],
          elbowed: false,
        }),
      );
      if (labelId) {
        const [mx, my] = this.labelPosition(pts, a.labelOffset);
        const lines = a.label.split('\n').length;
        elements.push(
          textEl(labelId, mx - 80, my - (lines * 14 * 1.25) / 2, 160, lines * 14 * 1.25, a.label, {
            fontSize: 14,
            containerId: a.id,
          }),
        );
      }
    }

    for (const t of this.texts) {
      const lines = t.text.split('\n');
      const width = Math.max(...lines.map((l) => l.length)) * t.fontSize * 0.55;
      elements.push(
        textEl(t.id, t.x, t.y, width, lines.length * t.fontSize * 1.25, t.text, {
          fontSize: t.fontSize,
          textAlign: 'left',
          verticalAlign: 'top',
          strokeColor: t.color,
        }),
      );
    }

    return {
      type: 'excalidraw',
      version: 2,
      source: 'https://excalidraw.com',
      elements,
      appState: { gridSize: 20, viewBackgroundColor: '#ffffff' },
      files: {},
    };
  }

  labelPosition(pts, offset = [0, 0]) {
    const [x1, y1] = pts[Math.floor((pts.length - 1) / 2)];
    const [x2, y2] = pts[Math.floor(pts.length / 2)];
    return [(x1 + x2) / 2 + offset[0], (y1 + y2) / 2 + offset[1]];
  }

  // ---------- SVG ----------
  toSvg() {
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const out = [];
    out.push(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.width} ${this.height}" width="${this.width}" height="${this.height}" font-family="'Segoe UI', Arial, sans-serif">`,
      `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#343a40"/></marker></defs>`,
      `<rect width="100%" height="100%" fill="#ffffff"/>`,
    );
    for (const n of this.nodes) {
      out.push(
        `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="10" fill="${n.fill ?? COLORS.white}" stroke="${n.stroke ?? '#343a40'}" stroke-width="1.5"${n.dashed ? ' stroke-dasharray="8 6"' : ''}/>`,
      );
      const lines = n.text.split('\n');
      const fs = n.fontSize ?? 16;
      const lh = fs * 1.3;
      const left = n.align === 'left';
      const startY = left
        ? n.y + 14 + fs
        : n.y + n.h / 2 - ((lines.length - 1) * lh) / 2 + fs * 0.35;
      const x = left ? n.x + 14 : n.x + n.w / 2;
      out.push(
        `<text x="${x}" y="${startY}" font-size="${fs}" text-anchor="${left ? 'start' : 'middle'}" fill="${n.textColor ?? '#212529'}">` +
          lines
            .map(
              (l, i) =>
                `<tspan x="${x}" dy="${i === 0 ? 0 : lh}"${(n.bold && i === 0) || l.startsWith('«') ? ' font-weight="600"' : ''}>${esc(l)}</tspan>`,
            )
            .join('') +
          `</text>`,
      );
    }
    for (const a of this.arrows) {
      const pts = this.arrowPoints(a);
      out.push(
        `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#343a40" stroke-width="1.6"${a.dashed ? ' stroke-dasharray="7 5"' : ''} marker-end="url(#ah)"/>`,
      );
      if (a.label) {
        const [mx, my] = this.labelPosition(pts, a.labelOffset);
        const lines = a.label.split('\n');
        const w = Math.max(...lines.map((l) => l.length)) * 7.2 + 12;
        const h = lines.length * 17 + 6;
        out.push(
          `<rect x="${mx - w / 2}" y="${my - h / 2}" width="${w}" height="${h}" rx="4" fill="#ffffff" opacity="0.92"/>`,
          `<text x="${mx}" y="${my - ((lines.length - 1) * 17) / 2 + 5}" font-size="13" text-anchor="middle" fill="#495057">` +
            lines
              .map((l, i) => `<tspan x="${mx}" dy="${i === 0 ? 0 : 17}">${esc(l)}</tspan>`)
              .join('') +
            `</text>`,
        );
      }
    }
    for (const t of this.texts) {
      const lines = t.text.split('\n');
      out.push(
        `<text x="${t.x}" y="${t.y + t.fontSize}" font-size="${t.fontSize}" fill="${t.color ?? '#212529'}"${t.bold ? ' font-weight="700"' : ''}>` +
          lines
            .map(
              (l, i) =>
                `<tspan x="${t.x}" dy="${i === 0 ? 0 : t.fontSize * 1.3}">${esc(l)}</tspan>`,
            )
            .join('') +
          `</text>`,
      );
    }
    out.push('</svg>');
    return out.join('\n');
  }
}

/** Event storming legend at (x, y). */
export function legend(d, x, y) {
  const items = [
    ['actor', 'Ator'],
    ['command', 'Comando'],
    ['aggregate', 'Agregado'],
    ['event', 'Evento de domínio'],
    ['policy', 'Política / regra'],
    ['readmodel', 'Read model'],
    ['hotspot', 'Hotspot / risco'],
  ];
  items.forEach(([kind, label], i) => {
    d.box(x + i * 150, y, 140, 34, label, { fill: COLORS[kind], fontSize: 13 });
  });
}
