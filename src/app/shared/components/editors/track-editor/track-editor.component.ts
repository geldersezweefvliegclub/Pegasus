import { Component, OnDestroy, OnInit, inject, viewChild } from '@angular/core';
import { HeliosLedenDataset, HeliosTrack } from '../../../../types/Helios';
import { ModalComponent } from '../../modal/modal.component';
import { TracksService } from '../../../../services/apiservice/tracks.service';
import { LedenService } from '../../../../services/apiservice/leden.service';
import { LoginService } from '../../../../services/apiservice/login.service';
import { ErrorMessage, SuccessMessage } from '../../../../types/Utils';
import { Subscription } from 'rxjs';
import { TracksLedenDataset } from '../../tracks/tracks.component';
import { ErrorComponent } from '../../error/error.component';
import { SuccessComponent } from '../../success/success.component';
import { LidInvoerComponent } from '../start-editor/lid-invoer/lid-invoer.component';
import { FormsModule } from '@angular/forms';
import { IconButtonComponent } from '../../icon-button/icon-button.component';
import { LoaderComponent } from '../../loader/loader.component';

@Component({
    selector: 'app-track-editor',
    templateUrl: './track-editor.component.html',
    styleUrls: ['./track-editor.component.scss'],
    imports: [ErrorComponent, SuccessComponent, ModalComponent, LidInvoerComponent, FormsModule, IconButtonComponent, LoaderComponent]
})
export class TrackEditorComponent implements OnInit, OnDestroy {
    // variablen in html formulier
    protected leden: HeliosLedenDataset[] = [];
    protected track: HeliosTrack = {}
    protected isLoading = false;
    protected isSaving = false;
    protected isVerwijderMode = false;
    protected isRestoreMode = false;
    protected toonLidSelectie = false;
    protected formTitel: string;
    protected success: SuccessMessage | undefined;
    protected error: ErrorMessage | undefined;

    // private variable voor ts script
    private readonly trackService = inject(TracksService);
    private readonly ledenService = inject(LedenService);
    private readonly loginService = inject(LoginService);
    private readonly popup = viewChild.required(ModalComponent);

    private ledenAbonnement: Subscription;

    ngOnInit() {
        // abonneer op wijziging van leden
        this.ledenAbonnement = this.ledenService.ledenChange.subscribe(leden => {
            this.leden = (leden) ? leden : [];
        });
    }

    ngOnDestroy(): void {
        if (this.ledenAbonnement) this.ledenAbonnement.unsubscribe();
    }

    // Open invoer popup voor de track. Als track ingevuld is, wijzigen we bestaande track
    openPopup(track: TracksLedenDataset | null, LID_ID?: number, START_ID?: number, NAAM?: string, TEKST?:string) {
        this.toonLidSelectie = (track || LID_ID) ? false : true;

        if (track) {
            // vul alvast de editor met starts uit het grid
            this.track = {
                LID_ID: track.LID_ID,
                START_ID: track.START_ID,
                TEKST: track.TEKST,
                INSTRUCTEUR_ID: track.ID
            };

            this.formTitel = 'Track bewerken van ' + NAAM;
            this.haalTrackOp(track.GUID!);    // maar starts kan gewijzigd zijn, dus toch even starts ophalen van API
        } else {
            const ui = this.loginService.userInfo?.LidData;

            this.formTitel = (this.toonLidSelectie) ? 'Track toevoegen' : 'Track toevoegen voor ' + NAAM
            this.track = {
                LID_ID: LID_ID,
                START_ID: START_ID,
                TEKST: TEKST,
                INSTRUCTEUR_ID: ui?.ID
            };
        }
        this.isSaving = false;
        this.isVerwijderMode = false;
        this.isRestoreMode = false;
        this.popup().open();
    }

    closePopup() {
        this.popup().close();
    }

    // ophalen van track uit de database (via API)
    private haalTrackOp(guid: string): void {
        this.isLoading = true;

        try {
            this.trackService.getTrack(guid).then((trk) => {
                this.track = trk;
                this.isLoading = false;
            });
        } catch (_) {
            this.isLoading = false;
        }
    }

    // Toon popup om track te verwijderen
    openVerwijderPopup(guid: string, NAAM: string) {
        this.haalTrackOp(guid);
        this.formTitel = 'Track verwijderen van ' + NAAM;
        this.toonLidSelectie = false;

        this.isSaving = false;
        this.isVerwijderMode = true;
        this.isRestoreMode = false;
        this.popup().open();
    }

    // Toon popup om track uit de prullenbak te halen
    openRestorePopup(guid: string, NAAM: string) {
        this.haalTrackOp(guid);
        this.formTitel = 'Track herstellen voor ' + NAAM;
        this.toonLidSelectie = false;

        this.isSaving = false;
        this.isRestoreMode = true;
        this.isVerwijderMode = false;
        this.popup().open();
    }

    // uitvoeren van de actie waar we mee bezig zijn
    protected uitvoeren() {
        this.isSaving = true;
        if (this.isRestoreMode) {
            this.Herstellen(this.track);
        }

        if (this.isVerwijderMode) {
            this.Verwijderen(this.track);
        }

        if (!this.isVerwijderMode && !this.isRestoreMode) {
            if (this.track.ID) {
                this.Aanpassen(this.track);
            } else {
                this.Toevoegen(this.track);
            }
        }
    }

    // opslaan van de starts van een nieuwe track
    private Toevoegen(track: HeliosTrack) {
        this.trackService.addTrack(track).then(() => {
            this.success = {
                titel: "Track",
                beschrijving: "Bericht is toegevoegd"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // bestaande track is aangepast. Opslaan van de starts
    private Aanpassen(track: HeliosTrack) {
        this.trackService.updateTrack(track).then(() => {
            this.success = {
                titel: "Track",
                beschrijving: "Bericht is gewijzigd"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // markeer een track als verwijderd
    protected Verwijderen(track: HeliosTrack) {
        this.trackService.deleteTrack(track.GUID!).then(() => {
            this.success = {
                titel: "Track",
                beschrijving: "Bericht is verwijderd"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // de track herstellen, haal de markering 'verwijderd' weg
    protected Herstellen(track: HeliosTrack) {
        this.trackService.restoreTrack(track.GUID!).then(() => {
            this.success = {
                titel: "Track",
                beschrijving: "Bericht is weer beschikbaar"
            }
            this.closePopup();
        }).catch(e => {
            this.isSaving = false;
            this.error = e;
        })
    }

    // Over welke vlieger gaat deze track
    protected lidGeselecteerd(id: number | undefined) {
        this.track.LID_ID = id;
    }

    // Opslaan knop staat uit als we niet weten over wie het gaat, of er nog geen tekst is ingevoerd
    protected opslaanDisabled() {
        if (this.toonLidSelectie) {
           return !(this.track.LID_ID && this.track.TEKST) ;
        }
        else {
            return !this.track.TEKST;
        }
    }
}
