import { Injectable, inject } from '@angular/core';
import { APIService } from './api.service';
import { HeliosDocument, HeliosDocumenten, HeliosDocumentenDataset } from '../../types/Helios';
import { KeyValueArray } from '../../types/Utils';
import { StorageService } from '../storage/storage.service';
import { LoginService } from './login.service';
import { LedenService } from './leden.service';

@Injectable({
    providedIn: 'root'
})
export class DocumentenService {
    private readonly apiService = inject(APIService);
    private readonly ledenService = inject(LedenService);
    private readonly loginService = inject(LoginService);
    private readonly storageService = inject(StorageService);

    private documentenCache: HeliosDocumenten = {dataset: []};      // return waarde van API call

    constructor() {

        // We hebben misschien eerder de documenten opgehaald. Die laden we alvast
        if (this.storageService.ophalen('documenten-guid') != null) {
            this.documentenCache = this.storageService.ophalen('documenten-guid') as HeliosDocumenten;
        }
    }

    async getDocumenten(verwijderd = false, lid_id: number | undefined = undefined, groep: number | undefined = undefined): Promise<HeliosDocumentenDataset[]> {
        const getParams: KeyValueArray = {};

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        if (groep) {
            getParams['GROEPEN'] = groep;
        }

        if (lid_id) {
            getParams['LID_GUID'] = await this.ledenService.guidVanLid(lid_id);
        }

        if (verwijderd) {
            getParams['VERWIJDERD'] = "true";
        }

        if ((this.documentenCache != undefined)  && (this.documentenCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.documentenCache.hash;
        }

        try {
            const response: Response = await this.apiService.get('Documenten/GetObjects', getParams);
            this.documentenCache = await response.json();
            this.storageService.opslaan('documenten-guid', this.documentenCache);
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
                throw(e);
            }
        }
        return this.documentenCache?.dataset as HeliosDocumentenDataset[];
    }

    async getDocument(guid: string): Promise<HeliosDocument> {
        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return {};
        }
        const response: Response = await this.apiService.get('Documenten/GetObject', {'GUID': guid});
        return response.json();
    }

    async addDocument(doc: HeliosDocument) {
        return this.apiService.post('Documenten/SaveObject', JSON.stringify(this.naarApiFormaat(doc)));
    }

    async updateDocument(doc: HeliosDocument) {
        return this.apiService.put('Documenten/SaveObject', JSON.stringify(this.naarApiFormaat(doc)));
    }

    async deleteDocument(guid: string) {
        await this.apiService.delete('Documenten/DeleteObject', {'GUID': guid});
    }

    async restoreDocument(guid: string) {
        await this.apiService.patch('Documenten/RestoreObject', {'GUID': guid});
    }

    // DATUM (aanmaakdatum) bepaalt Helios.js zelf, GROEP (omschrijving van de groep) komt uit GetObjects.
    // Deze velden mogen niet meegestuurd worden (onbekende velden geven HTTP 400)
    private naarApiFormaat(doc: HeliosDocument & {DATUM?: string; GROEP?: string}): HeliosDocument {
        const {DATUM, GROEP, ...data} = doc;
        return data;
    }
}
