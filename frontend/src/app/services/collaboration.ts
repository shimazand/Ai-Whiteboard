
import { Injectable, signal } from '@angular/core';
import * as Y from 'yjs';
import { HocuspocusProvider } from '@hocuspocus/provider';
import { IndexeddbPersistence } from 'y-indexeddb';

export interface BoardObject {
  id: string;
  type: string;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

@Injectable({
  providedIn: 'root'
})
export class Collaboration {
  private params =
    new URLSearchParams(window.location.search);

  private boardId =
    this.params.get('board') ?? 'board-1';

  private token =
    this.params.get('token') ?? '';

  private doc = new Y.Doc();

  private objects =
    this.doc.getMap<Y.Map<any>>('objects');

  private undoManager =
    new Y.UndoManager(this.objects);

  private provider: HocuspocusProvider;

  private persistence =
    new IndexeddbPersistence(
      'mirro-' + this.boardId,
      this.doc
    );

  status = signal('connecting');

  notes = signal<BoardObject[]>([]);

  constructor() {

    this.objects.observeDeep(() => {
      this.notes.set(
        Array.from(this.objects.values())
          .map(obj => obj.toJSON() as BoardObject)
      );
    });

    this.provider = new HocuspocusProvider({
      url: 'ws://localhost:1234',
      name: this.boardId,
      document: this.doc,
      token: this.token,

      onStatus: ({ status }) => {
        this.status.set(status);
      },

      onSynced: () => {
        console.log('Document synchronized');
      },

      onAuthenticationFailed: ({ reason }) => {
        console.error('Authentication failed:', reason);
        this.status.set('unauthorized');
      }
    });

    this.doc.on('update', (update: Uint8Array) => {
      console.log('Binary update:', update);
    });
  }

  addObject(type: string) {

    const id = crypto.randomUUID();

    const obj = new Y.Map<any>();

    obj.set('id', id);
    obj.set('type', type);

    obj.set('text',
      new Y.Text(type === 'sticky' ? 'New note' : '')
    );

    obj.set('x', 100 + Math.random() * 300);
    obj.set('y', 100 + Math.random() * 200);
    obj.set('w', 180);
    obj.set('h', 130);

    obj.set('color',
      type === 'sticky' ? '#fef08a' : '#dbeafe'
    );

    this.undoManager.stopCapturing();

    this.objects.set(id, obj);

    this.undoManager.stopCapturing();
  }

  updateObject(
    id: string,
    changes: Partial<BoardObject>
  ) {

    const obj = this.objects.get(id);

    if (!obj) return;

    this.doc.transact(() => {

      Object.entries(changes).forEach(([key, value]) => {

        if (key === 'id') return;

        if (key === 'text') {

          const existing = obj.get('text');
          const next = String(value);

          if (existing instanceof Y.Text) {

            const old = existing.toString();

            let start = 0;

            while (
              start < old.length &&
              start < next.length &&
              old[start] === next[start]
            ) {
              start++;
            }

            let end = 0;

            while (
              end < old.length - start &&
              end < next.length - start &&
              old[old.length - 1 - end] ===
              next[next.length - 1 - end]
            ) {
              end++;
            }

            const count = old.length - start - end;

            if (count > 0) {
              existing.delete(start, count);
            }

            const inserted =
              next.slice(start, next.length - end);

            if (inserted.length > 0) {
              existing.insert(start, inserted);
            }

          } else {
            obj.set('text', new Y.Text(next));
          }

        } else {
          obj.set(key, value);
        }

      });

    });
  }

  deleteObject(id: string) {
    this.undoManager.stopCapturing();
    this.objects.delete(id);
    this.undoManager.stopCapturing();
  }

  finishAction() {
    this.undoManager.stopCapturing();
  }

  undo() {
    this.undoManager.undo();
  }

  redo() {
    this.undoManager.redo();
  }
}
