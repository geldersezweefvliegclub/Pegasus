import { EventEmitter, Injectable, inject } from '@angular/core';
import { APIService } from './api.service';

import { HeliosUserinfo } from '../../types/Helios';
import { StorageService } from '../storage/storage.service';
import { SharedService } from '../shared/shared.service';
import { BehaviorSubject } from 'rxjs';
import { ErrorMessage } from '../../types/Utils';

interface BearerToken {
    TOKEN: string;
}

// het refresh token zit niet in het antwoord, alleen in de httpOnly Refresh cookie
interface HeliosJsLoginResponse {
    Authentication: { AccessToken: string, ExpiresInMs: number };
}

type LoginResponse = BearerToken | HeliosJsLoginResponse;

// Gekozen manier van inloggen, zodat de login pagina de vraag maar één keer stelt
export type LoginMethode = 'google' | 'lokaal';
const LOGIN_METHODE_COOKIE = 'LoginMethode';
const LOGIN_METHODE_GELDIG_DAGEN = 365;

// Acceptatie van het privacy statement, daarna wordt opnieuw gevraagd
const PRIVACY_OK_KEY = 'privacyOk';
const PRIVACY_OK_GELDIG_DAGEN = 365;

export interface LoginMethoden {
    Google: boolean;    // clubleden loggen in met Google
    Lokaal: boolean;    // DDWV en systeem accounts loggen in met inlognaam en wachtwoord
}

@Injectable({
    providedIn: 'root'
})

export class LoginService  {
    userInfo: HeliosUserinfo | null = null;
    inloggenSucces: EventEmitter<void> = new EventEmitter<void>();

    private readonly apiService = inject(APIService);
    private readonly sharedService = inject(SharedService);
    private readonly storageService = inject(StorageService);
    private readonly userInfoStore = new BehaviorSubject(this.userInfo);
    private googleIngeschakeldCache: Promise<boolean> | null = null;

    // afgeleid van bovenstaande variabelen, moet daarom na de declaratie ervan staan
    public readonly userInfoChange = this.userInfoStore.asObservable();      // nieuwe userInfo beschikbaar

    constructor() {

        // als we ons profiel aanpassen, dan moeten we userinfo ook aanpassen
        // service leeft net zo lang als de app, dit abonnement hoeft nooit opgezegd te worden
        this.sharedService.heliosEventFired.subscribe(ev => {
            if (ev.tabel == "Leden") {
                if (ev.data.ID == this.userInfo?.LidData?.ID) {
                    this.getUserInfo().then(() => this.userInfoStore.next(this.userInfo))    // afvuren event
                }
            }
        });
    }

    isIngelogd(): boolean {
        if (this.userInfo) {
            return true;
        }

        const opgeslagenUserInfo = this.storageService.ophalen<HeliosUserinfo>("userInfo", "session")
        if (opgeslagenUserInfo && this.storageService.ophalen("bearer", "session")) {
            this.userInfo = opgeslagenUserInfo;
            return true;
        }

        return false;
    }

    async login(gebruikersnaam: string, wachtwoord: string): Promise<number | undefined> {
        const headers = new Headers(
        {
            'Authorization': 'Basic ' + btoa(`${gebruikersnaam}:${wachtwoord}`)
        });

        const response: Response = await this.apiService.get('Login/Login', undefined, headers);

        if (response.ok) {
            const login: LoginResponse = await response.json();
            const bearerToken = this.getAccessToken(login);

            this.storageService.opslaan("bearer", bearerToken, null, "session");
            this.apiService.setBearerToken(bearerToken);

            await this.getUserInfo();
            this.successEmit();

            return this.userInfo!.LidData!.ID;
        }
        return undefined;
    }

    // Bepaal de bearer token uit de login response, ongeacht of deze van de php helios backend
    // ({TOKEN}) of van de helios.js backend ({Authentication, Refresh}) afkomstig is
    private getAccessToken(login: LoginResponse): string {
        if ('Authentication' in login) {
            return login.Authentication.AccessToken;
        }
        return login.TOKEN;
    }

    // Haal nieuw token op zodat de sessie alive blijft, met de Refresh cookie (Helios.js Login/refresh)
    async relogin(): Promise<boolean> {
        if (await this.apiService.vernieuwToken()) {
            return true;
        }
        this.apiService.clearBearerToken();
        return false;
    }

    // Welke manieren van inloggen biedt de server aan. Oudere backends kennen dit endpoint niet (404): alleen lokaal.
    // Is de api niet bereikbaar (netwerk, CORS) of geeft die een fout, dan volgt een ErrorMessage.
    async methoden(): Promise<LoginMethoden> {
        let response: Response;
        try {
            response = await fetch(this.apiService.urlVoor('Login/Methoden'), {credentials: 'include'});
        }
        catch (_) {
            throw {responseCode: null, beschrijving: 'De server is niet bereikbaar, probeer het later opnieuw'} as ErrorMessage;
        }

        if (response.ok) {
            return await response.json();
        }
        if (response.status == 404) {
            return {Google: false, Lokaal: true};
        }
        throw {responseCode: response.status, beschrijving: `De server geeft een fout (${response.status}), probeer het later opnieuw`} as ErrorMessage;
    }

