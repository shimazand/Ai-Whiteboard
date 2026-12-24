
import { Injectable, signal } from '@angular/core';
import * as Y from 'yjs';
import { HocuspocusProvider } from '@hocuspocus/provider';

@Injectable({
  providedIn: 'root'
})
export class Collaboration {

  private doc = new Y.Doc();

  private provider: HocuspocusProvider;

  status = signal('connecting');

  constructor() {

    this.provider = new HocuspocusProvider({
      url: 'ws://localhost:1234',
      name: 'board-1',
      document: this.doc,

      onStatus: ({ status }) => {
        console.log('Connection status:', status);
        this.status.set(status);
      },

      onSynced: () => {
        console.log('Document synchronized');
      }
    });

  }
}
