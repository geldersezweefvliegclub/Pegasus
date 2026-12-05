import { Injectable, inject } from '@angular/core';
import { HeliosFacturen, HeliosFacturenDataset, HeliosFactuur } from '../../types/Helios';
import { APIService } from './api.service';
import { LedenService } from './leden.service';
import { KeyValueArray } from '../../types/Utils';
import {DateTime} from "luxon";

@Injectable({
  providedIn: 'root'
})
export class FacturenService {
  private readonly apiService = inject(APIService);
  private readonly ledenService = inject(LedenService);

  private facturenCache: HeliosFacturen = {dataset: []};      // return waarde van API call
  private teDoenCache: HeliosFacturen = {dataset: []};

  async getFacturen(Jaar: number, zoekString?: string): Promise<HeliosFacturenDataset[]> {
    const getParams: KeyValueArray = {};

    getParams['JAAR'] = Jaar

    if ((this.facturenCache != undefined) && (this.facturenCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
      getParams['HASH'] = this.facturenCache.hash;
    }

    if (zoekString) {
      getParams['SELECTIE'] = zoekString;
    }

    try {
      const response: Response = await this.apiService.get('Facturen/GetObjects', getParams);
      this.facturenCache = await response.json();
    } catch (e) {
      if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
        throw (e);
      }
    }
    return this.facturenCache?.dataset as HeliosFacturenDataset[];
  }

  async getFactuur(guid: string): Promise<HeliosFactuur> {
    const response: Response = await this.apiService.get('Facturen/GetObject', {'GUID': guid});
    return response.json();
  }

  async nogTeFactureren(Jaar: number): Promise<HeliosFacturenDataset[]> {
    const getParams: KeyValueArray = {};

    getParams['JAAR'] = Jaar

    if ((this.teDoenCache != undefined) && (this.teDoenCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
      getParams['HASH'] = this.teDoenCache.hash;
    }

    try {
      const response: Response = await this.apiService.get('Facturen/NogTeFactureren', getParams);
      this.teDoenCache = await response.json();
    } catch (e) {
      if ((e.responseCode !== 304) && (e.responseCode !== 704)) { // server bevat dezelfde starts als cache
        throw (e);
      }
    }
    return this.teDoenCache?.dataset as HeliosFacturenDataset[];
  }

  async addFactuur(factuur: HeliosFactuur) {
    return this.apiService.post('Facturen/SaveObject', JSON.stringify(this.naarApiFormaat(factuur)));
  }

  async updateFactuur(factuur: HeliosFactuur) {
    return this.apiService.put('Facturen/SaveObject', JSON.stringify(this.naarApiFormaat(factuur)));
  }

  async deleteFactuur(guid: string) {
    await this.apiService.delete('Facturen/DeleteObject', {'GUID': guid});
  }

  async restoreFactuur(guid: string) {
    await this.apiService.patch('Facturen/RestoreObject', {'GUID': guid});
  }

  async aanmakenFacturen(Jaar: number, ledenID: number[]) {

    const ledenGuid = await Promise.all(ledenID.map(id => this.ledenService.guidVanLid(id)));
    return this.apiService.post('Facturen/AanmakenFacturen', JSON.stringify({JAAR: Jaar, LID_GUID: ledenGuid}));
  }

  async uploadFactuur(guid: string) {
    const f = {GUID: guid}
    return this.apiService.post('Facturen/UploadFactuur', JSON.stringify(f));
  }

  async uploadTransactieFactuur(LidID: number, datum: DateTime) {
    const f = {LID_GUID: await this.ledenService.guidVanLid(LidID), DATUM: datum.toISODate()}
    return this.apiService.post('Facturen/UploadTransactieFactuur', JSON.stringify(f));
  }

  // NAAM komt uit GetObject/GetObjects (de naam van het lid) en mag niet meegestuurd worden (onbekende velden geven HTTP 400)
  private naarApiFormaat(factuur: HeliosFactuur & {NAAM?: string | null}): HeliosFactuur {
    const {NAAM, ...data} = factuur;
    return data;
  }
}
