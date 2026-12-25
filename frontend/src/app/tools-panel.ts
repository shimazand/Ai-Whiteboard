import { Component, signal, inject, input, computed } from '@angular/core';
import { Collaboration } from './services/collaboration';
import { exportBoard } from './export';

@Component({
  selector: 'app-tools',
  template: ` <button (click)="open.set(!open())">Tools & sharing</button>
    @if (open()) {
      <aside>
        <button style="float:right" (click)="open.set(false)">Close</button>
        <h3>Export board</h3>
        @for (f of ['svg', 'png', 'pdf']; track f) {
          <button (click)="download(f)">{{ f === 'pdf' ? 'Print / PDF' : f.toUpperCase() }}</button>
        }
        @if (service.role === 'owner') {
          <h3>Share for 7 days</h3>
          <select #role>
            <option>viewer</option>
            <option>commenter</option>
            <option>editor</option>
          </select>
          <button (click)="invite(role.value)">Create link</button>
          @if (link()) {
            <input readonly [value]="link()" (click)="$any($event.target).select()" />
          }
        }
        @if (service.editable) {
          <h3>Templates</h3>
          <button (click)="template(['Went well', 'Could improve', 'Next steps'])">Retro</button>
          <button (click)="template(['To do', 'In progress', 'Done'])">Kanban</button>
          <h3>AI facilitator</h3>
          <p>Selected notes or board text will be sent to the configured AI provider.</p>
          <textarea #prompt placeholder="Describe your diagram"></textarea>
          <button [disabled]="busy()" (click)="run('diagram', prompt.value)">Create diagram</button>
          <button [disabled]="busy()" (click)="run('summary')">Summarise board</button>
          <details>
            <summary>Select sticky notes</summary>
            @for (n of stickies(); track n.id) {
              <label
                ><input
                  type="checkbox"
                  [checked]="ids.has(n.id)"
                  (change)="ids.has(n.id) ? ids.delete(n.id) : ids.add(n.id)"
                />{{ n.text || 'Untitled' }}</label
              >
            }
          </details>
          <button [disabled]="busy() || !ids.size" (click)="run('cluster')">
            Cluster selected
          </button>
        }
        <p role="status">{{ status() }}</p>
      </aside>
    }`,
  styles: `
    aside {
      position: fixed;
      left: 18px;
      top: 80px;
      width: min(320px, 80vw);
      background: white;
      padding: 18px;
      border-radius: 12px;
      box-shadow: 0 8px 42px #12214626;
      z-index: 1200;
      max-height: 75vh;
      overflow: auto;
    }
    button,
    input,
    select,
    textarea {
      padding: 9px;
      border: 1px solid #ccd4ea;
      border-radius: 8px;
      background: white;
      margin: 3px;
      cursor: pointer;
    }
    textarea,
    input[readonly] {
      width: 90%;
    }
    label {
      display: block;
      overflow-wrap: anywhere;
    }
    p {
      font-size: 14px;
      line-height: 1.5;
    }
  `,
})
export class ToolsPanel {
  service = inject(Collaboration);
  x = input(0);
  y = input(0);
  open = signal(false);
  busy = signal(false);
  status = signal('');
  link = signal('');
  ids = new Set<string>();
  stickies = computed(() => this.service.notes().filter((n) => n.type === 'sticky'));
  template(labels: string[]) {
    this.service.layout(
      { groups: labels.map((label) => ({ label, ids: [] })) },
      this.x(),
      this.y(),
    );
    this.open.set(false);
  }
  async download(format: string) {
    try {
      await exportBoard(this.service.notes(), format);
    } catch {
      this.status.set('Check that the board has objects and popups are allowed.');
    }
  }
  async invite(role: string) {
    try {
      const { code } = await this.service.api('invite', { role });
      this.link.set(location.origin + '/?join=' + code);
    } catch {
      this.status.set('Cannot create link.');
    }
  }
  async run(kind: string, prompt?: string) {
    this.busy.set(true);
    this.status.set('Submitting...');
    try {
      const { id } = await this.service.api('ai', { kind, prompt, ids: [...this.ids] });
      for (let i = 0; i < 180; i++) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        const job = await this.service.api('ai/' + id);
        this.status.set(job.status);
        if (job.status === 'failed') throw Error();
        if (job.status === 'completed') {
          const result = typeof job.result === 'string' ? JSON.parse(job.result) : job.result;
          this.service.layout(result, this.x(), this.y());
          this.status.set('Added to board. Use Undo to reverse.');
          return;
        }
      }
      this.status.set('Timed out waiting for worker.');
    } catch {
      this.status.set('Job failed. Check input, connection and provider configuration.');
    } finally {
      this.busy.set(false);
    }
  }
}
