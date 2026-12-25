import * as Y from 'yjs';

export interface Layout {
  nodes?: string[];
  edges?: number[][];
  groups?: { label: string; ids: string[] }[];
  summary?: string;
  actions?: string[];
}

export function applyLayout(
  objects: Y.Map<Y.Map<any>>,
  manager: Y.UndoManager,
  result: Layout,
  x: number,
  y: number,
) {
  const colors = ['#fef08a', '#a7f3d0', '#bfdbfe', '#fbcfe8'];
  function create(
    type: string,
    label: string,
    left: number,
    top: number,
    extra: Record<string, unknown> = {},
  ) {
    const id = crypto.randomUUID();
    const obj = new Y.Map();
    const fields = {
      id,
      type,
      x: left,
      y: top,
      w: 190,
      h: 115,
      color: '#dbeafe',
      text: new Y.Text(label),
      ...extra,
    };
    for (const [key, value] of Object.entries(fields)) obj.set(key, value);
    objects.set(id, obj);
    return id;
  }
  manager.stopCapturing();
  objects.doc!.transact(() => {
    if (result.nodes) {
      const ids = result.nodes.map((label, i) =>
        create('rect', label, x + (i % 4) * 255, y + Math.floor(i / 4) * 185),
      );
      result.edges?.forEach(([a, b]) =>
        create('connector', '', 0, 0, { sourceId: ids[a], targetId: ids[b], w: 1, h: 1 }),
      );
    }
    if (result.summary) {
      create('rect', result.summary, x, y, { w: 380, h: 300 });
      result.actions?.forEach((text, i) =>
        create('sticky', text, x + 420, y + 145 * i, { color: colors[i % 4] }),
      );
    }
    let left = x;
    result.groups?.forEach(({ label, ids }, i) => {
      const notes = ids.map((id) => objects.get(id)).filter((obj) => obj?.get('type') === 'sticky');
      const width = Math.max(200, ...notes.map((n) => Number(n!.get('w'))));
      create('rect', label, left, y, { w: width, h: 80, color: colors[i % 4] });
      let top = y + 100;
      if (!ids.length) create('sticky', '', left, top, { color: colors[i % 4] });
      for (const note of notes) {
        note!.set('x', left);
        note!.set('y', top);
        note!.set('color', colors[i % 4]);
        top += Number(note!.get('h')) + 20;
      }
      left += width + 40;
    });
  });
  manager.stopCapturing();
}
