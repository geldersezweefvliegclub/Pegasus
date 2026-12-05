import { Injectable, inject } from '@angular/core';
import { HeliosTypesGroep, HeliosTypesGroepen } from '../../types/Helios';
import { BehaviorSubject } from 'rxjs';
import { APIService } from './api.service';
import { LoginService } from './login.service';
import { StorageService } from '../storage/storage.service';
import { KeyValueArray } from '../../types/Utils';

@Injectable({
    providedIn: 'root'
})

export class TypesGroepenService {
    private readonly apiService = inject(APIService);
    private readonly loginService = inject(LoginService);
    private readonly storageService = inject(StorageService);

    private typesGroepenCache: HeliosTypesGroepen = {dataset: []};        // return waarde van API call
    private typesGroepenStore = new BehaviorSubject(this.typesGroepenCache.dataset);

    // afgeleid van bovenstaande variabelen, moet daarom na de declaratie ervan staan
    public readonly typesGroepenChange = this.typesGroepenStore.asObservable();      // nieuwe aanwezigheid beschikbaar

    constructor() {

        // We hebben misschien eerder de types groepen opgehaald. Die gebruiken we totdat de API ze heeft opgehaald
        const opgeslagen = this.storageService.ophalen<HeliosTypesGroepen>('typesGroepen-guid');
        if (opgeslagen) {
            this.typesGroepenCache = opgeslagen;
            this.typesGroepenStore.next(this.typesGroepenCache.dataset!)    // afvuren event met opgeslagen groepen dataset
        }
    }

    async getTypesGroepen(): Promise<HeliosTypesGroep[]> {
        const getParams: KeyValueArray = {};

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        if ((this.typesGroepenCache != undefined) && (this.typesGroepenCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.typesGroepenCache.hash;
        }

        try {
            const response = await this.apiService.get('TypesGroepen/GetObjects', getParams);
            this.typesGroepenCache = await response.json();
            this.storageService.opslaan('typesGroepen-guid', this.typesGroepenCache);
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
                throw(e);
            }
        }
        return this.typesGroepenCache?.dataset as HeliosTypesGroep[];
    }
}
