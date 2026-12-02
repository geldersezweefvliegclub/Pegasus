import { Component, OnInit, inject } from '@angular/core';
import { LoginService } from '../../../services/apiservice/login.service';
import { ErrorMessage } from '../../../types/Utils';
import { ActivatedRoute, Router } from '@angular/router';

import { IconDefinition, faFaceAngry } from '@fortawesome/free-regular-svg-icons';
import { faEye, faEyeSlash, faUser } from '@fortawesome/free-solid-svg-icons';
import { faGoogle } from '@fortawesome/free-brands-svg-icons';
import { StorageService } from '../../../services/storage/storage.service';
import { PegasusConfigService } from '../../../services/shared/pegasus-config.service';
import { ErrorComponent } from '../../../shared/components/error/error.component';
import { FormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

import { LoaderComponent } from '../../../shared/components/loader/loader.component';

@Component({
    selector: 'app-login-page',
    templateUrl: './login-page.component.html',
    styleUrls: ['./login-page.component.scss'],
    imports: [ErrorComponent, FormsModule, FaIconComponent, LoaderComponent]
})

export class LoginPageComponent implements OnInit {
    // variablen in html formulier
    protected oogIcon: IconDefinition = faEye;
    protected privacyUrl : string | undefined;
    protected privacyOk: boolean;
    protected gebruikersnaam = '';
    protected wachtwoord = '';
    protected wachtwoordVerborgen = true;
    protected isLoading = false;
    protected error: ErrorMessage | undefined;
    protected toonFoto = '';
    protected readonly googleIcon = faGoogle;
    protected readonly bozeIcon = faFaceAngry;
    protected readonly gebruikerIcon = faUser;
    protected googleBeschikbaar = false;   // server biedt inloggen met Google aan (clubleden)
    protected toonLokaal = false;          // formulier voor inloggen met gebruikersnaam en wachtwoord zichtbaar
    protected methodenLaden = true;        // wachten op Login/Methoden, nog niets tonen
    protected apiOnbereikbaar = false;     // Login/Methoden mislukt, alleen foutmelding en opnieuw proberen
    protected toonKeuze = false;            // knoppen Google / donateur of DDWV'er zichtbaar, false als de keuze onthouden is

    // private variable voor ts script
    private readonly loginService = inject(LoginService);
    private readonly configService = inject(PegasusConfigService);
    private readonly storageService = inject(StorageService);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);

    private fotoAlbum = [
        "/assets/img/15143.jpg",
        "/assets/img/17424.jpg",
        "/assets/img/17552.jpg",
        "/assets/img/17924.jpg",
        "/assets/img/18473.jpg",
        "/assets/img/18498.jpg",
        "/assets/img/19172.jpg",
        "/assets/img/19348.jpg",
        "/assets/img/19715.jpg",
        "/assets/img/17424.jpg",
        "/assets/img/17562.jpg",
        "/assets/img/18455.jpg",
        "/assets/img/18492.jpg",
        "/assets/img/18500.jpg",
        "/assets/img/19218.jpg",
        "/assets/img/19507.jpg",
        "/assets/img/50832.jpg",
        "/assets/img/20201025.jpg",
        "/assets/img/20201025.jpg"
    ];

    ngOnInit() {
        this.toonFoto = this.urlFoto();
        setInterval(() => {
            this.toonFoto = this.urlFoto()
        }, 15000)

        this.privacyOk = this.loginService.isPrivacyGeaccepteerd();
        this.privacyUrl = this.configService.privacyURL();

        // foutmelding van een mislukte Google login (api of /login/callback)
        const fout = this.route.snapshot.queryParamMap.get('fout');
        if (fout) {
            this.error = {beschrijving: fout};
            this.loginService.vergeetLoginMethode();     // niet opnieuw automatisch naar Google, de gebruiker kiest zelf
        }

        this.bepaalLoginMethode();
    }

    // De eerste keer (en na de Uitloggen knop) kiest de gebruiker hoe hij inlogt: Google of lokaal.
    // Die keuze staat in een cookie, daarna wordt de vraag niet meer gesteld.
    protected bepaalLoginMethode(): void {
        const opnieuw = this.apiOnbereikbaar;     // tweede poging na een onbereikbare server
        this.methodenLaden = true;
        this.apiOnbereikbaar = false;

        this.loginService.methoden().then(m => {
            this.methodenLaden = false;
            if (opnieuw) {
                this.error = undefined;     // melding van de vorige poging weg, een ?fout= van Google blijft staan
            }
            this.googleBeschikbaar = m.Google;
            const methode = this.loginService.loginMethode();
            // privacyOk verlopen (niet meer in de storage): het hoofdscherm met de privacy checkbox tonen
            const privacyGeldig = this.privacyOk || !this.privacyUrl;

            if (!m.Google) {
                this.toonKeuze = false;
                this.toonLokaal = true;
            }
            else if (methode === 'google' && privacyGeldig) {
                this.toonKeuze = false;
                this.toonLokaal = false;
                this.loginGoogle();
            }
            else if (methode === 'lokaal' && privacyGeldig) {
                this.toonKeuze = false;
                this.toonLokaal = true;
            }
            else {
                this.toonKeuze = true;
                this.toonLokaal = false;
            }
        }).catch((e: ErrorMessage) => {
            this.methodenLaden = false;
            this.apiOnbereikbaar = true;
            this.toonKeuze = false;
            this.toonLokaal = false;
            this.error = e;
        });
    }

    // Clubleden loggen in met hun Google account van de club
    protected loginGoogle(): void {
        this.isLoading = true;
        this.loginService.accepteerPrivacy();
        this.loginService.loginGoogle();
    }

    // Gekozen voor inloggen als donateur of DDWV'er: alleen het formulier tonen, de keuzeknoppen verbergen.
    // Terug naar de keuze kan met "Andere manier van inloggen".
    protected kiesLokaal(): void {
        this.toonKeuze = false;
        this.toonLokaal = true;
    }

    // De onthouden keuze vergeten en de vraag Google / donateur of DDWV'er opnieuw stellen
    protected andereMethode(): void {
        this.loginService.vergeetLoginMethode();
        this.isLoading = false;
        this.toonKeuze = true;
        this.toonLokaal = false;
    }

    // geef de url terug van een willekeurige foto
    private urlFoto(): string {
        const index = Math.floor(Math.random() * this.fotoAlbum.length)
        return this.fotoAlbum[index];
    }

    // Nu gaan we inloggen
    protected login(): void {
        this.isLoading = true;
        this.loginService.login(this.gebruikersnaam, this.wachtwoord).then(() => {
            this.isLoading = false;
            this.loginService.accepteerPrivacy();
            if (this.googleBeschikbaar) {
                this.loginService.onthoudLoginMethode('lokaal');
            }

            const url = (this.storageService.ophalen("url")) ? this.storageService.ophalen("url") : "/";
            this.router.navigate([url]);
        }).catch(e => {
            this.isLoading = false;

            if (e.responseCode == 403 && this.googleBeschikbaar) {
                // clublid probeert lokaal in te loggen, die moet Google gebruiken
                this.error = e;
                this.loginService.vergeetLoginMethode();
                this.toonKeuze = true;
                this.toonLokaal = false;
                this.wachtwoord = '';
            } else {
                this.error = e;
            }
        })
    }

    protected verbergWachtwoord() {
        this.wachtwoordVerborgen = !this.wachtwoordVerborgen;
        this.oogIcon = this.wachtwoordVerborgen ? faEye : faEyeSlash;
    }

    protected showLostPassword(): boolean {
        return this.gebruikersnaam.length > 2;
    }

    // stuur een email met nieuw wachtwoord
    protected recoverEmail() {
        this.loginService.resetWachtwoord(this.gebruikersnaam).then(() => alert("Een SMS met het nieuwe wachtwoord is verstuurd"));
    }
}
