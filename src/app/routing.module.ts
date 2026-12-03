import { Route } from '@angular/router';
import { faFile, IconDefinition } from '@fortawesome/free-regular-svg-icons';
import {
  faAddressCard,
  faBug,
  faCalendar,
  faCalendarAlt,
  faCalendarDay,
  faChartPie,
  faEuroSign,
  faFilm,
  faGraduationCap,
  faKey,
  faKeyboard,
  faLayerGroup,
  faPlane,
  faPlaneDeparture,
  faStreetView,
  faUser,
  faUserShield,
  faUsers,
  faWaveSquare,
} from '@fortawesome/free-solid-svg-icons';
import { faAvianex } from '@fortawesome/free-brands-svg-icons';
import { ingelogdGuard } from './services/shared/ingelogd.guard';
import { rolGuard } from './services/shared/rol.guard';

export interface CustomRoute extends Route {
    excluded: boolean;
    icon: IconDefinition;
    text: string;
    batch?: string;
}

export const routes: CustomRoute[] = [
    {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
        excluded: true,
        icon: faUser,
        text: 'EXCLUDED'
    },
    {
        path: 'login',
        loadComponent: () => import('./schermen/login/login-page/login-page.component').then(m => m.LoginPageComponent),
        excluded: true,
        icon: faKey,
        text: 'Login'
    },
    {
        // hier komt de browser terug na inloggen met Google, zonder guard: we zijn nog niet ingelogd
        path: 'login/callback',
        loadComponent: () => import('./schermen/login/login-callback/login-callback.component').then(m => m.LoginCallbackComponent),
        excluded: true,
        icon: faKey,
        text: 'Login'
    },
    {
        path: 'hoofdscherm',
        loadComponent: () => import('./schermen/hoofmenu/hoofdscherm/hoofdscherm.component').then(m => m.HoofdschermComponent),
        canActivate: [ingelogdGuard, rolGuard('hoofdscherm')],
        excluded: true,
        icon: faKey,
        text: 'Hoofdscherm'
    },
    {
        path: 'dashboard',
        loadComponent: () => import('./schermen/dashboard/dasboard-page/dashboard-page.component').then(m => m.DashboardPageComponent),
        canActivate: [ingelogdGuard, rolGuard('dashboard')],
        excluded: false,
        icon: faChartPie,
        text: 'Dashboard'
    },
    {
        path: 'aanmelden',
        loadComponent: () => import('./schermen/aanmelden/aanmelden-page/aanmelden-page.component').then(m => m.default),
        canActivate: [ingelogdGuard, rolGuard('aanmelden')],
        excluded: false,
        icon: faStreetView,
        text: 'Aanmelden'
    },
    {
        path: 'vluchten',
        loadComponent: () => import('./schermen/vluchten/vluchten-grid/vluchten-grid.component').then(m => m.VluchtenGridComponent),
        canActivate: [ingelogdGuard, rolGuard('vluchten')],
        excluded: false,
        icon: faPlaneDeparture,
        text: 'Vluchten'
    },
    {
        path: 'daginfo',
        loadComponent: () => import('./schermen/daginfo/daginfo/daginfo.component').then(m => m.DaginfoComponent),
        canActivate: [ingelogdGuard, rolGuard('daginfo')],
        excluded: false,
        icon: faCalendarAlt,
        text: 'Dag info'
    },
    {
        path: 'tracks',
        loadComponent: () => import('./schermen/tracks/tracks-grid/tracks-grid.component').then(m => m.TracksGridComponent),
        canActivate: [ingelogdGuard, rolGuard('tracks')],
        excluded: false,
        icon: faAddressCard,
        text: 'Tracks'
    },
    {
        path: 'reserveringen',
        loadComponent: () => import('./schermen/reservering/reservering-page/reservering-page.component').then(m => m.ReserveringPageComponent),
        canActivate: [ingelogdGuard, rolGuard('reserveringen')],
        excluded: false,
        icon: faAvianex,
        text: 'Kist reserveren'
    },
    {
        path: 'leden',
        loadComponent: () => import('./schermen/leden/leden-scherm/leden-scherm.component').then(m => m.LedenSchermComponent),
        canActivate: [ingelogdGuard, rolGuard('leden')],
        excluded: false,
        icon: faUsers,
        text: 'Ledenlijst'
    },
    {
        path: 'vliegtuigen',
        loadComponent: () => import('./schermen/vliegtuigen/vliegtuigen-scherm/vliegtuigen-scherm.component').then(m => m.VliegtuigenSchermComponent),
        canActivate: [ingelogdGuard, rolGuard('vliegtuigen')],
        excluded: false,
        icon: faPlane,
        text: 'Vliegtuigen'
    },
    {
        path: 'profiel',
        loadComponent: () => import('./schermen/profiel/profiel/profiel-page.component').then(m => m.ProfielPageComponent),
        canActivate: [ingelogdGuard, rolGuard('profiel')],
        excluded: false,
        icon: faUser,
        text: 'Profiel'
    },
    {
        path: 'rooster',
        loadComponent: () => import('./schermen/rooster/rooster-page/rooster-page.component').then(m => m.RoosterPageComponent),
        canActivate: [ingelogdGuard, rolGuard('rooster')],
        excluded: false,
        icon: faCalendarDay,
        text: 'Rooster'
    },
    {
        path: 'documenten',
        loadComponent: () => import('./schermen/documenten/documenten-scherm/documenten-scherm.component').then(m => m.DocumentenSchermComponent),
        canActivate: [ingelogdGuard, rolGuard('documenten')],
        excluded: false,
        icon: faFile,
        text: 'Documenten'
    },
    {
        path: 'journaal',
        loadComponent: () => import('./schermen/journaal/journaal-scherm/journaal-scherm.component').then(m => m.JournaalSchermComponent),
        canActivate: [ingelogdGuard, rolGuard('journaal')],
        excluded: false,
        icon: faBug,
        text: 'Journaal'
    },

    {
        path: 'audit',
        loadComponent: () => import('./schermen/audit/audit-page/audit-page.component').then(m => m.AuditPageComponent),
        canActivate: [ingelogdGuard, rolGuard('audit')],
        excluded: true,
        icon: faWaveSquare,
        text: 'Audit'
    },

    {
        path: 'agenda',
        loadComponent: () => import('./schermen/agenda/agenda-scherm/agenda-scherm.component').then(m => m.AgendaSchermComponent),
        canActivate: [ingelogdGuard, rolGuard('agenda')],
        excluded: true,
        icon: faCalendar,
        text: 'Agenda'
    },

    {
        path: 'types',
        loadComponent: () => import('./schermen/types/types-page/types-page.component').then(m => m.TypesPageComponent),
        canActivate: [ingelogdGuard, rolGuard('types')],
        excluded: true,
        icon: faKeyboard,
        text: 'Types'
    },

    {
        path: 'toegangsrechten',
        loadComponent: () => import('./schermen/toegangsrechten/toegangsrechten-page/toegangsrechten-page.component').then(m => m.ToegangsrechtenPageComponent),
        canActivate: [ingelogdGuard, rolGuard('toegangsrechten')],
        excluded: true,
        icon: faUserShield,
        text: 'Toegangsrechten'
    },

    {
        path: 'competenties',
        loadComponent: () => import('./schermen/competenties/competenties-page/competenties-page.component').then(m => m.CompetentiesPageComponent),
        canActivate: [ingelogdGuard, rolGuard('competenties')],
        excluded: true,
        icon: faGraduationCap,
        text: 'Competenties'
    },

    {
        path: 'rapportage',
        loadComponent: () => import('./schermen/rapportage/rapport-scherm/rapport-scherm.component').then(m => m.RapportSchermComponent),
        canActivate: [ingelogdGuard, rolGuard('rapportage')],
        excluded: true,
        icon: faFilm,
        text: 'Rapportage'
    },

    {
        path: 'facturen',
        loadComponent: () => import('./schermen/facturen/facturen-scherm/facturen-scherm.component').then(m => m.FacturenSchermComponent),
        canActivate: [ingelogdGuard, rolGuard('facturen')],
        excluded: true,
        icon: faLayerGroup,
        text: 'Facturen'
    },

    {
        path: 'transacties',
        loadComponent: () => import('./schermen/transacties/transacties-grid/transacties-grid.component').then(m => m.TransactiesGridComponent),
        canActivate: [ingelogdGuard, rolGuard('transacties')],
        excluded: true,
        icon: faEuroSign,
        text: 'Transacties'
    },

    {
        path: '**',
        loadComponent: () => import('./schermen/not-found/not-found/not-found.component').then(m => m.NotFoundComponent),
        excluded: true,
        icon: faUser,
        text: 'EXCLUDED'
    },
];

