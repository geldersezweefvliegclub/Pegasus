import { Injectable, inject } from '@angular/core';
import { APIService } from './api.service';
import {
  HeliosBehaaldeProgressie,
  HeliosBehaaldeProgressieDataset,
  HeliosDagRapport,
  HeliosProgressie,
  HeliosProgressieBoom,
  HeliosProgressieKaartDataset,
} from '../../types/Helios';
import { KeyValueArray } from '../../types/Utils';
import { LoginService } from './login.service';
import { LedenService } from './leden.service';

@Injectable({
    providedIn: 'root'
})
export class ProgressieService {
    private readonly apiService = inject(APIService);
    private readonly ledenService = inject(LedenService);
    private readonly loginService = inject(LoginService);

    private progressieCache: HeliosBehaaldeProgressie = { dataset: []};  // return waarde van API call
    private kaartCache: HeliosProgressieKaartDataset[] = [];             // return waarde van API call
    private boom: HeliosProgressieBoom[] = [];

    async getProgressiesLid(lidID:number, comptentiesIDs?: string): Promise<HeliosBehaaldeProgressieDataset[]> {
        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        const getParams: KeyValueArray = {};
        getParams['LID_GUID'] = await this.ledenService.guidVanLid(lidID);

        if ((this.progressieCache != undefined)  && (this.progressieCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.progressieCache.hash;
        }
        if (comptentiesIDs) {
            getParams['IN'] = comptentiesIDs;
        }

        try {
            const response = await this.apiService.get('Progressie/GetObjects', getParams);
            this.progressieCache = await response.json();
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) {  // er is geen nieuwe starts
                throw(e);
            }
        }
        return this.progressieCache?.dataset as [];
    }

    async getProgressie(guid: string): Promise<HeliosBehaaldeProgressieDataset> {
        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return {};
        }
        const response: Response = await this.apiService.get('Progressie/GetObject', {'GUID': guid});
        return await response.json();
    }

    async addProgressie(progressie: HeliosProgressie):Promise<HeliosBehaaldeProgressieDataset> {
        return this.apiService.post('Progressie/SaveObject', JSON.stringify(progressie));
    }

    async updateProgressie(dr: HeliosDagRapport) {
        return this.apiService.put('Progressie/SaveObject', JSON.stringify(dr));
    }

    async deleteProgressie(guid: string) {
        await this.apiService.delete('Progressie/DeleteObject', {'GUID': guid});
    }

    async restoreProgressie(guid: string) {
        await this.apiService.patch('Progressie/RestoreObject', {'GUID': guid});
    }

    async getBoom(lidID:number): Promise<HeliosProgressieBoom[]> {
        const getParams: KeyValueArray = {};
        getParams['LID_GUID'] = await this.ledenService.guidVanLid(lidID);

        // starttoren heeft geen progressie nodig
        if (this.loginService.userInfo?.Userinfo!.isStarttoren) {
            return [];
        }

        const response:Response = await this.apiService.get('Progressie/ProgressieBoom', getParams);
        this.boom = await response.json();

        return this.boom as HeliosProgressieBoom[];
    }

    async getProgressieKaart(lidID:number):Promise<HeliosProgressieKaartDataset[]> {
        const getParams: KeyValueArray = {};
        getParams['LID_GUID'] = await this.ledenService.guidVanLid(lidID);

        // starttoren heeft geen progressie nodig
        if (this.loginService.userInfo?.Userinfo!.isStarttoren) {
            return [];
        }

        const response: Response = await this.apiService.get('Progressie/ProgressieKaart', getParams);
        this.kaartCache = await response.json();

        return this.kaartCache;
    }
}
