import { Component, inject, input, viewChild } from '@angular/core';
import { ErrorMessage, SuccessMessage } from '../../../../types/Utils';
import { ModalComponent } from '../../modal/modal.component';
import { HeliosType } from '../../../../types/Helios';
import { TypesService } from '../../../../services/apiservice/types.service';
import { ErrorComponent } from '../../error/error.component';
import { SuccessComponent } from '../../success/success.component';
import { FormsModule } from '@angular/forms';
import { IconButtonComponent } from '../../icon-button/icon-button.component';
import { LoaderComponent } from '../../loader/loader.component';

@Component({
    selector: 'app-type-editor',
    templateUrl: './type-editor.component.html',
    styleUrls: ['./type-editor.component.scss'],
    imports: [ErrorComponent, SuccessComponent, ModalComponent, FormsModule, IconButtonComponent, LoaderComponent]
})
export class TypeEditorComponent  {
    readonly toonBedragEenheid = input(false);

    // variablen in html formulier
    protected formTitel: string;
    protected type: HeliosType = {};
    protected isLoading = false;
    protected isSaving = false;
    protected isVerwijderMode = false;
    protected isRestoreMode = false;
    protected success: SuccessMessage | undefined;
    protected error: ErrorMessage | undefined;

    // private variable voor ts script
    private readonly typesService = inject(TypesService);
    private readonly popup = viewChild.required(ModalComponent);

    // Open invoer popup voor de track. Als track ingevuld is, wijzigen we bestaande track
    openPopup(type: HeliosType) {
        this.type = type;   // vul alvast de editor met starts uit het grid
        if (type.ID) {
            this.formTitel = 'Bewerken';
            this.haalTypeOp(type.GUID!);    // maar starts kan gewijzigd zijn, dus toch even starts ophalen van API
        } else {
            this.formTitel = "Toevoegen"
        }
        this.isSaving = false;
        this.isVerwijderMode = false;
        this.isRestoreMode = false;
        this.popup().open();
    }

    private closePopup() {
        this.popup().close();
    }

    // ophalen van type uit de database (via API)
    private haalTypeOp(guid: string): void {
        this.isLoading = true;

        try {
            this.typesService.getType(guid).then((t) => {
                this.type = t;
                this.isLoading = false;
            });
        } catch (_) {
            this.isLoading = false;
        }
    }

    // Toon popup om type te verwijderen
    openVerwijderPopup(guid: string) {
        this.haalTypeOp(guid);
        this.formTitel = 'Verwijderen';

        this.isSaving = false;
        this.isVerwijderMode = true;
        this.isRestoreMode = false;
        this.popup().open();
    }

    // Toon popup om type uit de prullenbak te halen
    openRestorePopup(guid: string) {
        this.haalTypeOp(guid);
        this.formTitel = 'Herstellen';

        this.isSaving = false;
        this.isRestoreMode = true;
        this.isVerwijderMode = false;
        this.popup().open();
    }

    // uitvoeren van de actie waar we mee bezig zijn
    protected uitvoeren() {
        this.isSaving = true;
        if (this.isRestoreMode) {
            this.Herstellen(this.type);
        }

        if (this.isVerwijderMode) {
            this.Verwijderen(this.type);
        }

        if (!this.isVerwijderMode && !this.isRestoreMode) {
            if (this.type.ID) {
                this.Aanpassen(this.type);
            } else {
                this.Toevoegen(this.type);
            }
        }
    }

    // opslaan in de database
    private Toevoegen(type: HeliosType) {
        this.typesService.addType(type).then(() => {
            this.success = {
                titel: "Type",
                beschrijving: "Item is toegevoegd"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // bestaande type is aangepast. Opslaan van het type
    private Aanpassen(type: HeliosType) {
        let t:HeliosType;

        if (!this.type.READ_ONLY) {
            t = type;
        }
        else {
            t = {
                ID: type.ID,
                GUID: type.GUID,
                EXT_REF: type.EXT_REF,
                BEDRAG: type.BEDRAG,
                EENHEDEN: type.EENHEDEN,

            }
        }
        this.typesService.updateType(t).then(() => {
            this.success = {
                titel: "Type",
                beschrijving: "Item is gewijzigd"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // markeer een type als verwijderd
    protected Verwijderen(type: HeliosType) {
        this.typesService.deleteType(type.GUID!).then(() => {
            this.success = {
                titel: "Type",
                beschrijving: "Item is verwijderd"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // het type herstellen, haal de markering 'verwijderd' weg
    protected Herstellen(type: HeliosType) {
        this.typesService.restoreType(type.GUID!).then(() => {
            this.success = {
                titel: "Type",
                beschrijving: "Item is weer beschikbaar"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // Opslaan knop staat uit als we niet weten over wie het gaat, of er nog geen tekst is ingevoerd
    protected opslaanDisabled() {
        return !this.type.OMSCHRIJVING
    }
}
