import { Injectable, inject } from '@angular/core';
import { ErrorMessage, HeliosActie, KeyValueArray } from '../../types/Utils';
import { SharedService } from '../shared/shared.service';
import { PegasusConfigService } from '../shared/pegasus-config.service';
import { StorageService } from "../storage/storage.service";

@Injectable({
    providedIn: 'root'
})
export class APIService {
    private readonly sharedService = inject(SharedService);
    private readonly configService = inject(PegasusConfigService);
    private readonly storageService = inject(StorageService);
    private readonly URL:string = 'http://localhost:4200/api/'

    private BearerToken: string | null = null;

    constructor() {
        const configService = this.configService;

        const url = configService.getURL();
        if (url) {
            this.URL = url;
        };

        this.setBearerToken(this.storageService.ophalen<string>("bearer", "session"))
    }

    private vernieuwen: Promise<boolean> | null = null;     // lopende Login/refresh, gedeeld door gelijktijdige aanroepen

    // opslaan van de token die we met inloggen hebben verkregen
    setBearerToken(token?: string | null) {
        if (!token) {
            return;
        }

        this.BearerToken = token;
    }

    // na uitloggen geen token meer meesturen
    clearBearerToken() {
        this.BearerToken = null;
    }

    // volledige url van een endpoint, bijv. om de browser naar Login/Google te sturen
    urlVoor(endpoint: string): string {
        return `${this.URL}${endpoint}`;
    }

    // Haal een nieuw access token op met de httpOnly Refresh cookie (Helios.js). Zo blijft de gebruiker ingelogd,
    // ook na het herstarten van de app. Gelijktijdige aanroepen delen één request.
    vernieuwToken(): Promise<boolean> {
        if (!this.vernieuwen) {
            this.vernieuwen = this.doeVernieuwToken().finally(() => this.vernieuwen = null);
        }
        return this.vernieuwen;
    }

    private async doeVernieuwToken(): Promise<boolean> {
        try {
            const response = await fetch(`${this.URL}Login/refresh`, {method: 'POST', credentials: 'include'});
            if (!response.ok) {
                return false;
            }
            const login: {Authentication?: {AccessToken: string}} = await response.json();
            const token = login.Authentication?.AccessToken;
            if (!token) {
                return false;
            }
            this.BearerToken = token;
            this.storageService.opslaan("bearer", token, null, "session");
            return true;
        }
        catch (_) {
            return false;
        }
    }

    // Uitloggen op de server: verwijdert het refresh token en de cookie. Fouten negeren, lokaal loggen we toch uit.
    async uitloggen(): Promise<void> {
        try {
            await fetch(`${this.URL}Login/Logout`, {method: 'POST', credentials: 'include'});
        }
        catch (_) { /* server niet bereikbaar */ }
        this.clearBearerToken();
    }

    // Verstuur het request. Is het access token verlopen (401), dan eenmalig vernieuwen en opnieuw proberen.
    // Alleen als we zelf het bearer token hebben meegestuurd, niet bij Basic auth (inloggen) of Login/ endpoints.
    private async verstuur(url: string, init: RequestInit, eigenBearer: boolean): Promise<Response> {
        const response = await fetch(`${this.URL}${url}`, init);
        if (response.status !== 401 || !eigenBearer || url.startsWith('Login/') || !(await this.vernieuwToken())) {
            return response;
        }

        const headers = new Headers(init.headers);
        headers.set('Authorization', "Bearer " + this.BearerToken);
        return fetch(`${this.URL}${url}`, {...init, headers});
    }

    async get(url: string, params?: KeyValueArray, headers?: Headers): Promise<Response> {
        if (params) {
            url = this.prepareEndpoint(url, params);
        }

        const apiHeaders: Headers =  (headers) ? headers : new Headers();
        const eigenBearer = !apiHeaders.has('Authorization') && !!this.BearerToken;
        if (eigenBearer) {
            apiHeaders.append('Authorization', "Bearer " + this.BearerToken);
        }

        const response = await this.verstuur(url, {
            method: 'GET',
            headers: apiHeaders,
            credentials: 'include'
        }, eigenBearer);

        if (!response.ok) {
            this.handleError(response);
        }
        return response;
    }

