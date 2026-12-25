import { Home, board, token } from './app/session';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(board && token ? App : Home, appConfig).catch((err) => console.error(err));