    // Staat inloggen met Google aan op de server (GOOGLE_CLIENT_ID gezet)? Eén keer opgevraagd via Login/Methoden.
    // Staat Google uit, dan heeft ieder lid een lokaal account (inlognaam en wachtwoord), handig voor testen.
    // Is de server niet bereikbaar, dan nemen we aan dat Google aan staat (de strengste situatie)
    googleIngeschakeld(): Promise<boolean> {
        if (!this.googleIngeschakeldCache) {
            this.googleIngeschakeldCache = this.methoden()
                .then(m => m.Google)
                .catch(() => {
                    this.googleIngeschakeldCache = null;     // volgende keer opnieuw proberen
                    return true;
                });
        }
        return this.googleIngeschakeldCache;
    }

    // Inloggen met Google: de browser gaat naar Google en komt via de api terug op /login/callback
    loginGoogle(): void {
        window.location.assign(this.apiService.urlVoor('Login/Google'));
    }

    // Herstel de sessie met de Refresh cookie, bijv. bij het opstarten van de app of na inloggen met Google
    async herstelSessie(): Promise<boolean> {
        if (!(await this.apiService.vernieuwToken())) {
            return false;
        }
        try {
            await this.getUserInfo();
        }
        catch (_) {
            return false;
        }
        return !!this.userInfo;
    }

    // Bij het opstarten: nog geen sessie in deze tab, probeer dan de onthouden sessie (Refresh cookie)
    async herstelSessieBijStart(): Promise<void> {
        if (!this.isIngelogd()) {
            await this.herstelSessie();
        }
    }

    // Verstuur een mail met het nieuwe wachtwoord
    async resetWachtwoord(gebruikersnaam: string) {
        const headers = new Headers();
        const base64encoded = btoa(`${gebruikersnaam}:""`);
        headers.append('Authorization', `Basic ${base64encoded}`);

        await this.apiService.get('Login/ResetWachtwoord', undefined, headers);
    }

    // laat iedereen weten dat we ingelogd zijn, we wachten even zodat alle componenten geladen zijn
    // doen we dat niet, dan komt abbonement later dan event en missen het event
    successEmit() {
        setTimeout(() => this.inloggenSucces.emit(), 100);
    }

    private async getUserInfo(): Promise<void> {
        const urlParams = "";

        const response: Response = await this.apiService.get('Login/GetUserInfo' + urlParams);
        if (response.ok) {
            this.userInfo = await response.json();
            this.storageService.opslaan("userInfo", this.userInfo, null, "session");
        }
    }

    // Heeft de gebruiker het privacy statement geaccepteerd en is dat nog niet verlopen
    isPrivacyGeaccepteerd(): boolean {
        return this.storageService.ophalen(PRIVACY_OK_KEY) == "true";
    }

    // Leg vast dat het privacy statement geaccepteerd is. Mag vaker aangeroepen worden, elke aanroep verlengt de geldigheid.
    accepteerPrivacy(): void {
        this.storageService.opslaan(PRIVACY_OK_KEY, "true", PRIVACY_OK_GELDIG_DAGEN * 24 * 60);
    }

    // De gekozen manier van inloggen, of null als de gebruiker nog niet gekozen heeft
    loginMethode(): LoginMethode | null {
        const waarde = document.cookie.split('; ')
            .find(c => c.startsWith(`${LOGIN_METHODE_COOKIE}=`))
            ?.substring(LOGIN_METHODE_COOKIE.length + 1);
        return (waarde === 'google' || waarde === 'lokaal') ? waarde : null;
    }

    // Onthoud hoe de gebruiker succesvol ingelogd is
    onthoudLoginMethode(methode: LoginMethode): void {
        const maxAge = LOGIN_METHODE_GELDIG_DAGEN * 24 * 60 * 60;
        document.cookie = `${LOGIN_METHODE_COOKIE}=${methode}; path=/; max-age=${maxAge}; SameSite=Lax`;
    }

    // Vergeet de gekozen manier van inloggen, de login pagina stelt de vraag dan opnieuw
    vergeetLoginMethode(): void {
        document.cookie = `${LOGIN_METHODE_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
    }

    // Uitloggen: ook op de server, anders logt de Refresh cookie ons bij de volgende start weer in.
    // De gekozen manier van inloggen blijft bewaard, die wist alleen de Uitloggen knop (vergeetLoginMethode).
    async uitloggen(): Promise<void> {
        this.userInfo = null;
        this.storageService.verwijder("userInfo", "session");
        this.storageService.verwijder("bearer", "session");
        await this.apiService.uitloggen();
    }
}
