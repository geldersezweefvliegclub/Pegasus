import { Injectable, inject } from '@angular/core';
import { APIService } from './api.service';

import { HeliosVliegtuig, HeliosVliegtuigen, HeliosVliegtuigenDataset } from '../../types/Helios';
import { StorageService } from '../storage/storage.service';
import { KeyValueArray, ErrorMessage } from '../../types/Utils';
import { BehaviorSubject } from 'rxjs';
import { SharedService } from '../shared/shared.service';
import { LoginService } from './login.service';
import { CustomJsonSerializer } from '../../utils/Utils';

@Injectable({
    providedIn: 'root'
})
export class VliegtuigenService {
    private readonly apiService = inject(APIService);
    private readonly loginService = inject(LoginService);
    private readonly sharedService = inject(SharedService);
    private readonly storageService = inject(StorageService);

    private vliegtuigenCache: HeliosVliegtuigen = {dataset: []};     // return waarde van API call
    private overslaan = false;
    private vliegtuigenStore = new BehaviorSubject(this.vliegtuigenCache.dataset);

    // afgeleid van bovenstaande variabelen, moet daarom na de declaratie ervan staan
    public readonly vliegtuigenChange = this.vliegtuigenStore.asObservable();      // nieuwe vliegtuigen beschikbaar

    constructor() {
        const loginService = this.loginService;

        // We hebben misschien eerder de vliegtuigen opgehaald. Die gebruiken we totdat de API starts heeft opgehaald
        if (this.storageService.ophalen('vliegtuigen-guid') != null) {
            this.vliegtuigenCache = this.storageService.ophalen('vliegtuigen-guid') as HeliosVliegtuigen;
            this.vliegtuigenStore.next(this.vliegtuigenCache.dataset!)    // afvuren event met opgeslagen vliegtuigen dataset
        }

        // nadat we ingelogd zijn kunnen we de vliegtuigen ophalen
        const naInloggen = () => {
            this.ophalenVliegtuigen().then(() => {
                this.vliegtuigenStore.next(this.vliegtuigenCache.dataset)    // afvuren event
            });
        };
        loginService.inloggenSucces.subscribe(naInloggen);

        // service wordt pas aangemaakt als een component hem injecteert, dat kan na het inloggenSucces event zijn
        if (loginService.isIngelogd()) {
            naInloggen();
        }

        // Deze timer kijkt periodiek of de starts er is. API call bij inloggen kan mislukt zijn dus dit is de fallback
        window.setInterval(() => {
            if (this.loginService.isIngelogd()) {
                let ophalen = false;
                if (this.vliegtuigenCache === undefined) {
                    ophalen = true
                } else if (this.vliegtuigenCache.dataset!.length < 1) {
                    ophalen = true;
                }
                if (ophalen) {
                    this.ophalenVliegtuigen().then(() => {
                        this.vliegtuigenStore.next(this.vliegtuigenCache.dataset)    // afvuren event
                    });
                }
            }
        }, 1000 * 60);  // iedere minuut

        window.setInterval(() => {
            this.ophalenVliegtuigen().then(() => {
                this.vliegtuigenStore.next(this.vliegtuigenCache.dataset)    // afvuren event
            });
        }, 1000 * 60 * 15);

        // Als vliegtuigen zijn aangepast, dan moeten we overzicht opnieuw ophalen
        // service leeft net zo lang als de app, dit abonnement hoeft nooit opgezegd te worden
        this.sharedService.heliosEventFired.subscribe(ev => {
            if (ev.tabel == "Vliegtuigen") {
                this.ophalenVliegtuigen().then(() => {
                    this.vliegtuigenStore.next(this.vliegtuigenCache.dataset)    // afvuren event
                });
            }
        });
    }

    private async ophalenVliegtuigen(): Promise<HeliosVliegtuigenDataset[]> {
        if (this.overslaan) {
            return this.vliegtuigenCache?.dataset as HeliosVliegtuigenDataset[];
        }
        this.overslaan = true;
        setTimeout(() => this.overslaan = false, 1000 * 5)
        return await this.getVliegtuigen();
    }

