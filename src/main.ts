import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

import { captureInvitation } from './app/core/services/invitation.service';

captureInvitation();
bootstrapApplication(App, appConfig).catch((err) => console.error(err));

// A small hello for anyone who opens the developer tools.
console.info(
  '%c✈ Sky to Stay %c From runway to resort.\n\n' +
    '%cHello, curious type. Built by Jay Gohel for Monster Reservations Group.\n' +
    'Flight details travel through an authenticated Firebase proxy; no API secrets live in this bundle.',
  'background:#34762f;color:#fff;font:700 13px Montserrat,system-ui,sans-serif;padding:4px 8px;border-radius:6px 0 0 6px',
  'background:#f9c54b;color:#183d1c;font:700 13px Montserrat,system-ui,sans-serif;padding:4px 8px;border-radius:0 6px 6px 0',
  'color:#4b5550;font:13px Lato,system-ui,sans-serif;line-height:1.5',
);
