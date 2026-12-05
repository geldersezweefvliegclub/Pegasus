import { Component, OnDestroy, OnInit, inject, output, viewChild } from '@angular/core';
import { ModalComponent } from '../../modal/modal.component';
import { HeliosType, HeliosVliegtuig, HeliosVliegtuigenDataset } from '../../../../types/Helios';
import { VliegtuigenService } from '../../../../services/apiservice/vliegtuigen.service';
import { TypesService } from '../../../../services/apiservice/types.service';
import { ErrorMessage, SuccessMessage } from '../../../../types/Utils';
import { Subscription } from 'rxjs';
import { LoginService } from '../../../../services/apiservice/login.service';
import { PegasusConfigService } from '../../../../services/shared/pegasus-config.service';
import { PVB } from '../../../../types/IPegasusConfig';
import { ErrorComponent } from '../../error/error.component';
import { SuccessComponent } from '../../success/success.component';
import { FormsModule } from '@angular/forms';
import { RegistratieDirective, registratieGeldig } from './registratie.directive';
import { IconButtonComponent } from '../../icon-button/icon-button.component';
import { LoaderComponent } from '../../loader/loader.component';

@Component({
    selector: 'app-vliegtuig-editor',
    templateUrl: './vliegtuig-editor.component.html',
    styleUrls: ['./vliegtuig-editor.component.scss'],
    imports: [ErrorComponent, SuccessComponent, ModalComponent, FormsModule, RegistratieDirective, IconButtonComponent, LoaderComponent]
})
export class VliegtuigEditorComponent  implements  OnInit, OnDestroy {
    readonly add = output<HeliosVliegtuig>();
    readonly update = output<HeliosVliegtuig>();
    readonly delete = output<HeliosVliegtuig>();
    readonly restore = output<HeliosVliegtuig>();
    magWijzigen = false;

    // variablen in html formulier
    protected vliegtuig: HeliosVliegtuig = {
        ID: undefined,
        REGISTRATIE: undefined,
        CALLSIGN: undefined,
        FLARMCODE: undefined,
        ZITPLAATSEN: undefined,
        ZELFSTART: undefined,
        CLUBKIST: undefined,
        TMG: undefined,
        SLEEPKIST: undefined,
        TRAINER: undefined,
        TYPE_ID: undefined,
        URL: undefined,
        VOLGORDE: undefined,
        INZETBAAR: undefined,
        BEVOEGDHEID_LOKAAL_ID: undefined,
        BEVOEGDHEID_OVERLAND_ID: undefined,
        OPMERKINGEN: undefined,

    };
    protected vliegtuigTypes: HeliosType[];
    protected isLoading = false;
    protected isSaving = false;
    protected magClubkistWijzigen = false;
    protected isVerwijderMode = false;
    protected isRestoreMode = false;
    protected formTitel = "";
    protected success: SuccessMessage | undefined;
    protected error: ErrorMessage | undefined;
    protected PVBs: PVB[];

    // private variable voor ts script
    private readonly vliegtuigenService = inject(VliegtuigenService);
    private readonly configService = inject(PegasusConfigService);
    private readonly loginService = inject(LoginService);
    private readonly typesService = inject(TypesService);
    private readonly popup = viewChild.required(ModalComponent);

    private typesAbonnement: Subscription;

    ngOnInit(): void {
        // abonneer op wijziging van vliegtuigTypes
        this.typesAbonnement = this.typesService.typesChange.subscribe(dataset => {
            this.vliegtuigTypes = dataset!.filter((t:HeliosType) => { return t.GROEP == 4});
        });

        this.PVBs = this.configService.getPVB();
    }

    ngOnDestroy() {
        if (this.typesAbonnement)           this.typesAbonnement.unsubscribe();
    }

