import { Component, OnDestroy, inject, viewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavigationEnd, Router } from '@angular/router';
import { LoginService } from '../../services/apiservice/login.service';
import { SwUpdate } from '@angular/service-worker';
import { debounceTime } from 'rxjs/operators';
import { SharedService } from '../../services/shared/shared.service';
import { StorageService } from '../../services/storage/storage.service';
import { SysteemStatusService } from '../../services/apiservice/systeem-status.service';
import { PopupKalenderComponent } from '../../shared/components/popup-kalender/popup-kalender.component';
import { PopupSysteemStatusComponent } from '../../shared/components/popup-systeem-status/popup-systeem-status.component';
import { NavigatieComponent } from '../../shared/components/navigatie/navigatie.component';
import { IconButtonComponent } from '../../shared/components/icon-button/icon-button.component';
import { NgbCalendar } from '@ng-bootstrap/ng-bootstrap';
import { Subscription } from 'rxjs';

@Component({
    selector: 'app-root',
    templateUrl: 'app.component.html',
    styleUrls: ['app.component.scss'],
    imports: [NavigatieComponent, IconButtonComponent, PopupKalenderComponent, PopupSysteemStatusComponent, RouterOutlet]
})

export class AppComponent implements OnDestroy{
    // variablen in html formulier
    protected readonly router = inject(Router);
    protected readonly loginService = inject(LoginService);
    protected readonly popupKalender = viewChild.required(PopupKalenderComponent);
    protected readonly popupSysteemStatus = viewChild.required(PopupSysteemStatusComponent);
    protected readonly systeemStatusService = inject(SysteemStatusService);

    protected isIngelogd: boolean = this.loginService.isIngelogd();
    protected heeftStartVerbod = false;
    protected contactBeheerderDDWV = false
    protected updateAvailable = false;
    protected systeemNietGoed = false;            // rood hartje, alleen voor de beheerder (SysteemStatusService)

    // private variable voor ts script
    private readonly updates = inject(SwUpdate);
    private readonly calendar = inject(NgbCalendar);
    private readonly sharedService = inject(SharedService);
    private readonly storageService = inject(StorageService);

    private maandAbonnement: Subscription;          // volg de keuze van de kalender
    private datumAbonnement: Subscription;          // volg de keuze van de kalender
    private systeemStatusAbonnement: Subscription;  // volg de systeemstatus (alleen beheerder)
    private vandaag = this.calendar.getToday();
    private keepAliveTimer: number;

    // afgeleid van bovenstaande variabelen, moet daarom na de declaratie ervan staan
    protected datumDMY: string = this.vandaag.day + "-" + this.vandaag.month + "-" + this.vandaag.year;

    constructor() {
        const router = this.router;
        const loginService = this.loginService;

        // Service worker update, but only in production. During development, the service worker is disabled which results in an error.
        // Enabling the service worker would result in a lot of caching, which is not desired during development because it would be hard to test changes.
        if (this.updates.isEnabled) {
            this.updates.checkForUpdate().then((hasUpdate) => {
                this.updateAvailable = hasUpdate;
            });
        }
        router.events.subscribe((val) => {
            // alleen bij NavigationEnd, bij een afgebroken navigatie (ingelogdGuard) is router.url nog de vorige url
            if (val instanceof NavigationEnd) {
                if (!router.url.startsWith("/login")) {      // ook niet /login/callback of /login?fout=...
                    this.storageService.opslaan("url", router.url, 5)
                }
                this.navigeerNaarLogin();
            }
        });

        // bij het opstarten zijn we miischien ingelogd. Deel dit met alle componenten
        if (this.isIngelogd) {
            setTimeout(() => loginService.successEmit(), 2000);
        }

        // nadat we ingelogd zijn, blijven we controleren of we ingelogd zijn, zo niet, dan loggen we uit
        loginService.inloggenSucces.subscribe(() => {
            if (this.loginService.userInfo) {
                const ui = this.loginService.userInfo?.LidData;
                this.heeftStartVerbod = (ui!.LIDTYPE_ID != 625 && ui!.STARTVERBOD!);
                this.contactBeheerderDDWV = (ui!.LIDTYPE_ID == 625 && ui!.STARTVERBOD!);
            }

            this.keepAliveTimer = window.setInterval(() => {
                loginService.relogin().then((success) => {
                    if (!success) {                                          // niet meer ingelogd
                        clearInterval(this.keepAliveTimer);                  // dan ook stoppen met controleren

                        loginService.uitloggen();                            // verwijder inloginfo
                        this.router.navigate(['login']).then();    // ga noar login pagina
                    }

                    const ui = this.loginService.userInfo?.LidData;
                    this.heeftStartVerbod = (ui!.LIDTYPE_ID != 625 && ui!.STARTVERBOD!);
                    this.contactBeheerderDDWV = (ui!.LIDTYPE_ID == 625 && ui!.STARTVERBOD!);

                })
            }, 1000 * 60 * 10);   // 10 minuten
        });

        // We houden failure van api bij. Als we zien dat de server ons niet meer kent = error 501
        // doordat bijvoorbeeld de computer in slaapstand is geweest, dan loggen we uit
        this.sharedService.heliosEventFailed.pipe(debounceTime(1000)).subscribe(error => {
            if (error.responseCode == 501) {
                clearInterval(this.keepAliveTimer);                  // stoppen met controleren

                loginService.uitloggen();                            // verwijder inloginfo
                this.router.navigate(['login']).then();    // ga noar login pagina
            }
        });

        // de datum zoals die in de kalender gekozen is
        this.maandAbonnement = this.sharedService.kalenderMaandChange.subscribe(jaarMaand => {
            if (jaarMaand.year > 1900) {        // 1900 is bij initialisatie
                this.datumDMY =  "1-" + jaarMaand.month + "-" + jaarMaand.year;
            }
        });

        this.datumAbonnement = this.sharedService.ingegevenDatum.subscribe(datum => {
            this.datumDMY = datum.day + "-" + datum.month + "-" + datum.year;
        });

        // gebroken hartje als een applicatie een fout meldt of gestopt is. SysteemStatusService haalt dit alleen
        // voor de beheerder op, voor anderen is de status altijd goed
        this.systeemStatusAbonnement = this.systeemStatusService.systeemGoedChange.subscribe(goed => {
            this.systeemNietGoed = !goed;
        });
    }

    ngOnDestroy(): void {
        this.maandAbonnement.unsubscribe();
        this.datumAbonnement.unsubscribe();
        this.systeemStatusAbonnement.unsubscribe();
    }

    // ga noar hoofdscherm pagina, alleen voor toepassing bij kleine schermen
    protected hoofdmenu() {
        this.router.navigate(['hoofdscherm']).then();
    }

    private navigeerNaarLogin() {
        this.isIngelogd = this.loginService.isIngelogd();

        if (!this.isIngelogd && !this.router.url.startsWith("/login")) {
            this.heeftStartVerbod = false;
            this.router.navigate(['login']).then();
        }
    }

    // Er is een nieuwe software update en de gebruiker wil deze software gebruiken
    protected applyUpdate() {
        this.updates.activateUpdate().then(() => document.location.reload());
    }
}