    async getVliegtuigen(verwijderd = false, zoekString?: string, params: KeyValueArray = {}): Promise<HeliosVliegtuigenDataset[]> {
        const getParams: KeyValueArray = {...params};     // kopie, de parameters van de aanroeper niet aanpassen

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        // Een gefilterde lijst (zoeken, archief, extra parameters) is niet de lijst van alle vliegtuigen. Die mag de
        // gedeelde cache niet overschrijven, anders zien andere schermen (menu, keuzelijsten) na een zoekactie bv. maar
        // één vliegtuig. Ook geen HASH meesturen: die hoort bij de volledige lijst
        if (verwijderd || zoekString || Object.keys(params).length > 0) {
            if (zoekString) {
                getParams['SELECTIE'] = zoekString;
            }
            if (verwijderd) {
                getParams['VERWIJDERD'] = "true";
            }
            const response: Response = await this.apiService.get('Vliegtuigen/GetObjects', getParams);
            const gefilterd: HeliosVliegtuigen = await response.json();
            return gefilterd.dataset as HeliosVliegtuigenDataset[];
        }

        if ((this.vliegtuigenCache != undefined)  && (this.vliegtuigenCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.vliegtuigenCache.hash
        }

        try {
            const response: Response = await this.apiService.get('Vliegtuigen/GetObjects', getParams);
            this.vliegtuigenCache = await response.json();
            this.storageService.opslaan('vliegtuigen-guid', this.vliegtuigenCache);
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
                throw(e);
            }
        }
        return this.vliegtuigenCache?.dataset as HeliosVliegtuigenDataset[];
    }

    async getVliegtuig(id: number): Promise<HeliosVliegtuig> {
        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return {};
        }
        const response: Response = await this.apiService.get('Vliegtuigen/GetObject', {'GUID': await this.guidVanVliegtuig(id)});
        return response.json();
    }

    async addVliegtuig(vliegtuig: HeliosVliegtuig) {
        return this.apiService.post('Vliegtuigen/SaveObject', JSON.stringify(vliegtuig));
    }

    async updateVliegtuig(vliegtuig: HeliosVliegtuig) {
        return this.apiService.put('Vliegtuigen/SaveObject', JSON.stringify(vliegtuig, CustomJsonSerializer));
    }

    async deleteVliegtuig(id: number) {
        await this.apiService.delete('Vliegtuigen/DeleteObject', {'GUID': await this.guidVanVliegtuig(id)});
    }

    async restoreVliegtuig(id: number) {
        await this.apiService.patch('Vliegtuigen/RestoreObject', {'GUID': await this.guidVanVliegtuig(id)});
    }

    // De GUID van een vliegtuig. Helios.js vraagt een record op met de GUID, Pegasus werkt intern met het ID (de
    // foreign keys zoals VLIEGTUIG_ID blijven integer). Eerst in de lijst in het geheugen, anders opnieuw ophalen, en
    // als laatste bij de verwijderde vliegtuigen (getVliegtuigen(true) overschrijft de lijst in het geheugen niet)
    async guidVanVliegtuig(id: number): Promise<string> {
        let vliegtuig = this.vliegtuigenCache?.dataset?.find(v => v.ID === id);
        if (!vliegtuig?.GUID) {
            await this.getVliegtuigen();
            vliegtuig = this.vliegtuigenCache?.dataset?.find(v => v.ID === id);
        }
        if (!vliegtuig?.GUID) {
            vliegtuig = (await this.getVliegtuigen(true)).find(v => v.ID === id);
        }
        if (!vliegtuig?.GUID) {
            throw {responseCode: 404, beschrijving: `Vliegtuig ${id} niet gevonden`} as ErrorMessage;
        }
        return vliegtuig.GUID;
    }
}
