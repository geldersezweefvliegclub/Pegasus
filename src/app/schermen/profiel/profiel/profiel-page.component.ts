import { Component, inject } from '@angular/core';
import { NgbDateParserFormatter } from '@ng-bootstrap/ng-bootstrap';
import { NgbDateFRParserFormatter } from '../../../shared/ngb-date-fr-parser-formatter';
import { ErrorMessage, SuccessMessage } from '../../../types/Utils';
import { ActivatedRoute } from '@angular/router';
import { LoginService } from '../../../services/apiservice/login.service';
import { LedenService } from '../../../services/apiservice/leden.service';
import { ErrorComponent } from '../../../shared/components/error/error.component';
import { LidEditorComponent } from '../../../shared/components/editors/lid-editor/lid-editor.component';

@Component({
    selector: 'app-profile',
    host: { class: 'scherm-pagina' },
    templateUrl: './profiel-page.component.html',
    styleUrls: ['./profiel-page.component.scss'],
    providers: [{ provide: NgbDateParserFormatter, useClass: NgbDateFRParserFormatter }],
    imports: [LidEditorComponent, ErrorComponent]
})
export class ProfielPageComponent {
    success: SuccessMessage | undefined;
    error: ErrorMessage | undefined;

    // variablen in html formulier
    protected lidID: number | undefined;      // undefined zolang het lid uit de URL nog opgezocht wordt
    protected isVerwijderMode = false;
    protected isRestoreMode = false;

    // private variable voor ts script
    private readonly loginService = inject(LoginService);
    private readonly activatedRoute = inject(ActivatedRoute);
    private readonly ledenService = inject(LedenService);

    constructor() {

        // ?lid=<GUID>: het profiel van dat lid, ?nieuw=true: een nieuw lid, anders het eigen profiel.
        // De URL bevat de GUID (niet te raden), de lid editor werkt met het ID
        this.activatedRoute.queryParams.subscribe(async params => {
            this.isVerwijderMode = false;
            this.isRestoreMode = false;

            if (params['nieuw']) {
                this.lidID = -1;
                return;
            }
            if (params['lid'] === undefined) {
                this.lidID = this.loginService.userInfo?.LidData?.ID ?? -1;
                return;
            }

            try {
                this.lidID = await this.ledenService.idVanLidGuid(params['lid']);
            } catch (e) {
                this.lidID = undefined;
                this.error = e;
                return;
            }

            const ui = this.loginService.userInfo?.LidData;
            if (this.lidID != ui?.ID)    // we bekijken het profiel van iemand anders
            {
                if (params['delete']) {     // we zijn onderweg om lid te verwijderen
                    this.isVerwijderMode = true;
                }
                if (params['restore']) {    // we zijn onderweg om lid weer terug te halen
                    this.isRestoreMode = true;
                }
            }
        });
    }
}
