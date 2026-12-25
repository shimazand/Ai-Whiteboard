import { applyLayout, Layout } from '../layout';
import { base, board, claims, request, socket, token } from '../session';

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

  sourceId?: string;
  targetId?: string;
}

export interface BoardVersion {
  id: string;
  label: string;
  created_at: string;
}

export interface RemoteUser {
  clientId: number;
  name: string;
  color: string;
  cursor: {
    x: number;
    y: number;
  } | null;
}

@Injectable({
  providedIn: 'root',
})
export class Collaboration {
  private params = new URLSearchParams(window.location.search);

  private boardId = board;
  private token = token;
  role = claims(token).role;
  editable = ['owner', 'editor'].includes(this.role);
  api(path: string, body?: object, method?: string) {
    return request('boards/' + encodeURIComponent(board) + '/' + path, token, body, method);
  }

  private doc = new Y.Doc();

  private objects = this.doc.getMap<Y.Map<any>>('objects');

  private undoManager = new Y.UndoManager(this.objects);

  remoteUsers = signal<RemoteUser[]>([]);

  private userName =
    claims(token).name ?? this.params.get('name') ?? `User-${Math.floor(Math.random() * 1000)}`;

  private userColor =
    '#' +
    Math.floor(Math.random() * 16777216)
      .toString(16)
      .padStart(6, '0');

  private lastCursorUpdate = 0;

  private provider: HocuspocusProvider;

  private persistence = new IndexeddbPersistence(
    'mirro-' + claims(token).sub + '-' + this.boardId,
    this.doc,
  );

  status = signal('connecting');

  notes = signal<BoardObject[]>([]);

  constructor() {
    const cache = new Map<string, BoardObject>();
    this.objects.observeDeep((events) => {
      const changed = new Set<string>();
      for (const event of events) {
        if (event.path.length) changed.add(String(event.path[0]));
        else event.changes.keys.forEach((_, key) => changed.add(key));
      }
      for (const id of changed) {
        const obj = this.objects.get(id);
        if (obj instanceof Y.Map) cache.set(id, obj.toJSON() as BoardObject);
        else cache.delete(id);
      }
      this.notes.set([...cache.values()]);
    });

    this.provider = new HocuspocusProvider({
      url: socket,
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
      },
    });

    const awareness = this.provider.awareness;

    if (awareness) {
      awareness.setLocalStateField('user', {
        name: this.userName,
        color: this.userColor,
      });

      awareness.on('change', () => {
        this.refreshRemoteUsers();
      });

      this.refreshRemoteUsers();
    }
  }

  private refreshRemoteUsers() {
    const awareness = this.provider.awareness;

    if (!awareness) return;

    const users: RemoteUser[] = [];

    awareness.getStates().forEach((state, clientId) => {
      if (clientId === awareness.clientID) return;

      if (!state['user']) return;

      users.push({
        clientId: clientId,
        name: state['user'].name,
        color: state['user'].color,
        cursor: state['cursor'] ?? null,
      });
    });

    this.remoteUsers.set(users);
  } // refreshRemoteUsers ends here

  addObject(type: string) {
    if (!this.editable) return;

    const id = crypto.randomUUID();

    const obj = new Y.Map<any>();

    obj.set('id', id);
    obj.set('type', type);

    obj.set('text', new Y.Text(type === 'sticky' ? 'New note' : ''));

    obj.set('x', 100 + Math.random() * 300);
    obj.set('y', 100 + Math.random() * 200);
    obj.set('w', 180);
    obj.set('h', 130);

    obj.set('color', type === 'sticky' ? '#fef08a' : '#dbeafe');

    this.undoManager.stopCapturing();

    this.objects.set(id, obj);

    this.undoManager.stopCapturing();
  }

  addConnector(sourceId: string, targetId: string) {
    if (!this.editable) return;

    if (sourceId === targetId) return;

    const source = this.objects.get(sourceId);
    const target = this.objects.get(targetId);

    if (!source || !target) return;

    if (source.get('type') === 'connector' || target.get('type') === 'connector') {
      return;
    }

    const id = crypto.randomUUID();

    const connector = new Y.Map<any>();

    connector.set('id', id);
    connector.set('type', 'connector');

    connector.set('sourceId', sourceId);
    connector.set('targetId', targetId);

    connector.set('x', 0);
    connector.set('y', 0);
    connector.set('w', 1);
    connector.set('h', 1);

    connector.set('text', new Y.Text(''));
    connector.set('color', '#64748b');

    this.undoManager.stopCapturing();

    this.objects.set(id, connector);

    this.undoManager.stopCapturing();
  }

  updateObject(id: string, changes: Partial<BoardObject>) {
    if (!this.editable) return;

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

            while (start < old.length && start < next.length && old[start] === next[start]) {
              start++;
            }

            let end = 0;

            while (
              end < old.length - start &&
              end < next.length - start &&
              old[old.length - 1 - end] === next[next.length - 1 - end]
            ) {
              end++;
            }

            const count = old.length - start - end;

            if (count > 0) {
              existing.delete(start, count);
            }

            const inserted = next.slice(start, next.length - end);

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
    if (!this.editable) return;

    this.undoManager.stopCapturing();

    this.doc.transact(() => {
      this.objects.forEach((obj, key) => {
        if (obj.get('type') === 'connector') {
          if (obj.get('sourceId') === id || obj.get('targetId') === id) {
            this.objects.delete(key);
          }
        }
      });

      this.objects.delete(id);
    });

    this.undoManager.stopCapturing();
  }

  layout(result: Layout, x: number, y: number) {
    if (this.editable) applyLayout(this.objects, this.undoManager, result, x, y);
  }

  finishAction() {
    this.undoManager.stopCapturing();
  }

  undo() {
    if (!this.editable) return;
    this.undoManager.undo();
  }

  redo() {
    if (!this.editable) return;
    this.undoManager.redo();
  }
  versions = signal<BoardVersion[]>([]);

  private get versionUrl() {
    return `${base}/api/boards/${this.boardId}/versions`;
  }

  private get apiHeaders() {
    return {
      Authorization: `Bearer ${this.token}`,
      'Content-Type': 'application/json',
    };
  }

  async loadVersions() {
    const response = await fetch(this.versionUrl, {
      headers: this.apiHeaders,
    });

    if (!response.ok) throw new Error('Unable to load versions');

    this.versions.set(await response.json());
  }

  async createVersion(label: string) {
    const response = await fetch(this.versionUrl, {
      method: 'POST',
      headers: this.apiHeaders,
      body: JSON.stringify({ label }),
    });

    if (!response.ok) throw new Error('Unable to save version');

    await this.loadVersions();
  }

  updateCursor(x: number, y: number) {
    const now = Date.now();

    if (now - this.lastCursorUpdate < 50) return;

    this.lastCursorUpdate = now;

    this.provider.awareness?.setLocalStateField('cursor', { x, y });
  }

  clearCursor() {
    this.provider.awareness?.setLocalStateField('cursor', null);

    this.lastCursorUpdate = 0;
  }

  async restoreVersion(id: string) {
    const response = await fetch(`${this.versionUrl}/${id}/restore`, {
      method: 'POST',
      headers: this.apiHeaders,
    });

    if (!response.ok) throw new Error('Unable to restore version');
  }
}
