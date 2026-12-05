import { Component, OnDestroy, OnInit, inject, viewChild } from '@angular/core';
import { HeliosJournaal, HeliosLedenDataset, HeliosType, HeliosVliegtuigenDataset } from '../../../../types/Helios';
import { TypesService } from '../../../../services/apiservice/types.service';
import { Subscription } from 'rxjs';
import { ModalComponent } from '../../modal/modal.component';
import { ErrorMessage, SuccessMessage } from '../../../../types/Utils';
import { JournaalService } from '../../../../services/apiservice/journaal.service';
import { VliegtuigenService } from '../../../../services/apiservice/vliegtuigen.service';
import { LedenService } from '../../../../services/apiservice/leden.service';
import { LoginService } from '../../../../services/apiservice/login.service';
import { ErrorComponent } from '../../error/error.component';
import { SuccessComponent } from '../../success/success.component';

import { FormsModule } from '@angular/forms';
import { IconButtonComponent } from '../../icon-button/icon-button.component';
import { LoaderComponent } from '../../loader/loader.component';

@Component({
    selector: 'app-melding-editor',
    templateUrl: './journaal-editor.component.html',
    styleUrls: ['./journaal-editor.component.scss'],
    imports: [ErrorComponent, SuccessComponent, ModalComponent, FormsModule, IconButtonComponent, LoaderComponent]
})
export class JournaalEditorComponent implements OnInit, OnDestroy {
    magWijzigen = true;

    // variablen in html formulier
    protected clubVliegtuigen: HeliosVliegtuigenDataset[] = [];
    protected techneuten: HeliosLedenDataset[] = [];
    protected rollend: HeliosType[] = [];
    protected categorie: HeliosType[];
    protected status: HeliosType[];
    protected isLoading = false;
    protected isSaving = false;
    protected isVerwijderMode = false;
    protected isRestoreMode = false;
    protected formTitel = "";
    protected success: SuccessMessage | undefined;
    protected error: ErrorMessage | undefined;
    protected melding: HeliosJournaal = {}

    // private variable voor ts script
    private readonly typesService = inject(TypesService);
    private readonly ledenService = inject(LedenService);
    private readonly loginService = inject(LoginService);
    private readonly journaalService = inject(JournaalService);
    private readonly vliegtuigenService = inject(VliegtuigenService);
    private readonly popup = viewChild.required(ModalComponent);

    private vliegtuigenAbonnement: Subscription;
    private ledenAbonnement: Subscription;
    private typesAbonnement: Subscription;

    ngOnInit(): void {
        // abonneer op wijziging van rollend materieel
        this.typesAbonnement = this.typesService.typesChange.subscribe(dataset => {
            this.rollend = dataset!.filter((t:HeliosType) => { return t.GROEP === 23}); // 23 is rollend materieel
            this.categorie = dataset!.filter((t: HeliosType) => { return t.GROEP === 24 });  // 24 is categorie
            this.status = dataset!.filter((t: HeliosType) => { return t.GROEP === 25 });     // 25 is status van de melding
        });

        // abonneer op wijziging van vliegtuigen
        this.vliegtuigenAbonnement = this.vliegtuigenService.vliegtuigenChange.subscribe(vliegtuigen => {
            this.clubVliegtuigen = vliegtuigen!.filter((v) => { return v.CLUBKIST!; });
        });

        // abonneer op wijziging van leden
        this.ledenAbonnement = this.ledenService.ledenChange.subscribe(leden => {
            this.techneuten = (leden) ? leden.filter((l) => { return l.TECHNICUS}) : [];
        });
    }

    ngOnDestroy() {
        if (this.typesAbonnement)           this.typesAbonnement.unsubscribe();
        if (this.ledenAbonnement)           this.ledenAbonnement.unsubscribe();
        if (this.vliegtuigenAbonnement)     this.vliegtuigenAbonnement.unsubscribe();
    }