    openPopup(vliegtuig: HeliosVliegtuigenDataset | null) {
        // clubkist aan of uit zetten mag alleen de beheerder of een technicus, zelfde regel als Helios.js
        const rollen = this.loginService.userInfo?.Userinfo;
        this.magClubkistWijzigen = (rollen?.isBeheerder || rollen?.isTechnicus) ?? false;

        if (vliegtuig) {
            // vul alvast de editor met starts uit het grid
            this.vliegtuig = {
                ID: vliegtuig.ID,
                GUID: vliegtuig.GUID,
                REGISTRATIE: vliegtuig.REGISTRATIE,
                CALLSIGN: vliegtuig.CALLSIGN,
                FLARMCODE: vliegtuig.FLARMCODE,
                ZITPLAATSEN: vliegtuig.ZITPLAATSEN,
                ZELFSTART: vliegtuig.ZELFSTART,
                CLUBKIST: vliegtuig.CLUBKIST,
                TMG: vliegtuig.TMG,
                SLEEPKIST: vliegtuig.SLEEPKIST,
                TYPE_ID: vliegtuig.TYPE_ID,
                VOLGORDE: vliegtuig.VOLGORDE,
                INZETBAAR: vliegtuig.INZETBAAR,
                OPMERKINGEN: vliegtuig.OPMERKINGEN
            }

            this.formTitel = 'Vliegtuig bewerken';
            this.haalVliegtuigOp(vliegtuig.ID!); // maar starts kan gewijzigd zijn, dus toch even starts ophalen van API

            // Voor een bestaand vliegtuig, aanpassen van registratie is beperkt
            // Wanneer lid vliegtuig verkoopt en nieuw vliegtuig koopt, dan kan het zijn dat het callsign op
            // oude en nieuwe vliegtuig hetzelfde is. Dat lokt uit dat lid registratie van bestaande vliegtuig record aanpast
            // alle eerdere vluchten komen dan ook op de nieuwe registratie. Nieuw vliegtuig = new record in database

            // Foutieve invoer kan opgelost worden in toren of door beheerder
            const ui = this.loginService.userInfo?.Userinfo;
            this.magWijzigen = !!(ui?.isBeheerder || ui?.isStarttoren);
        } else {
            this.formTitel = 'Vliegtuig aanmaken';
            this.vliegtuig = {};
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

    private haalVliegtuigOp(id: number): void {
        this.isLoading = true;

        try {
            this.vliegtuigenService.getVliegtuig(id).then((vliegtuig) => {
                this.vliegtuig = vliegtuig;
                this.isLoading = false;
            });
        } catch (_) {
            this.isLoading = false;
        }
    }

    openVerwijderPopup(id: number) {
        this.haalVliegtuigOp(id);
        this.formTitel = 'Vliegtuig verwijderen';

        this.isSaving = false;
        this.isVerwijderMode = true;
        this.isRestoreMode = false;
        this.popup().open();
    }

    openRestorePopup(id: number) {
        this.haalVliegtuigOp(id);
        this.formTitel = 'Vliegtuig herstellen';

        this.isSaving = false;
        this.isRestoreMode = true;
        this.isVerwijderMode = false;
        this.popup().open();
    }

    protected uitvoeren() {
        this.isSaving = true;
        if (this.isRestoreMode) {
            this.Herstellen(this.vliegtuig);
        }

        if (this.isVerwijderMode) {
            this.Verwijderen(this.vliegtuig);
        }

        this.vliegtuig.TYPE_ID = this.vliegtuig.TYPE_ID == -1 ? undefined : this.vliegtuig.TYPE_ID
        this.vliegtuig.BEVOEGDHEID_LOKAAL_ID = this.vliegtuig.BEVOEGDHEID_LOKAAL_ID == -1 ? undefined : this.vliegtuig.BEVOEGDHEID_LOKAAL_ID
        this.vliegtuig.BEVOEGDHEID_OVERLAND_ID = this.vliegtuig.BEVOEGDHEID_OVERLAND_ID == -1 ? undefined : this.vliegtuig.BEVOEGDHEID_OVERLAND_ID

        if (!this.isVerwijderMode && !this.isRestoreMode) {
            // Alleen tweezitters van de club kunnen een DBO vliegtuig zijn
            if (!this.vliegtuig.CLUBKIST || this.vliegtuig.ZITPLAATSEN != 2) {
                this.vliegtuig.TRAINER = false;
            }

            if (this.vliegtuig.ID) {
                this.Aanpassen(this.vliegtuig);
            } else {
                this.Toevoegen(this.vliegtuig);
            }
        }
    }

    // opslaan van de starts van een nieuw vliegtuig
    private Toevoegen(vliegtuig: HeliosVliegtuig) {
        this.vliegtuigenService.addVliegtuig(vliegtuig).then(() => {
            const regCall = (vliegtuig.CALLSIGN) ? `${vliegtuig.REGISTRATIE} (${vliegtuig.CALLSIGN})` : vliegtuig.REGISTRATIE;
            this.success = {
                titel: "Vliegtuigen",
                beschrijving: regCall + " is toegevoegd"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // bestaand vliegtuig is aangepast. Opslaan van de starts
    private Aanpassen(vliegtuig: HeliosVliegtuig) {
        this.vliegtuigenService.updateVliegtuig(vliegtuig).then(() => {
            const regCall = (vliegtuig.CALLSIGN) ? `${vliegtuig.REGISTRATIE} (${vliegtuig.CALLSIGN})` : vliegtuig.REGISTRATIE;
            this.success = {
                titel: "Vliegtuigen",
                beschrijving: regCall + " is aangepast"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // markeer een vliegtuig als verwijderd
    protected Verwijderen(vliegtuig: HeliosVliegtuig) {
        this.vliegtuigenService.deleteVliegtuig(vliegtuig.ID!).then(() => {
            const regCall = (vliegtuig.CALLSIGN) ? `${vliegtuig.REGISTRATIE} (${vliegtuig.CALLSIGN})` : vliegtuig.REGISTRATIE;
            this.success = {
                titel: "Vliegtuigen",
                beschrijving: regCall + " is verwijderd"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // de vliegtuig is weer terug, haal de markering 'verwijderd' weg
    protected Herstellen(vliegtuig: HeliosVliegtuig) {
        this.vliegtuigenService.restoreVliegtuig(vliegtuig.ID!).then(() => {
            const regCall = (vliegtuig.CALLSIGN) ? `${vliegtuig.REGISTRATIE} (${vliegtuig.CALLSIGN})` : vliegtuig.REGISTRATIE;
            this.success = {
                titel: "Vliegtuigen",
                beschrijving: regCall + " is weer beschikbaar"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // ingevulde registratie met een verkeerd formaat of lengte: rood veld met uitleg
    protected registratieOngeldig(): boolean {
        return !!this.vliegtuig.REGISTRATIE && !registratieGeldig(this.vliegtuig.REGISTRATIE);
    }

    protected opslaanDisabled() {
        if (!registratieGeldig(this.vliegtuig.REGISTRATIE)) {
            return true;
        }
        if (!this.vliegtuig.CLUBKIST) {
            return !(this.vliegtuig.REGISTRATIE && this.vliegtuig.ZITPLAATSEN)
        }
        return !(this.vliegtuig.REGISTRATIE && this.vliegtuig.ZITPLAATSEN && this.vliegtuig.VOLGORDE && this.vliegtuig.TYPE_ID)
    }
}
