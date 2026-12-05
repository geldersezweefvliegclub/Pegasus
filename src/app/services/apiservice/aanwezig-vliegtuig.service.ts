import { Injectable, inject } from '@angular/core';
import { DateTime } from 'luxon';
import { KeyValueArray } from '../../types/Utils';
import { APIService } from './api.service';
import {
  HeliosAanwezigVliegtuigen,
  HeliosAanwezigVliegtuigenDataset,
} from '../../types/Helios';
import { BehaviorSubject } from 'rxjs';
import { SharedService } from '../shared/shared.service';
import { debounceTime } from 'rxjs/operators';
import { LoginService } from './login.service';
import { VliegtuigenService } from './vliegtuigen.service';

@Injectable({
    providedIn: 'root'
})
export class AanwezigVliegtuigService {
    private readonly apiService = inject(APIService);
    private readonly loginService = inject(LoginService);
    private readonly sharedService = inject(SharedService);
    private readonly vliegtuigenService = inject(VliegtuigenService);

    private aanwezigCache: HeliosAanwezigVliegtuigen = { dataset: []};   // return waarde van API call
    private aanwezigDagCache: HeliosAanwezigVliegtuigenDataset[] = [];       // vliegtuigen aanwezig op de geselecteerde dag
    private datum: DateTime = DateTime.now();                   // de gekozen dag
    private overslaan = false;
    private ophaalTimer: number;                                // Iedere 15 min halen we de aanwezige vliegtuigen op
    private aanwezigStore = new BehaviorSubject(this.aanwezigCache.dataset);

    // afgeleid van bovenstaande variabelen, moet daarom na de declaratie ervan staan
    public readonly aanwezigChange = this.aanwezigStore.asObservable();      // nieuwe aanwezigheid beschikbaar

    constructor() {
        // de datum zoals die in de kalender gekozen is
        // service leeft net zo lang als de app, dit abonnement hoeft nooit opgezegd te worden
        this.sharedService.ingegevenDatum.subscribe(datum => {
            this.datum = DateTime.fromObject({
                year: datum.year,
                month: datum.month,
                day: datum.day
            });

            // we kunnen alleen starts ophalen als we ingelogd zijn
            if (this.loginService.isIngelogd()) {
                this.overslaan = false;     // bij wijzigen datum nooit overslaan
                this.updateAanwezigCache();
            }

            // Als we vandaag geselecteerd hebben, halen we iedere 15 min de starts van de server
            // Iemand kan een vliegtuig aangemeld hebben, bijv via de app
            if (this.datum.toISODate() == DateTime.now().toISODate()) {
                this.ophaalTimer = window.setInterval(() => {
                    this.updateAanwezigCache();
                }, 1000 * 60 * 15);
            }
            else {
                clearInterval(this.ophaalTimer);
            }
        });

        // Als start is toegevoegd, dan kan vliegtuig aanwezig gemeld worden
        this.sharedService.heliosEventFired.pipe(debounceTime(1000)).subscribe(ev => {
            if (ev.tabel == "Startlijst") {
                this.updateAanwezigCache();
            }

            if (ev.tabel == "AanwezigVliegtuigen") {
                this.updateAanwezigCache();
            }
        });

        // nadat we ingelogd zijn kunnen we de aanwezige vliegtuigen ophalen
        this.loginService.inloggenSucces.subscribe(() => {
            this.updateAanwezigCache();
        });
    }

    private async updateAanwezigCache(force = false) {
        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return undefined;
        }

        if (this.overslaan && force === false) {
            return this.aanwezigDagCache;
        }
        this.overslaan = true;
        setTimeout(() => this.overslaan = false, 1000 * 5)
        this.getAanwezig(this.datum, this.datum).then((dataset) => {
            this.aanwezigDagCache = dataset;
            this.aanwezigStore.next(this.aanwezigDagCache)    // afvuren event
        });
    }

    private async getAanwezig(startDatum: DateTime, eindDatum: DateTime, zoekString?: string, params: KeyValueArray = {}): Promise<HeliosAanwezigVliegtuigenDataset[]> {
        const getParams: KeyValueArray = params;

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        if ((this.aanwezigCache != undefined)  && (this.aanwezigCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.aanwezigCache.hash;
        }
        getParams['BEGIN_DATUM'] = startDatum.toISODate() as string;
        getParams['EIND_DATUM'] = eindDatum.toISODate() as string;

        if (zoekString) {
            getParams['SELECTIE'] = zoekString;
        }

        getParams['NIET_VERTROKKEN'] = 'true';      // We zijn niet geintresseerd in vliegtuigen die al vertrokken zijn
        try {
            const response: Response = await this.apiService.get('AanwezigVliegtuigen/GetObjects', getParams);
            this.aanwezigCache = await response.json();
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
                throw(e);
            }
        }
        if (this.aanwezigCache?.dataset) {
            this.aanwezigCache?.dataset.sort(function compareFn(a, b) {

                const volgordeA = (a.VOLGORDE) ? a.VOLGORDE : 1000;
                const volgordeB = (b.VOLGORDE) ? b.VOLGORDE : 1000;

                if ((volgordeA - volgordeB) != 0) {
                    return volgordeA - volgordeB;
                }
                return a.REG_CALL!.localeCompare(b.REG_CALL!);
            });
        }
        return this.aanwezigCache?.dataset as HeliosAanwezigVliegtuigenDataset[];
    }

    async aanmelden(datum: DateTime, vliegtuigID: number, vliegveld: number|undefined): Promise<any> {
        const record = {
            VLIEGTUIG_ID: vliegtuigID,
            VELD_ID: vliegveld,
            DATUM: datum.year + "-" + datum.month + "-" + datum.day
        }
        return this.apiService.post('AanwezigVliegtuigen/Aanmelden', JSON.stringify(record));
    }

    async aanmeldingVerwijderen(guid: string) {
        await this.apiService.delete('AanwezigVliegtuigen/DeleteObject', {'GUID': guid});
    }

    async afmelden(vliegtuigID: number): Promise<any> {
        return this.apiService.post('AanwezigVliegtuigen/Afmelden', JSON.stringify({ VLIEGTUIG_GUID: await this.vliegtuigenService.guidVanVliegtuig(vliegtuigID) }));
    }
}