    openPopup(melding: HeliosJournaal | null) {
        if (melding) {
            // vul alvast de editor met starts uit het grid
            this.melding = {
                ID: melding.ID,
                GUID: melding.GUID,
                DATUM: melding.DATUM,
                VLIEGTUIG_ID: melding.VLIEGTUIG_ID,
                ROLLEND_ID: melding.ROLLEND_ID,
                TITEL: melding.TITEL,
                OMSCHRIJVING: melding.OMSCHRIJVING,
                MELDER_ID: melding.MELDER_ID,
                TECHNICUS_ID: melding.TECHNICUS_ID,
                AFGETEKEND_ID: melding.AFGETEKEND_ID,
                STATUS_ID: melding.STATUS_ID,
                CATEGORIE_ID: melding.CATEGORIE_ID
            }

            this.formTitel = 'Melding bewerken';
            this.haalMeldingOp(melding.GUID!); // maar melding kan gewijzigd zijn, dus toch even starts ophalen van API
        } else {
            this.melding = {
                ID: undefined,
                DATUM: undefined,
                VLIEGTUIG_ID: undefined,
                ROLLEND_ID: undefined,
                TITEL: undefined,
                OMSCHRIJVING: undefined,
                MELDER_ID: undefined,
                TECHNICUS_ID: undefined,
                AFGETEKEND_ID: undefined,
                STATUS_ID: 2501,
                CATEGORIE_ID: undefined
            }

            this.formTitel = 'Melding aanmaken';
            this.magWijzigen = true;
        }

        this.isSaving = false;
        this.isVerwijderMode = false;
        this.isRestoreMode = false;
        this.popup().open();
    }

    private closePopup() {
        this.popup().close();
    }

    private haalMeldingOp(guid: string): void {
        this.isLoading = true;

        try {
            this.journaalService.getJournaal(guid).then((melding) => {
                this.melding = melding;
                this.isLoading = false;
            });
        } catch (_) {
            this.isLoading = false;
        }
    }

    openVerwijderPopup(guid: string) {
        this.haalMeldingOp(guid);
        this.formTitel = 'Melding verwijderen';

        this.isSaving = false;
        this.isVerwijderMode = true;
        this.isRestoreMode = false;
        this.popup().open();
    }

    openRestorePopup(guid: string) {
        this.haalMeldingOp(guid);
        this.formTitel = 'Melding herstellen';

        this.isSaving = false;
        this.isRestoreMode = true;
        this.isVerwijderMode = false;
        this.popup().open();
    }

    protected uitvoeren() {
        this.isSaving = true;
        if (this.isRestoreMode) {
            this.Herstellen(this.melding);
        }

        if (this.isVerwijderMode) {
            this.Verwijderen(this.melding);
        }

        if (!this.isVerwijderMode && !this.isRestoreMode) {
            if (this.melding.ID) {
                this.Aanpassen(this.melding);
            } else {
                this.Toevoegen(this.melding);
            }
        }
    }

    // opslaan van de starts van een nieuw vliegtuig
    private Toevoegen(melding: HeliosJournaal) {
        this.journaalService.addJournaal(melding).then(() => {
            this.success = {
                titel: "Journaal",
                beschrijving: "Melding is toegevoegd"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // bestaand vliegtuig is aangepast. Opslaan van de starts
    private Aanpassen(melding: HeliosJournaal) {
        this.journaalService.updateJournaal(melding).then(() => {
            this.success = {
                titel: "Journaal",
                beschrijving: "Melding is aangepast"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // markeer een vliegtuig als verwijderd
    protected Verwijderen(melding: HeliosJournaal) {
        this.journaalService.deleteJournaal(melding.GUID!).then(() => {
            this.success = {
                titel: "Journaal",
                beschrijving: "Melding is verwijderd"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // de vliegtuig is weer terug, haal de markering 'verwijderd' weg
    protected Herstellen(melding: HeliosJournaal) {
        this.journaalService.restoreJournaal(melding.GUID!).then(() => {
            this.success = {
                titel: "Journaal",
                beschrijving: "Melding is weer beschikbaar"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // Mag de melding behandelen (status, technicus, afgehandeld): gelijk aan Journaal.UpdateObject in Helios.js.
    // Via Userinfo, zodat ook rollen uit ROLLEN_ID meetellen en niet alleen de oude booleans van het lid
    protected superGebruiker() {
        const ui = this.loginService.userInfo?.Userinfo;
        return !!(ui?.isBeheerder || ui?.isCIMT || ui?.isInstructeur || ui?.isTechnicus);
    }

    protected opslaanDisabled(): boolean {
        // null (van de server of na leegmaken) en undefined (nieuwe melding) betekenen allebei: niets gekozen
        return ((this.melding.ROLLEND_ID == null) && (this.melding.VLIEGTUIG_ID == null))
    }
}
