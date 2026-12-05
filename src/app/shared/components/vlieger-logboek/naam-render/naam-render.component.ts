import { Component, inject } from '@angular/core';
import { AgRendererComponent } from 'ag-grid-angular';
import { LoginService } from '../../../../services/apiservice/login.service';
import { ICellRendererParams } from 'ag-grid-community';
import { RouterLink } from '@angular/router';
import { LedenService } from '../../../../services/apiservice/leden.service';

@Component({
    selector: 'app-naam-render',
    templateUrl: './naam-render.component.html',
    styleUrls: ['./naam-render.component.scss'],
    imports: [RouterLink]
})
export class NaamRenderComponent implements AgRendererComponent {
    // variablen in html formulier
    protected naam: string;
    protected lidGuid = '';          // GUID van het lid voor de link naar het dashboard
    protected naarDashboard = false;

    // private variable voor ts script
    private readonly loginService = inject(LoginService);
    private readonly ledenService = inject(LedenService);

    agInit(params: ICellRendererParams): void {
        this.naam = params.value;
        const ui = this.loginService.userInfo;

        // We gebruiken de render de naam van de vlieger of inzittende, maar wie is het?
        if (this.naam == params.data.VLIEGERNAAM) { // de vlieger
            if (params.data.VLIEGER_ID != ui?.LidData?.ID) {
                this.lidGuid = this.ledenService.lidGuid(params.data.VLIEGER_ID) ?? '';

                const ui = this.loginService.userInfo?.Userinfo;
                this.naarDashboard = (ui?.isBeheerder || ui?.isCIMT || ui?.isInstructeur) as boolean;
            }
        } else {  // de inzittende
            if (params.data.INZITTENDE_ID != ui?.LidData?.ID) {
                this.lidGuid = this.ledenService.lidGuid(params.data.INZITTENDE_ID) ?? '';

                const ui = this.loginService.userInfo?.Userinfo;
                this.naarDashboard = (this.lidGuid && (ui?.isBeheerder || ui?.isCIMT || ui?.isInstructeur)) as boolean;
            }
        }
    }

    refresh(_: ICellRendererParams): boolean {
        return false;
    }
}

