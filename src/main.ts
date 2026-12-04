import {enableProdMode, importProvidersFrom, inject, Injector, provideAppInitializer, provideZoneChangeDetection} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import {provideHttpClient} from '@angular/common/http';
import {provideRouter} from '@angular/router';
import {provideServiceWorker} from '@angular/service-worker';
import {NgbInputDatepickerConfig, NgbModule, NgbPopoverConfig, NgbTooltipConfig} from '@ng-bootstrap/ng-bootstrap';
import {NgSelectConfig} from '@ng-select/ng-select';
import {provideCharts, withDefaultRegisterables} from 'ng2-charts';
import AnnotationPlugin from 'chartjs-plugin-annotation';
import {AppComponent} from './app/main-layout/app/app.component';
import {PegasusConfigService} from './app/services/shared/pegasus-config.service';
import {LoginService} from './app/services/apiservice/login.service';
import {routes} from './app/routing.module';
import {environment} from './environments/environment';
import {
  CellStyleModule,
  ClientSideRowModelApiModule,
  ClientSideRowModelModule,
  ColumnApiModule,
  ColumnAutoSizeModule,
  ModuleRegistry,
  PaginationModule,
  RenderApiModule,
  RowAutoHeightModule,
  RowSelectionModule,
  RowStyleModule,
  TextFilterModule,
} from 'ag-grid-community';

/*
import {LicenseManager} from 'ag-grid-enterprise';
import {aggridLicense} from '../licenses';

LicenseManager.setLicenseKey(aggridLicense);
*/


if (environment.production) {
  enableProdMode();
}

ModuleRegistry.registerModules([
  CellStyleModule,
  ClientSideRowModelApiModule,
  ClientSideRowModelModule,
  ColumnApiModule,          // kolomindeling van de grids: lezen, bewaren en terugzetten (datatable.component.ts)
  ColumnAutoSizeModule,
  PaginationModule,
  RenderApiModule,
  RowAutoHeightModule,
  RowSelectionModule,
  RowStyleModule,
  TextFilterModule,
]);

bootstrapApplication(AppComponent, {
  providers: [
    provideZoneChangeDetection(),
    provideHttpClient(),
    provideRouter(routes),
    importProvidersFrom(NgbModule),
    provideCharts(withDefaultRegisterables(AnnotationPlugin)),
    provideServiceWorker('ngsw-worker.js', {
      enabled: environment.production,
      registrationStrategy: 'registerImmediately'
    }),
    provideAppInitializer(() => {
      // eerst de config (api url), daarna de onthouden sessie herstellen via de Refresh cookie, zodat de gebruiker
      // na het opstarten van de app niet opnieuw hoeft in te loggen. LoginService pas na load() aanmaken, APIService
      // leest de api url in zijn constructor.
      const injector = inject(Injector);
      return inject(PegasusConfigService).load()
        .then(() => injector.get(LoginService).herstelSessieBijStart());
    }),
    provideAppInitializer(() => {
      // popups scrollen hun body, dropdowns daarin zouden afgeknipt worden. Daarom aan <body> hangen.
      inject(NgSelectConfig).appendTo = 'body';
      inject(NgbInputDatepickerConfig).container = 'body';
      inject(NgbPopoverConfig).container = 'body';
      inject(NgbTooltipConfig).container = 'body';
    })
  ]
})
  .catch(err => console.error(err));
