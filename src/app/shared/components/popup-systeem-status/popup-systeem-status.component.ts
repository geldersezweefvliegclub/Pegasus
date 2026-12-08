import { Component, inject, viewChild } from '@angular/core';
import { DateTime } from 'luxon';
import { ModalComponent } from '../modal/modal.component';
import { IconButtonComponent } from '../icon-button/icon-button.component';
import { SysteemStatusService } from '../../../services/apiservice/systeem-status.service';
import { HeliosSysteemStatusDataset } from '../../../types/Helios';

// een regel in de popup: de heartbeat van één applicatie, met DETAILS (JSON string) uitgepakt
interface SysteemStatusRegel {
    naam: string;
    goed: boolean;
    laatsteHeartbeat: string;
    uptime: string;
    versie: string;
    laatsteFout: string;
    laatsteFoutTijd: string;
    melding: string;
}

// Popup met de status van alle applicaties (SysteemStatus/GetSystemStatus) en een knop om de status te wissen.
// Wordt geopend met een klik op het gebroken hartje, dat alleen de beheerder ziet
@Component({
    selector: 'app-popup-systeem-status',
    templateUrl: './popup-systeem-status.component.html',
    styleUrls: ['./popup-systeem-status.component.scss'],
    imports: [ModalComponent, IconButtonComponent]
})
export class PopupSysteemStatusComponent {
    // variablen in html formulier
    protected regels: SysteemStatusRegel[] = [];
    protected isLoading = false;
    protected foutmelding = '';

    // private variable voor ts script
    private readonly systeemStatusService = inject(SysteemStatusService);
    private readonly popup = viewChild.required(ModalComponent);

    openPopup(): void {
        this.popup().open();
        this.opvragen();
    }

    protected async opvragen(): Promise<void> {
        this.isLoading = true;
        this.foutmelding = '';
        try {
            const dataset = await this.systeemStatusService.getSystemStatus();
            this.regels = dataset.map(record => this.maakRegel(record));
        } catch {
            this.foutmelding = 'De systeemstatus kon niet opgehaald worden';
            this.regels = [];
        }
        this.isLoading = false;
    }

    // wist de status; applicaties die draaien melden zich binnen een minuut weer
    protected async reset(): Promise<void> {
        this.isLoading = true;
        try {
            await this.systeemStatusService.resetSystemStatus();
        } catch {
            this.foutmelding = 'De systeemstatus kon niet gewist worden';
        }
        await this.opvragen();
    }

    private maakRegel(record: HeliosSysteemStatusDataset): SysteemStatusRegel {
        const details = this.leesDetails(record.DETAILS);

        return {
            naam: record.NAAM,
            goed: record.STATUS_GOED,
            laatsteHeartbeat: this.tijd(details['LAATSTE_HEARTBEAT']),
            uptime: typeof details['UPTIME'] === 'number' ? `${details['UPTIME']} uur` : '-',
            versie: typeof details['VERSIE'] === 'string' ? details['VERSIE'] : '-',
            laatsteFout: typeof details['LAATSTE_FOUT'] === 'string' ? details['LAATSTE_FOUT'] : '',
            laatsteFoutTijd: this.tijd(details['LAATSTE_FOUT_TIJD']),
            melding: typeof details['MELDING'] === 'string' ? details['MELDING'] : '',
        };
    }

    // DETAILS is een string met JSON; ongeldige JSON geeft een leeg object
    private leesDetails(details: string | undefined): Record<string, unknown> {
        try {
            return JSON.parse(details ?? '{}');
        } catch {
            return {};
        }
    }

    // ISO tijd als dd-MM-yyyy HH:mm:ss, of '-'
    private tijd(waarde: unknown): string {
        if (typeof waarde !== 'string') {
            return '-';
        }
        const tijd = DateTime.fromISO(waarde);
        return tijd.isValid ? tijd.toFormat('dd-MM-yyyy HH:mm:ss') : '-';
    }
}
