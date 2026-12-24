
import { Component, inject } from '@angular/core';
import { Collaboration } from './services/collaboration';

@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {

  collaboration = inject(Collaboration);

}
