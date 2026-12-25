import * as Y from 'yjs';
import { applyLayout } from '../layout';

it('creates editable diagram objects with one separate undo entry', () => {
  const doc = new Y.Doc();
  const objects = doc.getMap<Y.Map<any>>('objects');
  const manager = new Y.UndoManager(objects);
  applyLayout(objects, manager, {nodes:['Client','Server'], edges:[[0,1]]}, 0, 0);
  expect(objects.size).toBe(3);
  const text = [...objects.values()][0].get('text') as Y.Text;
  text.insert(0,'Web ');
  expect(text.toString()).toBe('Web Client');
  manager.undo();
  expect(text.toString()).toBe('Client');
  manager.undo();
  expect(objects.size).toBe(0);
  manager.redo();
  expect(objects.size).toBe(3);
  doc.destroy();
});

it('undoes cluster movement without removing original sticky notes', () => {
  const doc = new Y.Doc();
  const objects = doc.getMap<Y.Map<any>>('objects');
  const note = new Y.Map<any>();
  objects.set('a',note);
  note.set('type','sticky');
  note.set('x',17);
  note.set('w',180);
  note.set('h',130);
  const manager = new Y.UndoManager(objects);
  applyLayout(objects,manager,{groups:[{label:'Theme',ids:['a']}]},100,100);
  expect(note.get('x')).toBe(100);
  manager.undo();
  expect(note.get('x')).toBe(17);
  expect(objects.size).toBe(1);
  doc.destroy();
});
