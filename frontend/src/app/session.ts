import { Component, signal } from '@angular/core';

const params = new URLSearchParams(location.search);
export const board = params.get('board') ?? '';
const supplied = params.get('token');
if (supplied) {
  sessionStorage.setItem('board:' + board, supplied);
  params.delete('token');
  history.replaceState(null, '', '?' + params);
}
export const token = sessionStorage.getItem('board:' + board) ?? '';
const local = location.port === '4200';
export const base = local ? 'http://localhost:5000' : '';
export const socket = local
  ? 'ws://localhost:1234'
  : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/sync';
export function claims(jwt: string) {
  try {
    return JSON.parse(atob(jwt.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')));
  } catch {
    return {};
  }
}

export async function request(
  path: string,
  key: string,
  body?: unknown,
  method = body ? 'POST' : 'GET',
) {
  const response = await fetch(base + '/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw Error('Request failed (' + response.status + ')');
  if (response.status !== 204) return response.json();
}

@Component({
  selector: 'app-root',
  template: ` <main>
    <h1>Mirro</h1>
    @if (!account()) {
      <h2>Open your workspace</h2>
      <p>
        Use 3–32 lowercase letters, numbers or underscores and a password of at least 10 characters.
      </p>
      <input #handle placeholder="Username" autocomplete="username" />
      <input #password type="password" placeholder="Password" autocomplete="current-password" />
      <button (click)="auth('login', handle.value, password.value)">Sign in</button>
      <button (click)="auth('register', handle.value, password.value)">Register</button>
    } @else {
      <button (click)="logout()">Sign out</button>
      <h2>Workspaces</h2>
      <input #ws placeholder="Workspace name" /><button
        (click)="run('workspaces', { name: ws.value })"
      >
        Create workspace
      </button>
      @for (w of home().workspaces; track w.id) {
        <h3>{{ w.name }}</h3>
        <input #title placeholder="Board name" /><button
          (click)="run('workspaces/' + w.id + '/boards', { name: title.value })"
        >
          Create board
        </button>
      }
      <h2>Your boards</h2>
      @for (b of home().boards; track b.id) {
        <button (click)="run('boards/' + b.id + '/open', {})">{{ b.name }} · {{ b.role }}</button>
      }
    }
    <p role="alert">{{ error() }}</p>
  </main>`,
  styles: `
    :host {
      display: grid;
      place-items: center;
      background: #f1f5ff;
      min-height: 100vh;
      font: 16px system-ui;
      color: #192340;
    }
    main {
      background: white;
      padding: 36px;
      border-radius: 18px;
      max-width: 500px;
      box-shadow: 0 16px 60px #20307012;
    }
    h1 {
      color: #394ad7;
    }
    input,
    button {
      padding: 12px;
      border: 1px solid #d9dfef;
      border-radius: 8px;
      margin: 4px;
    }
    button {
      background: #384ad4;
      color: white;
      cursor: pointer;
    }
    p {
      line-height: 1.6;
    }
  `,
})
export class Home {
  account = signal(sessionStorage.getItem('account'));
  home = signal<{
    workspaces: { id: string; name: string }[];
    boards: { id: string; name: string; role: string }[];
  }>({ workspaces: [], boards: [] });
  error = signal('');
  constructor() {
    if (this.account()) this.load();
  }
  logout() {
    sessionStorage.clear();
    location.assign('/');
  }
  load() {
    const code = params.get('join');
    return code ? this.run('join/' + encodeURIComponent(code), {}) : this.run('workspaces');
  }
  async auth(action: string, handle: string, password: string) {
    try {
      const { token } = await request('auth/' + action, '', { handle, password });
      sessionStorage.setItem('account', token);
      this.account.set(token);
      await this.load();
    } catch {
      this.error.set('Check username and password, or try another username when registering.');
    }
  }
  async run(path: string, data?: object) {
    try {
      const result = await request(path, this.account()!, data);
      if (result.token) {
        sessionStorage.setItem('board:' + result.board, result.token);
        location.assign('/?board=' + result.board);
      } else if (data) await this.load();
      else this.home.set(result);
    } catch {
      this.error.set('Unable to open or save. Check your access or sign in again.');
    }
  }
}
