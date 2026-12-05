import { Injectable, inject } from '@angular/core';
import { APIService } from './api.service';
import { HeliosTrack, HeliosTracks, HeliosTracksDataset } from '../../types/Helios';
import { KeyValueArray } from '../../types/Utils';
import { LoginService } from './login.service';
import { LedenService } from './leden.service';

@Injectable({
    providedIn: 'root'
})
export class TracksService {
    private readonly apiService = inject(APIService);
    private readonly ledenService = inject(LedenService);
    private readonly loginService = inject(LoginService);

    private tracksCache: HeliosTracks = {dataset: []};

    async getTracks(verwijderd = false, lidID?: number, max?: number): Promise<HeliosTracksDataset[]> {

        // Alleen als we onderstaande rollen nie hebben, gaan we ook geen starts proberen op te halen
        const ui = this.loginService.userInfo?.Userinfo;
        if (!ui?.isCIMT && !ui?.isInstructeur && !ui?.isBeheerder) {
            throw {beschrijving: "Niet gemachtigd om tracks te laden"};
        }

        const getParams: KeyValueArray = {};

        if ((this.tracksCache != undefined) && (this.tracksCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.tracksCache.hash;
        }
        if (lidID && lidID >= 0) {
            getParams['LID_GUID'] = await this.ledenService.guidVanLid(lidID);
        }
        if ((max) && (max > 0)) {
            getParams['MAX'] = max.toString();
        }
        if (verwijderd) {
            getParams['VERWIJDERD'] = "true";
        }
        getParams['SORT'] = 'INGEVOERD DESC';

        try {
            const response: Response = await this.apiService.get('Tracks/GetObjects', getParams);
            this.tracksCache = await response.json();
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
                throw (e);
            }
        }
        return this.tracksCache?.dataset as HeliosTracksDataset[];
    }

    async getTrack(guid: string): Promise<HeliosTrack> {

        // Alleen als we onderstaande rollen nie hebben, gaan we ook geen starts proberen op te halen
        const ui = this.loginService.userInfo?.Userinfo;
        if (!ui?.isCIMT && !ui?.isInstructeur && !ui?.isBeheerder) {
            throw {beschrijving: "Niet gemachtigd om tracks te laden"};
        }

        const response: Response = await this.apiService.get('Tracks/GetObject', {'GUID': guid});

        return response.json();
    }

    async addTrack(trk: HeliosTrack) {
        return this.apiService.post('Tracks/SaveObject', JSON.stringify(trk));
    }

    async updateTrack(trk: HeliosTrack) {
        trk.INGEVOERD = undefined;
        return this.apiService.put('Tracks/SaveObject', JSON.stringify(trk));
    }

    async deleteTrack(guid: string) {
        await this.apiService.delete('Tracks/DeleteObject', {'GUID': guid});
    }

    async restoreTrack(guid: string) {
        await this.apiService.patch('Tracks/RestoreObject', {'GUID': guid});
    }
}
