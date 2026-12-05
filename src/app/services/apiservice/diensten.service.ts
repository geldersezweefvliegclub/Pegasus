import { Injectable, inject } from '@angular/core';
import {
  HeliosDienst,
  HeliosDiensten,
  HeliosDienstenDataset,
  HeliosDienstenTotaal,
  HeliosTracksDataset,
} from '../../types/Helios';
import { APIService } from './api.service';
import { KeyValueArray } from '../../types/Utils';
import { DateTime } from 'luxon';
import { BehaviorSubject } from 'rxjs';
import { SharedService } from '../shared/shared.service';
import { CustomJsonSerializer, getBeginEindDatumVanMaand } from '../../utils/Utils';
import { debounceTime } from 'rxjs/operators';
import { LoginService } from './login.service';
import { LedenService } from './leden.service';

@Injectable({
    providedIn: 'root'
})

export class DienstenService {
    private readonly apiService = inject(APIService);
    private readonly ledenService = inject(LedenService);
    private readonly loginService = inject(LoginService);
    private readonly sharedService = inject(SharedService);

    private dienstenCache: HeliosDiensten = { dataset: []};     // return waarde van API call
    private totalenCache: HeliosDienstenTotaal[] = [];          // return waarde van API call
    private datum: DateTime = DateTime.now();                  // de gekozen dag
    private dienstenStore = new BehaviorSubject(this.dienstenCache.dataset);

    // afgeleid van bovenstaande variabelen, moet daarom na de declaratie ervan staan
    public readonly dienstenChange = this.dienstenStore.asObservable();      // nieuw rooster beschikbaar

    constructor() {
        const loginService = this.loginService;

        // de datum zoals die in de kalender gekozen is
        // service leeft net zo lang als de app, dit abonnement hoeft nooit opgezegd te worden
        this.sharedService.kalenderMaandChange.subscribe(datum => {
            this.datum = DateTime.fromObject({
                year: datum.year,
                month: datum.month,
                day: 1
            });

            // we kunnen alleen starts ophalen als we ingelogd zijn, en starttoren heeft niets nodig
            if (this.loginService.isIngelogd() && (!this.loginService.userInfo?.Userinfo!.isStarttoren)) {
                const beginEindDatum = getBeginEindDatumVanMaand(this.datum.month, this.datum.year);

                this.getDiensten(beginEindDatum.begindatum, beginEindDatum.einddatum).then(() => {
                    this.dienstenStore.next(this.dienstenCache.dataset)    // afvuren event
                });
            }
        });

        // Als diensten zijn toegevoegd, dan moeten we overzicht opnieuw ophalen
        // Niet meteen opvragen, maar bundelen en 1 keer opvragen
        this.sharedService.heliosEventFired.pipe(debounceTime(500)).subscribe(ev => {
            if (ev.tabel == "Diensten") {
                const beginEindDatum = getBeginEindDatumVanMaand(this.datum.month, this.datum.year);

                this.getDiensten(beginEindDatum.begindatum, beginEindDatum.einddatum).then(() => {
                    this.dienstenStore.next(this.dienstenCache.dataset)    // afvuren event
                });
            }
        });

        // nadat we ingelogd zijn kunnen we de diensten ophalen, starttoren heeft niets nodig
        if ((!this.loginService.userInfo?.Userinfo!.isStarttoren)) {
            loginService.inloggenSucces.subscribe(() => {
                const beginEindDatum = getBeginEindDatumVanMaand(this.datum.month, this.datum.year);

                this.getDiensten(beginEindDatum.begindatum, beginEindDatum.einddatum).then(() => {
                    this.dienstenStore.next(this.dienstenCache.dataset)    // afvuren event
                });
            });
        }
    }

    async getDiensten(startDatum: DateTime, eindDatum: DateTime, dienstType?: number, lidID?: number): Promise<HeliosDienstenDataset[]> {
        const getParams: KeyValueArray = {};
        getParams['BEGIN_DATUM'] = startDatum.toISODate() as string;
        getParams['EIND_DATUM'] = eindDatum.toISODate() as string;

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        if ((this.dienstenCache != undefined)  && (this.dienstenCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.dienstenCache.hash;
        }
        if (lidID != undefined) {
            getParams['LID_GUID'] = await this.ledenService.guidVanLid(lidID);
        }
        if (dienstType != undefined) {
            getParams['TYPES'] = dienstType.toString();
        }

        try {
            const response: Response = await this.apiService.get('Diensten/GetObjects', getParams);
            this.dienstenCache = await response.json();
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
                throw(e);
            }
        }
        return this.dienstenCache?.dataset as HeliosTracksDataset[];
    }

    async getTotalen(jaar: number, lidID?: number): Promise<HeliosDienstenTotaal[]> {
        const getParams: KeyValueArray = {};
        getParams['JAAR'] = jaar.toString();

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        if (lidID) {
            getParams['LID_GUID'] = await this.ledenService.guidVanLid(lidID);
        }

        try {
            const response: Response = await this.apiService.get('Diensten/TotaalDiensten', getParams);

            this.totalenCache = await response.json();
            return this.totalenCache;

        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
                throw(e);
            }
        }
        return [];
    }

    async addDienst(dienst: HeliosDienst) {
        return this.apiService.post('Diensten/SaveObject', JSON.stringify(dienst));
    }

    async updateDienst(dienst: HeliosDienst) {
        // ROOSTER_ID mag niet gewijzigd worden, de overige velden komen uit GetObjects en kunnen niet opgeslagen worden
        const {ROOSTER_ID, INGEVOERD_DOOR, INGEVOERD_DOOR_ID, NAAM, TYPE_DIENST, UITBETAALD, ...data} = dienst as HeliosDienst & Partial<HeliosDienstenDataset>;
        return this.apiService.put('Diensten/SaveObject', JSON.stringify(data, CustomJsonSerializer));
    }

    async deleteDienst(guid: string) {
        await this.apiService.delete('Diensten/DeleteObject', {'GUID': guid});
    }

    async restoreDienst(guid: string) {
        await this.apiService.patch('Diensten/RestoreObject', {'GUID': guid});
    }
}
