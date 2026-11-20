import { Injectable, inject } from '@angular/core';
import { APIService } from './api.service';
import { DateTime } from 'luxon';
import { ErrorMessage, KeyValueArray } from '../../types/Utils';
import { HeliosDagInfo, HeliosDagInfoDagen, HeliosDagInfosDataset, HeliosRoosterDataset } from '../../types/Helios';
import { BehaviorSubject } from 'rxjs';
import { SharedService } from '../shared/shared.service';
import { LoginService } from './login.service';
import { RoosterService } from './rooster.service';
import { CustomJsonSerializer } from '../../utils/Utils';

@Injectable({
    providedIn: 'root'
})
export class DaginfoService {
    public dagInfo: HeliosDagInfo = {};             // hier kunnen de componenten de daginfo ophalen (bijv start invoer)

    private readonly apiService = inject(APIService);
    private readonly loginService = inject(LoginService);
    private readonly sharedService = inject(SharedService);
    private readonly roosterService = inject(RoosterService);

    private dagInfoTotaalCache: HeliosDagInfoDagen = { dataset: []}; // return waarde van API call
    private dagenCache: HeliosDagInfoDagen = { dataset: []};         // return waarde van API call
    private datum: DateTime = DateTime.now();      // de gekozen dag
    private dagInfoStore = new BehaviorSubject(this.dagInfo);
    private dagInfoFoutStore = new BehaviorSubject<ErrorMessage | undefined>(undefined);

    // afgeleid van bovenstaande variabelen, moet daarom na de declaratie ervan staan
    public readonly dagInfoChange = this.dagInfoStore.asObservable();      // nieuwe dagInfo beschikbaar
    public readonly dagInfoFoutChange = this.dagInfoFoutStore.asObservable();  // ophalen mislukt (niet: geen daginfo voor die dag)

    constructor() {

        // de datum zoals die in de kalender gekozen is
        // service leeft net zo lang als de app, dit abonnement hoeft nooit opgezegd te worden
        this.sharedService.ingegevenDatum.subscribe(datum => {
            this.datum = DateTime.fromObject({
                year: datum.year,
                month: datum.month,
                day: datum.day
            });

            this.getDagInfo(undefined, this.datum).then(() => {
                this.dagInfoFoutStore.next(undefined);
                this.dagInfoStore.next(this.dagInfo)    // afvuren event
            }).catch((e: ErrorMessage) => {
                // geen lege daginfo met rooster gegevens tonen alsof er niets is ingevoerd: leeg formulier en de fout
                this.dagInfo = {DATUM: this.datum.toISODate() as string};
                this.dagInfoFoutStore.next(e);
                this.dagInfoStore.next(this.dagInfo);
            });
        });
    }

    // haal op, op welke dag er daginfo ingevoerd is
    async getDagen(startDatum: DateTime, eindDatum: DateTime): Promise<HeliosDagInfosDataset[]> {

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        const getParams: KeyValueArray = {};
        getParams['BEGIN_DATUM'] = startDatum.toISODate() as string;
        getParams['EIND_DATUM'] = eindDatum.toISODate() as string;

        try {
            const response: Response = await this.apiService.get('Daginfo/GetObjects', getParams);

            this.dagenCache = await response.json();

        } catch (e) {
            if (e.responseCode !== 404) {       // er is geen starts
                throw(e);
            }
            return [];
        }
        return this.dagenCache?.dataset as [];
    }

    async getDagInfoDagen(verwijderd = false, startDatum: DateTime, eindDatum: DateTime, zoekString?: string, params: KeyValueArray = {}): Promise<HeliosDagInfosDataset[]> {
        const getParams: KeyValueArray = params;

        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return [];
        }

        if ((this.dagInfoTotaalCache != undefined)  && (this.dagInfoTotaalCache.hash != undefined)) { // we hebben eerder de lijst opgehaald
            getParams['HASH'] = this.dagInfoTotaalCache.hash;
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
            const response: Response = await this.apiService.get('Daginfo/GetObjects', getParams);
            this.dagInfoTotaalCache = await response.json();
        } catch (e) {
            if ((e.responseCode !== 304) && (e.responseCode !== 704)) {       // server bevat dezelfde starts als cache
                throw(e);
            }
        }
        return this.dagInfoTotaalCache?.dataset as [];
    }

    // haal de daginfo op van een enkele dag
    private async getDagInfo(id: number | undefined, datum: DateTime | undefined): Promise<HeliosDagInfo> {
        // kunnen alleen data ophalen als we ingelogd zijn
        if (!this.loginService.isIngelogd()) {
            return {};
        }

        try {
            // we halen de starts op met een ID
            if (id) {
                const response: Response = await this.apiService.get('Daginfo/GetObject', {'ID': id.toString()});
                this.dagInfo = await response.json();
            }

            // we halen de starts op met een datum (hebben geen ID nodig)
            if (datum) {
                const response: Response = await this.apiService.get('Daginfo/GetObject', {'DATUM': datum.toISODate() as string});
                this.dagInfo = await response.json();
            }
            return this.dagInfo;
        } catch (e) {
            // alleen 404 betekent 'geen daginfo voor deze dag', dan een lege daginfo op basis van het rooster.
            // Andere fouten (geen rechten, server fout, geen verbinding) niet verbergen
            if ((e as ErrorMessage).responseCode !== 404) {
                throw e;
            }
            const rooster: HeliosRoosterDataset[] = await this.roosterService.getRooster(this.datum, this.datum);
            this.dagInfo = {
                DATUM: this.datum.toISODate() as string,
                DDWV: (rooster.length > 0) ? rooster[0].DDWV : false,
                CLUB_BEDRIJF: (rooster.length > 0) ? rooster[0].CLUB_BEDRIJF : false,
                VELD_ID: undefined,
                STARTMETHODE_ID: undefined,
                VLIEGBEDRIJF: "",
                METEO: "",
                INCIDENTEN: "",
                ROLLENDMATERIEEL: "",
                VLIEGENDMATERIEEL: "",
                VERSLAG: "",
                DIENSTEN: ""
            };
            return this.dagInfo;
        }
    }

    // opslaan van een nieuw daginfo record
    async addDagInfo(daginfo: HeliosDagInfo) {
        const response: Response = await this.apiService.post('Daginfo/SaveObject', JSON.stringify(daginfo));

        // opslaan als class variable en fire event
        response.clone().json().then((di) => {
            this.dagInfo = di;
            this.dagInfoStore.next(this.dagInfo)
        });
        return response.json();
    }

    // update een bestaand daginfo record
    async updateDagInfo(daginfo: HeliosDagInfo) {
        const response: Response = await this.apiService.put('Daginfo/SaveObject', JSON.stringify(daginfo, CustomJsonSerializer));

        // opslaan als class variable en fire event
        response.clone().json().then((di) => {
            this.dagInfo = di;
            this.dagInfoStore.next(this.dagInfo)
        });
        return response.json();
    }
}
