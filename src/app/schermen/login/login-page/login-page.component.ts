import { Component, OnInit, inject } from '@angular/core';
import { LoginService } from '../../../services/apiservice/login.service';
import { ErrorMessage } from '../../../types/Utils';
import { ActivatedRoute, Router } from '@angular/router';

import { IconDefinition } from '@fortawesome/free-regular-svg-icons';
import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons';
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
    protected error: ErrorMessage;
    protected toonFoto = '';
    protected readonly googleIcon = faGoogle;
    protected googleBeschikbaar = false;   // server biedt inloggen met Google aan (clubleden)
    protected toonLokaal = true;           // formulier voor lokaal inloggen (DDWV / systeem accounts) zichtbaar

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

        this.privacyOk = this.storageService.ophalen("privacyOk") == "true";
        this.privacyUrl = this.configService.privacyURL();

        // foutmelding van een mislukte Google login (api of /login/callback)
        const fout = this.route.snapshot.queryParamMap.get('fout');
        if (fout) {
            this.error = {beschrijving: fout};
        }

        // Na uitloggen (of de eerste keer) kiest de gebruiker hoe hij inlogt: Google of lokaal.
        // We sturen nooit automatisch door naar Google.
        this.loginService.methoden().then(m => {
            this.googleBeschikbaar = m.Google;
            this.toonLokaal = !m.Google;
        });
    }

    // Clubleden loggen in met hun Google account van de club
    protected loginGoogle(): void {
        this.isLoading = true;
        this.storageService.opslaan("privacyOk", "true", 60 * 24 * 90);     // 90 dagen
        this.loginService.loginGoogle();
    }

    protected wisselLokaal(): void {
        this.toonLokaal = !this.toonLokaal;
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
            this.storageService.opslaan("privacyOk", "true", 60 * 24 * 90);     // 90 dagen

            const url = (this.storageService.ophalen("url")) ? this.storageService.ophalen("url") : "/";
            this.router.navigate([url]);
        }).catch(e => {
            this.isLoading = false;

            if (e.responseCode == 403 && this.googleBeschikbaar) {
                // clublid probeert lokaal in te loggen, die moet Google gebruiken
                this.error = e;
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
