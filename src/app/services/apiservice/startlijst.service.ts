import { Injectable, inject } from '@angular/core';
import { APIService } from './api.service';

import {
  HeliosLogboek,
  HeliosLogboekDataset,
  HeliosLogboekTotalen,
  HeliosRecency,
  HeliosStart,
  HeliosStartDataset,
  HeliosStarts,
  HeliosVliegdagen,
  HeliosVliegtuigLogboek,
  HeliosVliegtuigLogboekDataset,
  HeliosVliegtuigLogboekTotalen,
} from '../../types/Helios';
import { KeyValueArray } from '../../types/Utils';
import { DateTime } from 'luxon';
import { LoginService } from './login.service';
import { CustomJsonSerializer, naarApiTijd } from '../../utils/Utils';
import { LedenService } from './leden.service';
import { VliegtuigenService } from './vliegtuigen.service';

type parameters = Record<string, string>;

@Injectable({
    providedIn: 'root'
})
export class StartlijstService {
    private readonly apiService = inject(APIService);
    private readonly vliegtuigenService = inject(VliegtuigenService);
    private readonly ledenService = inject(LedenService);
    private readonly loginService = inject(LoginService);

    private startsCache: HeliosStarts = { dataset: []};                      // return waarde van API call
    private vliegdagenCache: HeliosVliegdagen = { dataset: []};              // return waarde van API call
    private logboekCache: HeliosLogboek = { dataset: []};                    // return waarde van API call logboek vlieger
    private vliegtuigLogboekCache: HeliosVliegtuigLogboek = { dataset: []};  // return waarde van API call
    private logboekTotalen: HeliosLogboekTotalen | null = null;         // totalen logboek voor vlieger
    private vliegtuigLogboekTotalen: HeliosVliegtuigLogboekTotalen;

    async getVliegdagen(startDatum: DateTime, eindDatum: DateTime): Promise<[]> {
        const getParams: parameters = {};
        getParams['BEGIN_DATUM'] = startDatum.toISODate() as string;
        getParams['EIND_DATUM'] = eindDatum.toISODate() as string;

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        // starttoren heeft geen vliegdagen nodig
        if (this.loginService.userInfo?.Userinfo!.isStarttoren) {
            return [];
        }

        try {
            const response: Response = await this.apiService.get('Startlijst/GetVliegDagen',
                getParams
            );

            this.vliegdagenCache = await response.json();

        } catch (e) {
            if (e.responseCode !== 404) { // er is geen starts
                throw(e);
            }
        }
        return this.vliegdagenCache?.dataset as [];
    }