export const beheerRoutes: CustomRoute[] = [
    {path: 'agenda', loadComponent: () => import('./schermen/agenda/agenda-scherm/agenda-scherm.component').then(m => m.AgendaSchermComponent), excluded: false, icon: faCalendar, text: 'Agenda'},
    {path: 'audit', loadComponent: () => import('./schermen/audit/audit-page/audit-page.component').then(m => m.AuditPageComponent), excluded: false, icon: faWaveSquare, text: 'Audit'},
    {path: 'competenties', loadComponent: () => import('./schermen/competenties/competenties-page/competenties-page.component').then(m => m.CompetentiesPageComponent), excluded: false, icon: faGraduationCap, text: 'Competenties'},
    {path: 'toegangsrechten', loadComponent: () => import('./schermen/toegangsrechten/toegangsrechten-page/toegangsrechten-page.component').then(m => m.ToegangsrechtenPageComponent), excluded: false, icon: faUserShield, text: 'Toegangsrechten'},
    {path: 'types', loadComponent: () => import('./schermen/types/types-page/types-page.component').then(m => m.TypesPageComponent), excluded: false, icon: faKeyboard, text: 'Types'},
    {path: 'transacties', loadComponent: () => import('./schermen/transacties/transacties-grid/transacties-grid.component').then(m => m.TransactiesGridComponent), excluded: false, icon: faEuroSign, text: 'Transacties'},
    {path: 'rapportage', loadComponent: () => import('./schermen/rapportage/rapport-scherm/rapport-scherm.component').then(m => m.RapportSchermComponent), excluded: false, icon: faFilm, text: 'Rapportage'},
    {path: 'facturen', loadComponent: () => import('./schermen/facturen/facturen-scherm/facturen-scherm.component').then(m => m.FacturenSchermComponent), excluded: false, icon: faLayerGroup, text: 'Facturen'},
];
