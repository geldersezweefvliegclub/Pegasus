import { Injectable, inject } from '@angular/core';
import { APIService } from './api.service';
import { HeliosToegangsrecht, HeliosToegangsrechten } from '../../types/Helios';
import { KeyValueArray } from '../../types/Utils';

// Toegangsrechten (ref_permissie): welke rol of welk lidtype welk endpoint van Helios.js mag gebruiken.
// Geen cache: het beheerscherm moet altijd de actuele stand tonen
@Injectable({
    providedIn: 'root'
})
export class ToegangsrechtenService {
    private readonly apiService = inject(APIService);

    // toegangsrechten ophalen, verwijderd = true geeft alleen de verwijderde records
    async getToegangsrechten(verwijderd = false): Promise<HeliosToegangsrecht[]> {
        const getParams: KeyValueArray = {};
        if (verwijderd) {
            getParams['VERWIJDERD'] = "true";
        }
        const response = await this.apiService.get('Permissie/GetObjects', getParams);
        const toegangsrechten: HeliosToegangsrechten = await response.json();
        return toegangsrechten.dataset ?? [];
    }

    // alle endpoints van Helios.js (bijv Leden.UpdateObject) en per module een wildcard (bijv Leden.*)
    async getEndpoints(): Promise<string[]> {
        const response = await this.apiService.get('Permissie/GetEndpoints');
        return response.json();
    }

    async addToegangsrecht(rolId: number, endpoint: string): Promise<HeliosToegangsrecht> {
        const response = await this.apiService.post('Permissie/SaveObject', JSON.stringify({ROL_ID: rolId, ENDPOINT: endpoint}));
        return response.json();
    }

    async deleteToegangsrecht(id: number): Promise<void> {
        await this.apiService.delete('Permissie/DeleteObject', {'ID': id.toString()});
    }

    async restoreToegangsrecht(id: number): Promise<void> {
        await this.apiService.patch('Permissie/RestoreObject', {'ID': id.toString()});
    }
}
