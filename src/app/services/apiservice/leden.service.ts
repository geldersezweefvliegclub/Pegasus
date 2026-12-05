import { Injectable, inject } from '@angular/core';
import { APIService } from './api.service';

import { HeliosLeden, HeliosLedenDataset, HeliosLid, HeliosVerjaardag } from '../../types/Helios';
import { ErrorMessage, KeyValueArray } from '../../types/Utils';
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
    private guidPerId = new Map<number, string>();             // ID → GUID van ieder opgehaald lid, verandert nooit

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
            this.ledenCache.dataset?.forEach(l => {
                if (l.ID && l.GUID) this.guidPerId.set(l.ID, l.GUID);
            });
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
        const response: Response = await this.apiService.get('Leden/GetObject', {'GUID': await this.guidVanLid(id)});
        return response.json();
    }

    // Een lid ophalen met zijn GUID, bijv. uit de URL (/dashboard?lid=<GUID>)
    async getLidOpGuid(guid: string): Promise<HeliosLid> {
        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return {};
        }
        const response: Response = await this.apiService.get('Leden/GetObject', {'GUID': guid});
        return response.json();
    }

    // De GUID van een lid uit de leden die al opgehaald zijn, zonder API aanroep; undefined als het lid (nog) niet
    // bekend is. Voor links in een template, zie LidGuidPipe
    lidGuid(id: number | null | undefined): string | undefined {
        return id ? this.guidPerId.get(id) : undefined;
    }

    // Het ID van een lid met deze GUID: eerst in de opgehaalde leden, anders via de API (ook een verwijderd lid)
    async idVanLidGuid(guid: string): Promise<number> {
        for (const [id, g] of this.guidPerId) {
            if (g === guid) return id;
        }
        const lid = await this.getLidOpGuid(guid);
        return lid.ID!;
    }

    // De GUID van een lid. Helios.js vraagt een record op met de GUID, Pegasus werkt intern met het ID (de foreign
    // keys zoals VLIEGER_ID blijven integer). Eerst in de lijst in het geheugen, anders opnieuw ophalen, en als laatste
    // bij de verwijderde leden (zonder de lijst in het geheugen te overschrijven)
    async guidVanLid(id: number): Promise<string> {
        const bekend = this.guidPerId.get(id);
        if (bekend) {
            return bekend;
        }
        let lid = this.ledenCache?.dataset?.find(l => l.ID === id);
        if (!lid?.GUID) {
            await this.getLeden();
            lid = this.ledenCache?.dataset?.find(l => l.ID === id);
        }
        if (!lid?.GUID) {
            const response: Response = await this.apiService.get('Leden/GetObjects', {'VERWIJDERD': 'true'});
            const verwijderd: HeliosLeden = await response.json();
            lid = verwijderd.dataset?.find(l => l.ID === id);
        }
        if (!lid?.GUID) {
            throw {responseCode: 404, beschrijving: `Lid ${id} niet gevonden`} as ErrorMessage;
        }
        return lid.GUID;
    }

    async addLid(lid: HeliosLid) {
        return this.apiService.post('Leden/SaveObject', JSON.stringify(lid));
    }

    async updateLid(lid: HeliosLid) {
        return this.apiService.put('Leden/SaveObject', JSON.stringify(lid, CustomJsonSerializer));
    }

    async deleteLid(id: number) {
        await this.apiService.delete('Leden/DeleteObject', {'GUID': await this.guidVanLid(id)});
    }

    async restoreLid(id: number) {
        await this.apiService.patch('Leden/RestoreObject', {'GUID': await this.guidVanLid(id)});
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
