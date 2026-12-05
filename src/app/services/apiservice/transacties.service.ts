import { Injectable, inject } from '@angular/core';
import { APIService } from './api.service';
import { LoginService } from './login.service';
import {
    HeliosTransactie,
    HeliosTransacties,
    HeliosTransactiesDataset,
} from '../../types/Helios';
import { KeyValueArray } from '../../types/Utils';
import { DateTime } from 'luxon';
import {CustomJsonSerializer} from "../../utils/Utils";
import { LedenService } from './leden.service';

@Injectable({
    providedIn: 'root'
})
export class TransactiesService {
    private readonly apiService = inject(APIService);
    private readonly ledenService = inject(LedenService);
    private readonly loginService = inject(LoginService);

    private transactiesCache: HeliosTransacties = { dataset: []};

    async getTransacties(lidID?: number, startDatum?: DateTime, eindDatum?: DateTime, vliegdag?: DateTime, max?: number): Promise<HeliosTransactiesDataset[]> {
        const getParams: KeyValueArray = {};

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        if ((this.transactiesCache != undefined) && (this.transactiesCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.transactiesCache.hash;
        }
        if (lidID && lidID >= 0) {
            getParams['LID_GUID'] = await this.ledenService.guidVanLid(lidID);
        }
        if (startDatum) {
            getParams['BEGIN_DATUM'] = startDatum.toISODate() as string;
        }
        if (eindDatum) {
            getParams['EIND_DATUM'] = eindDatum.toISODate() as string;
        }
        if (vliegdag) {
            getParams['VLIEGDAG'] = vliegdag.toISODate() as string;
        }

        if ((max) && (max > 0)) {
            getParams['MAX'] = max.toString();
        }

        try {
            const response: Response = await this.apiService.get('Transacties/GetObjects', getParams);
            this.transactiesCache = await response.json();
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
                throw(e);
            }
        }
        return this.transactiesCache?.dataset as HeliosTransactiesDataset[];
    }

    async getTransactie(guid: string): Promise<HeliosTransactie> {
        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return {};
        }
        const response: Response = await this.apiService.get('Transacties/GetObject', {'GUID': guid});
        return response.json();
    }

    async addTransactie(transactie: HeliosTransactie) {
        return this.apiService.post('Transacties/SaveObject', JSON.stringify(this.naarApiFormaat(transactie)));
    }

    async updateTransactie(transactie: HeliosTransactie) {
        return this.apiService.put('Transacties/SaveObject', JSON.stringify(this.naarApiFormaat(transactie), CustomJsonSerializer));
    }

    // TYPE_ID is een integer FK en moet als getal verstuurd worden (een <select> levert via ngModel altijd een
    // string op). BEDRAG en EENHEDEN zijn Decimal velden in de API en moeten als string verstuurd worden,
    // anders faalt de @IsDecimal() validatie op de server (die geen JSON-getal accepteert)
    private naarApiFormaat(transactie: HeliosTransactie): HeliosTransactie {
        const result: Record<string, unknown> = {...transactie};
        if (transactie.TYPE_ID !== undefined && transactie.TYPE_ID !== null) result['TYPE_ID'] = Number(transactie.TYPE_ID);
        if (transactie.BEDRAG !== undefined && transactie.BEDRAG !== null) result['BEDRAG'] = transactie.BEDRAG.toString();
        if (transactie.EENHEDEN !== undefined && transactie.EENHEDEN !== null) result['EENHEDEN'] = Number(transactie.EENHEDEN);
        return result as HeliosTransactie;
    }

    async deleteTransactie(guid: string) {
        await this.apiService.delete('Transacties/DeleteObject', {'GUID': guid});
    }
}
