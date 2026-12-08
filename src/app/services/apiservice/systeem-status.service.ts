import { Injectable, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { APIService } from './api.service';
import { LoginService } from './login.service';
import { HeliosSysteemStatus, HeliosSysteemStatusDataset } from '../../types/Helios';

// Volgt voor de beheerder iedere minuut of alle applicaties goed werken (Helios.js SysteemStatus/GetBoolStatus,
// op basis van de heartbeats op MQTT). Voor andere gebruikers wordt er niets opgehaald en is de status altijd goed
@Injectable({
    providedIn: 'root'
})
export class SysteemStatusService {
    private readonly apiService = inject(APIService);
    private readonly loginService = inject(LoginService);

    private ophaalTimer: number | undefined;                       // iedere minuut ophalen, alleen voor de beheerder
    private systeemGoedStore = new BehaviorSubject<boolean>(true);

    // afgeleid van bovenstaande variabelen, moet daarom na de declaratie ervan staan
    public readonly systeemGoedChange = this.systeemGoedStore.asObservable();   // true = alles goed

    constructor() {
        // service leeft net zo lang als de app, dit abonnement hoeft nooit opgezegd te worden
        this.loginService.inloggenSucces.subscribe(() => this.start());
    }

    // true als alle applicaties goed werken: geen fout gemeld en niet gestopt
    async getBoolStatus(): Promise<boolean> {
        const response: Response = await this.apiService.get('SysteemStatus/GetBoolStatus');
        return (await response.json()) === true;
    }

    // per applicatie de laatste heartbeat (SysteemStatus/GetSystemStatus)
    async getSystemStatus(): Promise<HeliosSysteemStatusDataset[]> {
        const response: Response = await this.apiService.get('SysteemStatus/GetSystemStatus');
        const status: HeliosSysteemStatus = await response.json();
        return status.dataset ?? [];
    }

    // wist alle ontvangen heartbeats (alleen beheerder), daarna de status opnieuw ophalen
    async resetSystemStatus(): Promise<void> {
        await this.apiService.post('SysteemStatus/ResetSystemStatus', '');
        await this.ophalen();
    }

    // alleen de beheerder ziet de systeemstatus (hartje in Pegasus)
    isBeheerder(): boolean {
        return this.loginService.userInfo?.Userinfo?.isBeheerder === true;
    }

    // na (opnieuw) inloggen: alleen voor de beheerder direct ophalen en daarna iedere minuut
    private start(): void {
        clearInterval(this.ophaalTimer);
        this.ophaalTimer = undefined;

        if (!this.isBeheerder()) {
            this.systeemGoedStore.next(true);
            return;
        }
        this.ophalen();
        this.ophaalTimer = window.setInterval(() => this.ophalen(), 1000 * 60);
    }

    private async ophalen(): Promise<void> {
        // uitgelogd of geen beheerder meer: stoppen
        if (!this.loginService.isIngelogd() || !this.isBeheerder()) {
            clearInterval(this.ophaalTimer);
            this.ophaalTimer = undefined;
            this.systeemGoedStore.next(true);
            return;
        }

        try {
            this.systeemGoedStore.next(await this.getBoolStatus());
        } catch {
            this.systeemGoedStore.next(false);          // status niet op te halen: dan is er ook iets mis
        }
    }
}