    // Aanroepen post request om het aanmaken van nieuw record
    // Dit is een string voor JSON, of FormData voor foto's. Geeft het antwoord van Helios.js als object terug; het
    // antwoord wordt maar één keer van JSON omgezet, voor de aanroeper en voor het event (issue #8)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async post<T = any>(url: string, body: string|FormData, headers?: Headers): Promise<T> {
        const apiHeaders: Headers =  (headers) ? headers : new Headers();
        const eigenBearer = !apiHeaders.has('Authorization') && !!this.BearerToken;
        if (eigenBearer) {
            apiHeaders.append('Authorization', "Bearer " + this.BearerToken);
        }
        // Content-Type niet zetten voor FormData - de browser moet zelf de multipart boundary bepalen
        if (!apiHeaders?.has('Content-Type') && typeof body === 'string') {
            apiHeaders.append('Content-Type', 'application/json');
        }
        const response = await this.verstuur(url, {
            method: 'POST',
            headers: apiHeaders,
            body: body,
            credentials: 'include'
        }, eigenBearer);
        if (!response.ok) {     // elke 2xx is goed, Helios.js geeft 201 bij aanmaken record
            this.handleError(response);
        }
        const data = await this.leesJson<T>(response);
        this.sharedService.fireHeliosEvent({actie: HeliosActie.Add, tabel: url.split('/')[0], data: data});
        return data;
    }

    // Aanroepen put request om record te wijzigen. Geeft het antwoord van Helios.js als object terug, zie post()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async put<T = any>(url: string, body: string, headers?: Headers): Promise<T> {

        const apiHeaders: Headers =  (headers) ? headers : new Headers();
        const eigenBearer = !apiHeaders.has('Authorization') && !!this.BearerToken;
        if (eigenBearer) {
            apiHeaders.append('Authorization', "Bearer " + this.BearerToken);
        }
        if (!apiHeaders?.has('Content-Type')) {
            apiHeaders.append('Content-Type', 'application/json');
        }
        const response = await this.verstuur(url, {
            method: 'PUT',
            headers: apiHeaders,
            body: body,
            credentials: 'include'
        }, eigenBearer);
        if (!response.ok) {     // elke 2xx is goed
            this.handleError(response);
        }
        const data = await this.leesJson<T>(response);
        this.sharedService.fireHeliosEvent({actie: HeliosActie.Update, tabel: url.split('/')[0], data: data});
        return data;
    }

    // Aanroepen delete request om record te verwijderen
    async delete(url: string, params: KeyValueArray): Promise<void> {
        if (params) {
            url = this.prepareEndpoint(url, params);
        }

        const apiHeaders: Headers = new Headers();
        const eigenBearer = !apiHeaders.has('Authorization') && !!this.BearerToken;
        if (eigenBearer) {
            apiHeaders.append('Authorization', "Bearer " + this.BearerToken);
        }

        const response = await this.verstuur(url, {
            method: 'DELETE',
            headers: apiHeaders,
            credentials: 'include'
        }, eigenBearer);
        if (!response.ok) {     // elke 2xx is goed, Helios.js geeft 204 bij verwijderen
            this.handleError(response);
        }
        this.sharedService.fireHeliosEvent({actie: HeliosActie.Delete, tabel: url.split('/')[0], data: params});   // params bevat het ID
    }

    // Aanroepen patch request om verwijderen record ongedaan te maken
    async patch(url: string, params: KeyValueArray): Promise<void> {
        if (params) {
            url = this.prepareEndpoint(url, params);
        }

        const apiHeaders: Headers = new Headers();
        const eigenBearer = !apiHeaders.has('Authorization') && !!this.BearerToken;
        if (eigenBearer) {
            apiHeaders.append('Authorization', "Bearer " + this.BearerToken);
        }

        const response = await this.verstuur(url, {
            method: 'PATCH',
            headers: apiHeaders,
            credentials: 'include'
        }, eigenBearer);

        if (!response.ok) {     // elke 2xx is goed, Helios.js geeft 200 bij herstellen
            this.handleError(response);
        }
        this.sharedService.fireHeliosEvent({actie: HeliosActie.Restore, tabel: url.split('/')[0], data: params});   // params bevat het ID
    }

    // Zet het antwoord één keer om van JSON naar een object. Een leeg antwoord (bijv. 202 of 204) wordt undefined,
    // in plaats van een fout
    private async leesJson<T>(response: Response): Promise<T> {
        const tekst = await response.text();
        return (tekst ? JSON.parse(tekst) : undefined) as T;
    }

    private prepareEndpoint(url: string, params: KeyValueArray): string {
        let args = "";

        // Loop vervolgens door het key:value object heen
        // Als het object op index 0 is, voeg vraagteken toe. Als object niet op de laatste plek staat, voeg & toe.
        Object.entries(params).forEach(([key, value]) => {
            if (args == "") {
                args = args.concat('?');
            } else {
                args = args.concat('&');
            }
            args = args.concat(`${key}=${value}`)
        })

        return url + args;
    }

    // Vul customer error  met http status code en de beschrijving uit X-Error-Message
    private handleError(response: Response): ErrorMessage {
        let beschrijving = response.headers.get('X-Error-Message')      // Helios implementaie fout melding
        if (!beschrijving) {
            // HTTP status en naam, bijv "409 Conflict". Bij HTTP/2 is statusText leeg, dan alleen de status
            beschrijving = `${response.status} ${response.statusText}`.trim();
        }

        const error: ErrorMessage = {
            responseCode: response.status,
            beschrijving: beschrijving
        }

        this.sharedService.fireHeliosFailure(error);
        throw error;
    }
}
