import { Injectable, inject } from '@angular/core';
import { APIService } from './api.service';
import { HeliosJournaal, HeliosJournaalDataset, HeliosJournaals } from '../../types/Helios';
import { KeyValueArray } from '../../types/Utils';
import { DateTime } from 'luxon';
import { VliegtuigenService } from './vliegtuigen.service';

export interface journaalFilter {
    alleenVliegtuigen: boolean;
    alleenRollend: boolean;

    selectedRollend: number[];
    selectedCategorie: number[];
    selectedStatus: number[];
    selectedVliegtuigen: number[];
}

@Injectable({
    providedIn: 'root'
})
export class JournaalService {
    private readonly apiService = inject(APIService);
    private readonly vliegtuigenService = inject(VliegtuigenService);

    private meldingenCache: HeliosJournaals = {dataset: []};

    async getJournaals(filter: journaalFilter, startDatum: DateTime, eindDatum: DateTime, zoekString?: string, verwijderd = false): Promise<HeliosJournaalDataset[]> {
        const getParams: KeyValueArray = {};

        getParams['BEGIN_DATUM'] = startDatum.toISODate() as string;
        getParams['EIND_DATUM'] = eindDatum.toISODate() as string;

        if ((this.meldingenCache != undefined) && (this.meldingenCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.meldingenCache.hash;
        }

        if (filter.selectedVliegtuigen.length > 0) {
            getParams['VLIEGTUIG_GUID'] = (await Promise.all(filter.selectedVliegtuigen.map(id => this.vliegtuigenService.guidVanVliegtuig(id)))).join(',');
        }

        if (filter.selectedRollend.length > 0) {
            getParams['ROLLEND_ID']  = filter.selectedRollend.join(',');
        }

        if (filter.selectedStatus.length > 0) {
            getParams['STATUS_ID']  = filter.selectedStatus.join(',');
        }

        if (filter.selectedCategorie.length > 0) {
            getParams['CATEGORIE_ID']  = filter.selectedCategorie.join(',');
        }

        if (filter.alleenVliegtuigen) {
            getParams['VLIEGEND']  = true;
        }

        if (filter.alleenRollend) {
            getParams['ROLLEND']  = true;
        }

        if (zoekString) {
            getParams['SELECTIE'] = zoekString;
        }

        if (verwijderd) {
            getParams['VERWIJDERD'] = "true";
        }

        try {
            const response: Response = await this.apiService.get('Journaal/GetObjects', getParams);
            this.meldingenCache = await response.json();
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
                throw (e);
            }
        }
        return this.meldingenCache?.dataset as HeliosJournaalDataset[];
    }

    async getJournaal(guid: string): Promise<HeliosJournaal> {
        const response: Response = await this.apiService.get('Journaal/GetObject', {'GUID': guid});
        return response.json();
    }

    async addJournaal(melding: HeliosJournaal) {
        return this.apiService.post('Journaal/SaveObject', JSON.stringify(melding));
    }

    async updateJournaal(melding: HeliosJournaal) {
        return this.apiService.put('Journaal/SaveObject', JSON.stringify(melding));
    }

    async deleteJournaal(guid: string) {
        await this.apiService.delete('Journaal/DeleteObject', {'GUID': guid});
    }

    async restoreJournaal(guid: string) {
        await this.apiService.patch('Journaal/RestoreObject', {'GUID': guid});
    }
}
