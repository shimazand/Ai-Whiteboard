import { Component, inject, input, output, signal, DestroyRef } from '@angular/core';
import { Collaboration } from './services/collaboration';

interface Message {
  id: string;
  object_id: string;
  body: string;
  user_name: string;
  parent_id: string | null;
  resolved: boolean;
  seen: boolean;
}

@Component({
  selector: 'app-discussions',
  template: ` <button (click)="open.set(!open()); refresh()">Comments · {{ unread() }}</button>
    @if (open()) {
      <aside>
        <button style="float:right" (click)="open.set(false)">Close</button>
        <h3>Discussions</h3>
        @for (item of inbox(); track item.id) {
          @if (!item.seen) {
            <button
              (click)="
                focus.emit(item.object_id); send('notifications/' + item.id + '/read', {}, 'PATCH')
              "
            >
              {{ item.user_name }} · {{ item.body }}
            </button>
          }
        }
        @if (!selected()) {
          <p>Select an object to comment or browse all threads below.</p>
        }
        @if (selected() && service.role !== 'viewer') {
          <p>Mention {{ handles() }}</p>
          <textarea #draft placeholder="Start a thread" maxlength="5000"></textarea>
          <button (click)="post(draft, selected()!)">Post comment</button>
        }
        <p role="alert">{{ error() }}</p>
        @for (m of messages(); track m.id) {
          @if (!m.parent_id && (!selected() || selected() === m.object_id)) {
            <article>
              <button (click)="focus.emit(m.object_id)">Locate</button>
              <strong>{{ m.user_name }}</strong> {{ m.resolved ? ' · Resolved' : '' }}
              <p>{{ m.body }}</p>
              @for (r of messages(); track r.id) {
                @if (r.parent_id === m.id) {
                  <blockquote>
                    <b>{{ r.user_name }}</b> {{ r.body }}
                  </blockquote>
                }
              }
              @if (service.editable) {
                <button (click)="send('comments/' + m.id + '/resolve', {}, 'PATCH')">
                  {{ m.resolved ? 'Reopen' : 'Resolve' }}
                </button>
              }
              @if (!m.resolved && service.role !== 'viewer') {
                <textarea #reply placeholder="Reply" maxlength="5000"></textarea>
                <button (click)="post(reply, m.object_id, m.id)">Reply</button>
              }
            </article>
          }
        }
      </aside>
    }`,
  styles: `
    aside {
      position: fixed;
      right: 14px;
      top: 80px;
      z-index: 1100;
      background: white;
      width: min(315px, 80vw);
      max-height: 73vh;
      overflow: auto;
      padding: 18px;
      border-radius: 14px;
      box-shadow: 0 8px 42px #12214626;
      overflow-wrap: anywhere;
    }
    button,
    textarea {
      border: 1px solid #d6dbec;
      background: white;
      border-radius: 7px;
      padding: 9px;
      cursor: pointer;
      color: #263881;
    }
    textarea {
      display: block;
      width: 100%;
      box-sizing: border-box;
      margin: 8px 0;
      cursor: text;
    }
    article {
      border-top: 1px solid #ddd;
      padding: 14px 0;
    }
    blockquote {
      margin: 10px;
      padding-left: 10px;
      border-left: 3px solid #ccd4ff;
    }
  `,
})
export class Discussions {
  service = inject(Collaboration);
  selected = input<string | null>(null);
  focus = output<string>();
  messages = signal<Message[]>([]);
  inbox = signal<Message[]>([]);
  unread = signal(0);
  open = signal(false);
  handles = signal('');
  error = signal('');
  constructor() {
    this.refresh();
    const timer = setInterval(() => this.refresh(), 4000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
  async refresh() {
    try {
      const data = await this.service.api('notifications');
      this.inbox.set(data.items);
      this.unread.set(data.unread);
      if (this.open()) {
        this.messages.set(await this.service.api('comments'));
        this.handles.set(
          (await this.service.api('members'))
            .map((m: { handle: string }) => '@' + m.handle)
            .join(', '),
        );
      }
    } catch {
      this.error.set('Could not refresh discussions. Check your connection.');
    }
  }
  async send(path: string, data: object, method = 'POST') {
    try {
      await this.service.api(path, data, method);
      this.error.set('');
      await this.refresh();
      return true;
    } catch {
      this.error.set('Check the object, thread and mentioned usernames.');
      return false;
    }
  }
  async post(field: HTMLTextAreaElement, object_id: string, parent_id?: string) {
    if (
      field.value.trim() &&
      (await this.send('comments', { object_id, parent_id, body: field.value }))
    )
      field.value = '';
  }
}