    async getLogboek(id: number, startDatum: DateTime, eindDatum: DateTime, maxRecords?: number): Promise<HeliosLogboekDataset[]> {
        const getParams: parameters = {};

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        // starttoren heeft geen logboek nodig
        if (this.loginService.userInfo?.Userinfo!.isStarttoren) {
            return [];
        }

        if ((this.logboekCache != undefined)  && (this.logboekCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.logboekCache.hash;
        }

        getParams['LID_GUID'] = await this.ledenService.guidVanLid(id);
        getParams['BEGIN_DATUM'] = startDatum.toISODate() as string;
        getParams['EIND_DATUM'] = eindDatum.toISODate() as string;

        if (maxRecords) {
            getParams['MAX'] = maxRecords.toString();
        }

        try {
            const response: Response = await this.apiService.get('Startlijst/GetLogboek', getParams);
            this.logboekCache = await response.json();
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)  && (e.responseCode !== 404)) { // er is geen starts, of starts is ongewijzigd
                throw(e);
            }
        }
        return this.logboekCache?.dataset as HeliosLogboekDataset[];
    }

    async getLogboekTotalen(id: number, jaar:number): Promise<HeliosLogboekTotalen> {
        type parameters = Record<string, string>;

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return {};
        }

        // starttoren heeft geen logboek totalen nodig
        if (this.loginService.userInfo?.Userinfo!.isStarttoren) {
            return {};
        }

        const getParams: parameters = {};
        getParams['LID_GUID'] = await this.ledenService.guidVanLid(id);
        getParams['JAAR'] = jaar.toString();

        const response: Response = await this.apiService.get('Startlijst/GetLogboekTotalen', getParams);

        this.logboekTotalen = await response.json();
        return this.logboekTotalen as HeliosLogboekTotalen;
    }

    async getVliegtuigLogboek(id: number, startDatum: DateTime, eindDatum: DateTime, limit?: number): Promise<HeliosVliegtuigLogboekDataset[]> {
        const getParams: parameters = {};
        getParams['GUID'] = await this.vliegtuigenService.guidVanVliegtuig(id);
        getParams['BEGIN_DATUM'] = startDatum.toISODate() as string;
        getParams['EIND_DATUM'] = eindDatum.toISODate() as string;

        if (limit) {
            getParams['START'] = "0"
            getParams['MAX'] = limit.toString();
        }

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        try {
            const response: Response = await this.apiService.get('Startlijst/GetVliegtuigLogboek',
                getParams
            );

            this.vliegtuigLogboekCache = await response.json();

        } catch (e) {
            if (e.responseCode !== 404) { // er is geen starts
                throw(e);
            }
        }
        return this.vliegtuigLogboekCache?.dataset as [];
    }

    async getVliegtuigLogboekTotalen(id: number, jaar:number): Promise<HeliosVliegtuigLogboekTotalen> {
        const getParams: parameters = {};
        getParams['GUID'] = await this.vliegtuigenService.guidVanVliegtuig(id);
        getParams['JAAR'] = jaar.toString();

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return {};
        }

        const response: Response = await this.apiService.get('Startlijst/GetVliegtuigLogboekTotalen',
            getParams
        );

        this.vliegtuigLogboekTotalen = await response.json();
        return this.vliegtuigLogboekTotalen;
    }

    async getStarts(verwijderd = false, startDatum: DateTime, eindDatum: DateTime, zoekString?: string, params: KeyValueArray = {}): Promise< HeliosStartDataset[]> {
        const getParams: KeyValueArray = params;

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        if ((this.startsCache != undefined)  && (this.startsCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.startsCache.hash;
        }

        getParams['BEGIN_DATUM'] = startDatum.toISODate() as string;
        getParams['EIND_DATUM'] = eindDatum.toISODate() as string;

        if (zoekString) {
            getParams['SELECTIE'] = zoekString;
        }

        if (verwijderd) {
            getParams['VERWIJDERD'] = "true";
        }

        try {
            const response: Response = await this.apiService.get('Startlijst/GetObjects', getParams );
            this.startsCache = await response.json();
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
                throw(e);
            }
        }
        return this.startsCache?.dataset as [];
    }

    // De start met dit ID (Flarm.js kent alleen het START_ID). Helios.js zoekt niet op ID, dus zoeken we hem in de
    // starts van vandaag: Flarm gegevens zijn altijd van vandaag
    async getStartDetails(id: number): Promise< HeliosStartDataset | undefined> {
        const getParams: KeyValueArray = {};

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return;
        }

        getParams['DATUM'] = DateTime.now().toISODate() as string;

        try {
            const response: Response = await this.apiService.get('Startlijst/GetObjects', getParams );
            const obj = await response.json();
            return obj.dataset.find((s: HeliosStartDataset) => s.ID === id);
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
                throw (e);
            }
        }
    }

    async getStart(guid: string): Promise<HeliosStart> {
        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return {};
        }
        const response: Response = await this.apiService.get('Startlijst/GetObject', {'GUID': guid});
        return response.json();
    }

    async getRecency(lidID: number, datum?: DateTime): Promise<HeliosRecency> {
        const getParams: KeyValueArray = {};
        getParams['VLIEGER_GUID'] = await this.ledenService.guidVanLid(lidID);

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return {};
        }

        // starttoren heeft geen recency nodig
        if (this.loginService.userInfo?.Userinfo!.isStarttoren) {
            return {};
        }

        if (datum) {
            getParams['DATUM'] = datum.toISODate() as string;
        }

        const response: Response = await this.apiService.get('Startlijst/GetRecency', getParams);
        return response.json();
    }

    async addStart(start: HeliosStart) {
        return this.apiService.post('Startlijst/SaveObject', JSON.stringify(this.naarApiFormaat(start)));
    }

    async updateStart(start: HeliosStart) {
        return this.apiService.put('Startlijst/SaveObject', JSON.stringify(this.naarApiFormaat(start), CustomJsonSerializer));
    }

    async deleteStart(guid: string) {
        await this.apiService.delete('Startlijst/DeleteObject', {'GUID': guid});
    }

    async restoreStart(guid: string) {
        await this.apiService.patch('Startlijst/RestoreObject', {'GUID': guid});
    }

    async startTijd(guid: string, datum: string, tijd: string) {
        return this.apiService.put('Startlijst/SaveObject', JSON.stringify({GUID: guid, STARTTIJD: naarApiTijd(datum, tijd)}));
    }

    async landingsTijd(guid: string, datum: string, tijd: string) {
        return this.apiService.put('Startlijst/SaveObject', JSON.stringify({GUID: guid, LANDINGSTIJD: naarApiTijd(datum, tijd)}));
    }

    // DAGNUMMER bepaalt Helios.js zelf en mag niet meegestuurd worden (onbekende velden geven HTTP 400)
    private naarApiFormaat(start: HeliosStart & {DAGNUMMER?: number}): HeliosStart {
        const {DAGNUMMER, ...data} = start;
        if (data.STARTTIJD !== undefined) data.STARTTIJD = naarApiTijd(data.DATUM, data.STARTTIJD) as string;
        if (data.LANDINGSTIJD !== undefined) data.LANDINGSTIJD = naarApiTijd(data.DATUM, data.LANDINGSTIJD) as string;
        return data;
    }
}
