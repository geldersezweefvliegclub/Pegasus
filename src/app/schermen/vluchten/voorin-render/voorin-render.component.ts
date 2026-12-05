import { Component, inject } from '@angular/core';
import { ICellRendererParams } from 'ag-grid-community';
import { AgRendererComponent } from 'ag-grid-angular';
import { LoginService } from '../../../services/apiservice/login.service';
import { RouterLink } from '@angular/router';
import { LedenService } from '../../../services/apiservice/leden.service';

@Component({
    selector: 'app-vlieger-render',
    templateUrl: './voorin-render.component.html',
    styleUrls: ['./voorin-render.component.scss'],
    imports: [RouterLink]
})
export class VoorinRenderComponent implements AgRendererComponent {
    // variablen in html formulier
    protected lidGuid = '';          // GUID van het lid voor de link naar het dashboard
    protected grid_vliegernaam: string;
    protected naarDashboard = false;
    protected error = false;

    // private variable voor ts script
    private readonly loginService = inject(LoginService);
    private readonly ledenService = inject(LedenService);

    // Als de vlieger geen clublid is, dan is de naam handmatig ingevoerd
    agInit(params: ICellRendererParams): void {
        if (params.data.VLIEGERNAAM) {
            this.grid_vliegernaam = params.data.VLIEGERNAAM_LID + "(" + params.data.VLIEGERNAAM + ")"
        } else if (params.data.VLIEGERNAAM_LID) {
            const ui = this.loginService.userInfo;
            if (params.data.VLIEGER_ID != ui?.LidData?.ID)
            {
                const ui = this.loginService.userInfo?.Userinfo;

                this.lidGuid = this.ledenService.lidGuid(params.data.VLIEGER_ID) ?? '';
                this.naarDashboard = (ui?.isBeheerder || ui?.isCIMT || ui?.isInstructeur) as boolean;
            }
            this.grid_vliegernaam = params.data.VLIEGERNAAM_LID;
        } else {
            if (params.data.STARTTIJD) {
                this.error = true;    // Wel starttijd, geen vlieger bekend. PROBLEEM !!!
            }
        }
    }

    refresh(_: ICellRendererParams): boolean {
        return false;
    }
}

