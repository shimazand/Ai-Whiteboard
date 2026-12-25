
import { Component, inject, signal } from '@angular/core';
import {
  Collaboration,
  BoardObject
} from './services/collaboration';

@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {

  collaboration = inject(Collaboration);

  selected = signal<string | null>(null);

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

  startDrag(
    event: PointerEvent,
    obj: BoardObject,
    mode: 'move' | 'resize' = 'move'
  ) {

    event.stopPropagation();

    this.selected.set(obj.id);

    this.collaboration.finishAction();

    this.drag = {
      id: obj.id,
      startX: event.clientX,
      startY: event.clientY,
      x: obj.x,
      y: obj.y,
      w: obj.w,
      h: obj.h,
      mode
    };

    (event.currentTarget as HTMLElement)
      .setPointerCapture(event.pointerId);
  }

  startPan(event: PointerEvent) {

    this.selected.set(null);

    this.pan = {
      x: this.panX(),
      y: this.panY(),
      startX: event.clientX,
      startY: event.clientY
    };

    (event.currentTarget as HTMLElement)
      .setPointerCapture(event.pointerId);
  }

  move(event: PointerEvent) {

    if (this.pan) {

      this.panX.set(
        this.pan.x + event.clientX - this.pan.startX
      );

      this.panY.set(
        this.pan.y + event.clientY - this.pan.startY
      );

      return;
    }

    if (!this.drag) return;

    const dx =
      (event.clientX - this.drag.startX) / this.zoom();

    const dy =
      (event.clientY - this.drag.startY) / this.zoom();

    if (this.drag.mode === 'move') {

      this.collaboration.updateObject(this.drag.id, {
        x: this.drag.x + dx,
        y: this.drag.y + dy
      });

    } else {

      this.collaboration.updateObject(this.drag.id, {
        w: Math.max(80, this.drag.w + dx),
        h: Math.max(60, this.drag.h + dy)
      });

    }
  }

  stopDrag() {

    this.drag = null;
    this.pan = null;

    this.collaboration.finishAction();
  }

  editText(event: Event, id: string) {

    const value =
      (event.target as HTMLTextAreaElement).value;

    this.collaboration.updateObject(id, {
      text: value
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

    this.zoom.update(z =>
      Math.max(0.25, Math.min(3, z + amount))
    );
  }

  showHistory = signal(false);

  async toggleHistory() {

    this.showHistory.update(value => !value);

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

    const x =
      (event.clientX - rect.left - this.panX())
      / this.zoom();

    const y =
      (event.clientY - rect.top - this.panY())
      / this.zoom();

    this.collaboration.updateCursor(x, y);
  }
}
