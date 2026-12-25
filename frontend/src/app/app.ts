import { Discussions } from './discussions';
import { ToolsPanel } from './tools-panel';
import { computed } from '@angular/core';

import { Component, inject, signal } from '@angular/core';
import { Collaboration, BoardObject } from './services/collaboration';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [Discussions, ToolsPanel],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  collaboration = inject(Collaboration);

  selected = signal<string | null>(null);
  connectorMode = signal(false);
  connectorSource = signal<string | null>(null);
  zoom = signal(1);

  panX = signal(0);
  panY = signal(0);

  private drag: {
    id: string;
    startX: number;
    startY: number;
    x: number;
    y: number;
    w: number;
    h: number;
    mode: 'move' | 'resize';
  } | null = null;

  private pan: {
    x: number;
    y: number;
    startX: number;
    startY: number;
  } | null = null;

  startDrag(event: PointerEvent, obj: BoardObject, mode: 'move' | 'resize' = 'move') {
    if (this.connectorMode()) {
      this.selectObject(event, obj.id);

      return;
    }
    event.stopPropagation();

    this.selected.set(obj.id);
    if (!this.collaboration.editable) return;

    this.collaboration.finishAction();

    this.drag = {
      id: obj.id,
      startX: event.clientX,
      startY: event.clientY,
      x: obj.x,
      y: obj.y,
      w: obj.w,
      h: obj.h,
      mode,
    };

    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  startPan(event: PointerEvent) {
    this.selected.set(null);

    this.pan = {
      x: this.panX(),
      y: this.panY(),
      startX: event.clientX,
      startY: event.clientY,
    };

    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  move(event: PointerEvent) {
    if (this.pan) {
      this.panX.set(this.pan.x + event.clientX - this.pan.startX);

      this.panY.set(this.pan.y + event.clientY - this.pan.startY);

      return;
    }

    if (!this.drag) return;

    const dx = (event.clientX - this.drag.startX) / this.zoom();

    const dy = (event.clientY - this.drag.startY) / this.zoom();

    if (this.drag.mode === 'move') {
      this.collaboration.updateObject(this.drag.id, {
        x: this.drag.x + dx,
        y: this.drag.y + dy,
      });
    } else {
      this.collaboration.updateObject(this.drag.id, {
        w: Math.max(80, this.drag.w + dx),
        h: Math.max(60, this.drag.h + dy),
      });
    }
  }

  stopDrag() {
    this.drag = null;
    this.pan = null;

    this.collaboration.finishAction();
  }

  editText(event: Event, id: string) {
    const value = (event.target as HTMLTextAreaElement).value;

    this.collaboration.updateObject(id, {
      text: value,
    });
  }

  deleteSelected() {
    const id = this.selected();

    if (id) {
      this.collaboration.deleteObject(id);
      this.selected.set(null);
    }
  }

  changeZoom(amount: number) {
    this.zoom.update((z) => Math.max(0.25, Math.min(3, z + amount)));
  }

  showHistory = signal(false);

  async toggleHistory() {
    this.showHistory.update((value) => !value);

    if (this.showHistory()) {
      await this.collaboration.loadVersions();
    }
  }

  async saveVersion() {
    const label = prompt('Enter version name');

    if (label?.trim()) {
      await this.collaboration.createVersion(label);
    }
  }

  async restoreVersion(id: string) {
    if (confirm('Restore this version?')) {
      await this.collaboration.restoreVersion(id);
    }
  }

  broadcastCursor(event: PointerEvent) {
    const board = event.currentTarget as HTMLElement;

    const rect = board.getBoundingClientRect();

    const x = (event.clientX - rect.left - this.panX()) / this.zoom();

    const y = (event.clientY - rect.top - this.panY()) / this.zoom();

    this.collaboration.updateCursor(x, y);
  }

  toggleConnectorMode() {
    this.connectorMode.update((value) => !value);

    this.connectorSource.set(null);
  }

  selectObject(event: PointerEvent, id: string) {
    event.stopPropagation();

    if (!this.connectorMode()) {
      this.selected.set(id);
      return;
    }

    const source = this.connectorSource();

    if (!source) {
      this.connectorSource.set(id);

      return;
    }

    if (source === id) return;

    this.collaboration.addConnector(source, id);

    this.connectorSource.set(null);

    this.connectorMode.set(false);
  }

  index = computed(() => new Map(this.collaboration.notes().map((o) => [o.id, o])));
  locate(id: string) {
    const obj = this.index().get(id);
    if (!obj) return;
    this.selected.set(id);
    this.panX.set(innerWidth / 3 - (obj.x + obj.w / 2) * this.zoom());
    this.panY.set(innerHeight / 3 - (obj.y + obj.h / 2) * this.zoom());
  }

  getConnectorLine(connector: BoardObject) {
    const source = this.index().get(connector.sourceId ?? '');
    const target = this.index().get(connector.targetId ?? '');
    if (!source || !target) return null;

    const sx = source.x + source.w / 2;
    const sy = source.y + source.h / 2;

    const tx = target.x + target.w / 2;
    const ty = target.y + target.h / 2;

    const dx = tx - sx;
    const dy = ty - sy;

    if (dx === 0 && dy === 0) return null;

    const sourceScale = Math.min(source.w / 2 / Math.abs(dx), source.h / 2 / Math.abs(dy));

    const targetScale = Math.min(target.w / 2 / Math.abs(dx), target.h / 2 / Math.abs(dy));

    return {
      x1: sx + dx * sourceScale,
      y1: sy + dy * sourceScale,
      x2: tx - dx * targetScale,
      y2: ty - dy * targetScale,
    };
  }
}
