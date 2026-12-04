import { Injectable, inject } from '@angular/core';
import { APIService } from './api.service';

import { HeliosLeden, HeliosLedenDataset, HeliosLid, HeliosVerjaardag } from '../../types/Helios';
import { KeyValueArray } from '../../types/Utils';
import { BehaviorSubject } from 'rxjs';
import { SharedService } from '../shared/shared.service';
import { LoginService } from './login.service';
import { CustomJsonSerializer } from '../../utils/Utils';

@Injectable({
    providedIn: 'root'
})
export class LedenService {
    private readonly apiService = inject(APIService);
    private readonly loginService = inject(LoginService);
    private readonly sharedService = inject(SharedService);

    private ledenCache: HeliosLeden  = { dataset: []};       // return waarde van API call
    private overslaan = false;
    private ledenStore = new BehaviorSubject(this.ledenCache.dataset);

    // afgeleid van bovenstaande variabelen, moet daarom na de declaratie ervan staan
    public readonly ledenChange = this.ledenStore.asObservable();      // nieuwe leden beschikbaar

    constructor() {
        const loginService = this.loginService;

        // nadat we ingelogd zijn kunnen we de vliegtuigen ophalen
        const naInloggen = () => {
            this.ophalenLeden().then(() => {
                this.ledenStore.next(this.ledenCache.dataset)    // afvuren event
            });
        };
        loginService.inloggenSucces.subscribe(naInloggen);

        // service wordt pas aangemaakt als een component hem injecteert, dat kan na het inloggenSucces event zijn
        if (loginService.isIngelogd()) {
            naInloggen();
        }

        window.setInterval(() => {
            this.ophalenLeden().then(() => {
                this.ledenStore.next(this.ledenCache.dataset)    // afvuren event
            });
        }, 1000 * 60 * 15);

        // Deze timer kijkt periodiek of de starts er is. API call bij inloggen kan mislukt zijn dus dit is de fallback
        window.setInterval(() => {
            if (this.loginService.isIngelogd()) {
                let ophalen = false;
                if (this.ledenCache === undefined) {
                    ophalen = true
                } else if (this.ledenCache.dataset!.length < 1) {
                    ophalen = true;
                }
                if (ophalen) {
                    this.ophalenLeden().then(() => {
                        this.ledenStore.next(this.ledenCache.dataset)    // afvuren event
                    });
                }
            }
        }, 1000 * 60);  // iedere minuut

        // Als leden zijn aangepast, dan moeten we overzicht opnieuw ophalen
        // service leeft net zo lang als de app, dit abonnement hoeft nooit opgezegd te worden
        this.sharedService.heliosEventFired.subscribe(ev => {
            if (ev.tabel == "Leden") {
                this.ophalenLeden().then(() => {
                    this.ledenStore.next(this.ledenCache.dataset)    // afvuren event
                });
            }
        });
    }

    private async ophalenLeden(): Promise<HeliosLedenDataset[]> {
        if (this.overslaan) {
            return this.ledenCache?.dataset as HeliosLedenDataset[];
        }
        this.overslaan = true;
        setTimeout(() => this.overslaan = false, 1000 * 5)
        return await this.getLeden();
    }

    async getLeden(verwijderd = false, zoekString?: string): Promise<HeliosLedenDataset[]> {
        const getParams: KeyValueArray = {};

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        if ((this.ledenCache != undefined)  && (this.ledenCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.ledenCache.hash;
        }
        if (zoekString) {
            getParams['SELECTIE'] = zoekString;
        }
        if (verwijderd) {
            getParams['VERWIJDERD'] = "true";
        }

        try {
            const response: Response = await this.apiService.get('Leden/GetObjects', getParams);

            this.ledenCache = await response.json();
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
                throw(e);
            }
        }
        return this.ledenCache?.dataset as HeliosLedenDataset[];
    }

    async getLid(id: number): Promise<HeliosLid> {
        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return {};
        }
        const response: Response = await this.apiService.get('Leden/GetObject', {'ID': id.toString()});
        return response.json();
    }

    async addLid(lid: HeliosLid) {
        const response: Response  = await this.apiService.post('Leden/SaveObject', JSON.stringify(lid));
        return response.json();
    }

    async updateLid(lid: HeliosLid) {
        const response: Response = await this.apiService.put('Leden/SaveObject', JSON.stringify(lid, CustomJsonSerializer));
        return response.json();
    }

    async deleteLid(id: number) {
        await this.apiService.delete('Leden/DeleteObject', {'ID': id.toString()});
    }

    async restoreLid(id: number) {
        await this.apiService.patch('Leden/RestoreObject', {'ID': id.toString()});
    }

    // Een nieuw, nog niet gebruikt lidnummer (jaar + volgnummer). Alleen voor beheerder en beheerder DDWV
    async nieuwLidNummer(): Promise<string> {
        const response: Response = await this.apiService.get('Leden/NieuwLidNummer');
        const antwoord: { LIDNR: string } = await response.json();
        return antwoord.LIDNR;
    }

    public async getVerjaardagen(): Promise<HeliosVerjaardag[]> {
        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        const response: Response = await this.apiService.get('Leden/GetVerjaardagen');
        return response.json();
    }
}
