import { ChangeDetectorRef, Component, inject, input, OnDestroy, OnInit } from '@angular/core';
import { NgbDate, NgbDateParserFormatter, NgbInputDatepicker, NgbPopover } from '@ng-bootstrap/ng-bootstrap';
import { DateTime } from 'luxon';
import { IconDefinition } from '@fortawesome/free-regular-svg-icons';
import { faEye, faEyeSlash, faInfo, faInfoCircle } from '@fortawesome/free-solid-svg-icons';
import { TypesService } from '../../../../services/apiservice/types.service';
import { HeliosLedenDataset, HeliosLid, HeliosType } from '../../../../types/Helios';
import { LedenService } from '../../../../services/apiservice/leden.service';
import { LoginService } from '../../../../services/apiservice/login.service';
import { NgbDateFRParserFormatter } from '../../../ngb-date-fr-parser-formatter';
import { ErrorMessage, SuccessMessage } from '../../../../types/Utils';
import { ImageService } from '../../../../services/apiservice/image.service';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { SchermGrootte, SharedService } from '../../../../services/shared/shared.service';
import { ErrorComponent } from '../../error/error.component';
import { SuccessComponent } from '../../success/success.component';
import { FormsModule } from '@angular/forms';
import { PegasusCardComponent } from '../../pegasus-card/pegasus-card.component';
import { ImageCropComponent } from '../../image-crop/image-crop.component';
import { WachtwoordMatchValidatorDirective } from './wachtwoord-match-validator.directive';
import { TelefoonValidatorDirective } from './telefoon-validator.directive';
import { IconButtonComponent } from '../../icon-button/icon-button.component';
import { NgClass, NgTemplateOutlet } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { WachtwoordSterkteValidatorDirective } from './wachtwoord-sterkte-validator.directive';
import { LidInvoerComponent } from '../start-editor/lid-invoer/lid-invoer.component';
import { LoaderComponent } from '../../loader/loader.component';

// Rol voor accounts van koppelingen met andere systemen, zie Rol.SysteemKoppeling in Helios.js. Bestaat alleen in
// ROLLEN_ID (er is geen boolean veld) en vraagt een wachtwoord van minimaal 32 tekens
const ROL_SYSTEEM_KOPPELING = 2714;

// Lidtypes die een Google Workspace account krijgen en met Google inloggen.
// Gelijk houden met GOOGLE_LIDTYPES in Helios.js (login.service.ts) en helios-sync.
const GOOGLE_LIDTYPES: ReadonlySet<number> = new Set([
    600,    // Student
    601,    // Erelid
    602,    // Lid
    603,    // Jeugdlid
    604,    // Private owner
    605,    // Veteraan
]);

// Lidtypes van clubleden die een lidnummer van de club krijgen (jaar + volgnummer, Leden/NieuwLidNummer): de Google
// lidtypes plus donateurs en cursisten. DDWV'ers krijgen automatisch een 90xxx nummer van Helios.js.
const CLUB_LIDNUMMER_LIDTYPES: ReadonlySet<number> = new Set([
    ...GOOGLE_LIDTYPES,
    606,    // Donateur
    611,    // Cursist
]);

@Component({
    selector: 'app-lid-editor',
    templateUrl: './lid-editor.component.html',
    styleUrls: ['./lid-editor.component.scss'],
    providers: [{ provide: NgbDateParserFormatter, useClass: NgbDateFRParserFormatter }],
    imports: [ErrorComponent, SuccessComponent, FormsModule, PegasusCardComponent, ImageCropComponent, WachtwoordMatchValidatorDirective, TelefoonValidatorDirective, NgbInputDatepicker, IconButtonComponent, NgClass, NgTemplateOutlet, FaIconComponent, NgbPopover, WachtwoordSterkteValidatorDirective, LidInvoerComponent, LoaderComponent]
})
export class LidEditorComponent implements OnInit, OnDestroy {
    readonly lidID = input.required<number>();
    readonly isVerwijderMode = input(false);
    readonly isRestoreMode = input(false);

    // variablen in html formulier
    protected readonly ROL_SYSTEEM_KOPPELING = ROL_SYSTEEM_KOPPELING;
    protected readonly informatieIcon: IconDefinition = faInfo;
    protected readonly infoIcon: IconDefinition = faInfoCircle;

    protected instructeurs: HeliosLedenDataset[] = [];
    protected zusterclubs: HeliosLedenDataset[] = []
    protected lidTypes: HeliosType[];
    protected statusTypes: HeliosType[];
    protected lid: HeliosLid = {GMAIL_VOORKEUR: false};   // nieuw lid: standaard voorkeur voor het gewone email adres
    protected googleIngeschakeld = true;     // inloggen met Google staat aan op de server, zie ngOnInit()
    protected wachtwoordVerborgen = true;
    protected oogIcon: IconDefinition = faEye;
    protected controleWachtwoord = '';
    protected wachtwoord = '';
    protected subtitel = 'Instellen van gegevens en voorkeuren';
    protected titel = 'Aanpassen profiel';
    protected avatar: string | null | undefined;
    protected isLoading = false;
    protected isSaving = false;
    protected isMobiel = true;
    protected MedicalDatum: NgbDate | null;
    protected GeboorteDatum: NgbDate | null;
    protected vandaag: DateTime = DateTime.now();
    protected success: SuccessMessage | undefined;
    protected error: ErrorMessage | undefined;

    // private variable voor ts script
    private readonly router = inject(Router);
    private readonly typesService = inject(TypesService);
    private readonly ledenService = inject(LedenService);
    private readonly loginService = inject(LoginService);
    private readonly imageService = inject(ImageService);
    private readonly sharedService = inject(SharedService);
    private readonly changeDetector = inject(ChangeDetectorRef);

    private resizeSubscription: Subscription;       // Abonneer op aanpassing van window grootte (of draaien mobiel)
    private ledenAbonnement: Subscription;
    private typesAbonnement: Subscription;
    private lidNummerVastgelegd = false;     // het lid had al een lidnummer bij het openen, zie isDisabled('lidnummer')

    ngOnInit(): void {
        this.onWindowResize();

        // abonneer op wijziging van lidTypes
        this.typesAbonnement = this.typesService.typesChange.subscribe(dataset => {
            this.lidTypes = dataset!.filter((t: HeliosType) => { return t.GROEP == 6  });          // lidtypes
            this.statusTypes = dataset!.filter((t: HeliosType) => { return t.GROEP == 19  });      // status types (DBO, solo, brevet)```````
        });

        // abonneer op wijziging van leden, maar hebben alleen instructeurs nodig
        this.ledenAbonnement = this.ledenService.ledenChange.subscribe(leden => {
            this.zusterclubs = (leden) ? leden.filter((lid) => lid.LIDTYPE_ID == 607) : [];
            this.instructeurs = (leden) ? leden.filter((lid) => lid.INSTRUCTEUR == true) : [];

            if (!leden) {
                this.instructeurs = [];
            }
            else {
                this.instructeurs = leden.filter((lid: HeliosLedenDataset) => {
                    return lid.INSTRUCTEUR;
                });
            }
        })

        // Roep onWindowResize aan zodra we het event ontvangen hebben
        this.resizeSubscription = this.sharedService.onResize$.subscribe(() => {
            this.onWindowResize();
        });

        // staat Google uit (GOOGLE_CLIENT_ID leeg), dan heeft ieder lid een lokaal account, zie toonLokaal() / toonGoogle()
        this.loginService.googleIngeschakeld().then(aan => this.googleIngeschakeld = aan);

        this.opvragen();
    }

    ngOnDestroy() {
        if (this.resizeSubscription) this.resizeSubscription.unsubscribe();
        this.ledenAbonnement.unsubscribe();
        this.typesAbonnement.unsubscribe();
    }

    private onWindowResize() {
        this.isMobiel = (this.sharedService.getSchermSize() <= SchermGrootte.md);
    }

    // opvragen van lid informatie, of creeer nieuw lid
    private opvragen() {
        // als lidID > 0, dan wijzigen we een bestaand lid profiel
        if (this.lidID() >= 0) {
            this.isLoading = true;

            if (this.isRestoreMode()) {
                this.titel = 'Lid herstellen';
                this.subtitel = 'Een oud lid is weer terug, maak de verwijdering ongedaan';
            } else if (this.isVerwijderMode()) {
                this.titel = 'Lid verwijderen';
                this.subtitel = 'Geen lid meer dan markeren als verwijderd';
            }

            try {
                this.ledenService.getLid(this.lidID()).then((lid: HeliosLid) => {
                    this.lid = lid;
                    this.lidNummerVastgelegd = !!lid.LIDNR;   // debiteurnummer in e-Boekhouden, mag nooit meer wijzigen
                    this.lid.GMAIL_VOORKEUR ??= false;    // de voorkeur mag nooit leeg zijn, standaard het gewone email adres

                    // gebruik twee locale variable voor datum ingave
                    this.MedicalDatum = this.converteerDatumNaarNgbDate(lid.MEDICAL);
                    this.GeboorteDatum = this.converteerDatumNaarNgbDate(lid.GEBOORTE_DATUM);
                    this.avatar = lid.AVATAR + "";  // voorkom dat lid.avatar undefined is. Dan kan je geen avatar uploaden
                    this.isLoading = false;
                });
            } catch (_) {
                this.isLoading = false;
            }
        } else {
            this.titel = 'Lid aanmaken';
            this.subtitel = 'Toevoegen van een nieuw lid';

            this.MedicalDatum = null;
            this.GeboorteDatum = null;
        }
    }

    // Staat de rol in ROLLEN_ID (comma-separated lijst van rol ID's)
    protected heeftRol(rolId: number): boolean {
        return (this.lid.ROLLEN_ID ?? '').split(',').filter(Boolean).map(Number).includes(rolId);
    }

    // Rol toevoegen aan of verwijderen uit ROLLEN_ID
    protected zetRol(rolId: number, aan: boolean): void {
        const rollen = (this.lid.ROLLEN_ID ?? '').split(',').filter(Boolean).map(Number).filter(r => r !== rolId);
        if (aan) {
            rollen.push(rolId);
        }
        this.lid.ROLLEN_ID = rollen.length > 0 ? rollen.join(',') : null;
    }

    // Heeft dit lidtype een lokaal account (inlognaam en wachtwoord)? false = Google account (GMail)
    protected lokaalAccount(lidType: number | null | undefined): boolean {
        return !GOOGLE_LIDTYPES.has(lidType as number);
    }

    // Velden van een lokaal account tonen: gebruiker, wachtwoord, systeem koppeling.
    // Staat Google uit, dan logt ieder lid lokaal in en zijn deze velden er voor iedereen
    protected toonLokaal(lidType: number | null | undefined): boolean {
        return !this.googleIngeschakeld || this.lokaalAccount(lidType);
    }

    // Velden van een Google account tonen: GMail en voorkeur email. Staat Google uit, dan ook bij iedereen,
    // zodat ze in de testomgeving ingesteld kunnen worden
    protected toonGoogle(lidType: number | null | undefined): boolean {
        return !this.googleIngeschakeld || !this.lokaalAccount(lidType);
    }

    // Knop voor een nieuw lidnummer: alleen als het lidnummer leeg is, voor clubleden, en als je het lidnummer mag wijzigen
    protected toonNieuwLidNummer(): boolean {
        return !this.lid.LIDNR && CLUB_LIDNUMMER_LIDTYPES.has(this.lid.LIDTYPE_ID as number) && !this.isDisabled('lidnummer');
    }

    // Het veld lidnummer verbergen als het leeg is en er geen knop is om er een te maken
    protected toonLidNummer(): boolean {
        return !!this.lid.LIDNR || this.toonNieuwLidNummer();
    }

    // Vraag een nieuw lidnummer op bij Helios.js en zet het in het formulier; het wordt pas bij opslaan bewaard
    protected nieuwLidNummer(): void {
        this.ledenService.nieuwLidNummer().then((lidnr) => {
            this.lid.LIDNR = lidnr;
            this.error = undefined;
        }).catch(e => {
            this.success = undefined;
            this.error = e;
        });
    }

    // opslaan van starts
    protected uitvoeren() {
        // even kijken of wachtwoorden ingevuld en goed zijn
        if (this.wachtwoord === '' || (this.controleWachtwoord !== this.wachtwoord)) {
            this.lid.WACHTWOORD = undefined;
        } else {
            this.lid.WACHTWOORD = this.wachtwoord;
        }

        // verborgen velden niet meesturen: Google account geen inlognaam/wachtwoord, lokaal account geen GMail.
        // Staat Google uit, dan zijn alle velden zichtbaar en wordt alles meegestuurd
        if (!this.toonGoogle(this.lid.LIDTYPE_ID)) {
            this.lid.GMAIL = undefined;
            this.lid.GMAIL_VOORKEUR = false;      // geen GMail, dus altijd naar het gewone email adres
        }
        if (!this.toonLokaal(this.lid.LIDTYPE_ID)) {
            this.lid.INLOGNAAM = undefined;
            this.lid.WACHTWOORD = undefined;
        }

        // en nu de twee locale variablen terug in het object zetten
        if (this.GeboorteDatum != null) {
            this.lid.GEBOORTE_DATUM = this.converteerDatumNaarISO(this.GeboorteDatum);
        } else {
            this.lid.GEBOORTE_DATUM = undefined;
        }

        if (this.MedicalDatum != null) {
            this.lid.MEDICAL = this.converteerDatumNaarISO(this.MedicalDatum);
        } else {
            this.lid.MEDICAL = undefined;
        }

        // opbouwen van de volledige naam
        this.lid.NAAM = "";
        if (this.lid.VOORNAAM && this.lid.VOORNAAM!.length > 0) {
            this.lid.NAAM += this.lid.VOORNAAM;
        }
        if (this.lid.TUSSENVOEGSEL && this.lid.TUSSENVOEGSEL!.length > 0) {
            if (this.lid.NAAM != "") {
                this.lid.NAAM += " ";
            }
            this.lid.NAAM += this.lid.TUSSENVOEGSEL;
        }
        if (this.lid.ACHTERNAAM && this.lid.ACHTERNAAM!.length > 0) {
            if (this.lid.NAAM != "") {
                this.lid.NAAM += " ";
            }
            this.lid.NAAM += this.lid.ACHTERNAAM;
        }

        // nu opslaan van de starts
        if (this.isRestoreMode()) {
            this.restore()
        } else if (this.isVerwijderMode()) {
            this.delete()
        } else if (this.lid.ID != undefined && this.lid.ID >= 0) {
            this.updateLid()
        } else {
            this.nieuwLid()
        }
    }

    // markeer lid als verwijderd
    private delete(): void {
        this.isSaving = true;
        this.ledenService.deleteLid(this.lidID()).then(() => {
            this.isSaving = false;
            this.error = undefined;
            this.success = {titel: "Profiel", beschrijving: this.lid.NAAM + " is verwijderd"}

            setTimeout(() => this.router.navigate(['/leden']), 3000);
        }).catch(e => {
            this.isSaving = false;
            this.success = undefined;
            this.error = e;
        });
    }

    // haal een lid terug door verwijderd vlag te resetten
    private restore(): void {
        this.isSaving = true;
        this.ledenService.restoreLid(this.lid.ID!).then(() => {
            this.isSaving = false;
            this.error = undefined;
            this.success = {titel: "Profiel", beschrijving: this.lid.NAAM + " is weer beschikbaar"}

            setTimeout(() => this.router.navigate(['/leden']), 3000);
        }).catch(e => {
            this.isSaving = false;
            this.success = undefined;
            this.error = e;
        });
    }

    // update bestaand lid
    private updateLid(): void {
        this.isSaving = true;
        this.ledenService.updateLid(this.lid).then((l) => {
            this.isSaving = false;
            this.error = undefined;

            const ui = this.loginService.userInfo?.LidData
            if (this.lidID() == ui!.ID) {
                this.success = {titel: "Profiel", beschrijving: "Uw profiel is aangepast"}
            } else {
                this.success = {titel: "Profiel", beschrijving: "Profiel " + l.NAAM + " is aangepast"}
            }
        }).catch(e => {
            this.isSaving = false;
            this.success = undefined;
            this.error = e;
        });
    }

    // nieuw lid toevoegen aan het leden bestand
    private nieuwLid(): void {
        this.isSaving = true;
        this.ledenService.addLid(this.lid).then((l) => {
            this.lid = l;
            this.isSaving = false;
            this.error = undefined;
            this.success = {titel: "Profiel", beschrijving: l.NAAM + " is toegevoegd"}

            setTimeout(() => this.router.navigate(['/leden']), 3000);
        }).catch(e => {
            this.isSaving = false;
            this.success = undefined;
            this.error = e;
        });
    }

    // Datum velden moeten in YYYY-MM-DD aan api worden aangeboden
    private converteerDatumNaarISO($event: NgbDate): string {
        const unformatted = DateTime.fromObject($event);
        return unformatted.isValid ? (unformatted.toISODate() as string) : '';
    }

    // Datum velden komen in ISO formaat van API, conversie naar NgbDate zodat invoer gedaan kan worden
    private converteerDatumNaarNgbDate(datum: string | null | undefined): NgbDate | null {
        if (datum) {
            return NgbDate.from(DateTime.fromSQL(datum));
        } else
            return null;
    }

    // Laat het wachtwoorden wel / niet zien
    protected verbergWachtwoord() {
        this.wachtwoordVerborgen = !this.wachtwoordVerborgen;
        this.oogIcon = this.wachtwoordVerborgen ? faEye : faEyeSlash;
    }

    // Avatar is aangepast in editor, meteen avatar in het profiel aanpassen
    protected setAvatar($event: string | null | undefined) {
        this.avatar = $event ?? undefined;
        this.changeDetector.detectChanges();
    }

    // nu opslaan van de avatar
    protected uploadFoto(image: string) {
        this.setAvatar(image);
        this.imageService.uploadFoto(this.lidID(), image).then(() => {
            this.error = undefined;
            this.success = {titel: "upload avatar", beschrijving: "Foto is succesvol opgeslagen"};
        }).catch(e => {
            this.success = undefined;
            this.error = e;
        });
    }

    // Logica om te bepalen of je veld wel/niet mag invullen
    protected isDisabled(veld: string) {
        const ui = this.loginService.userInfo?.Userinfo;

        if (this.isRestoreMode() || this.isVerwijderMode()) {
            return true;
        }

        switch (veld) {
            case 'BASIS' : {
                if (ui?.isBeheerder || ui?.isBeheerderDDWV || ui?.isRooster || this.ikBenHetZelf())
                    return false;
                break;
            }
            case 'lidnummer': {
                // het lidnummer is het debiteurnummer in e-Boekhouden: een eenmaal gegeven nummer mag nooit wijzigen
                if (this.lidNummerVastgelegd) {
                    return true;
                }
                if (ui?.isBeheerder || ui?.isBeheerderDDWV) {
                    return false;
                }
                break;
            }
            case 'gebruiker':
            case 'lidmaatschap': {
                if (ui?.isBeheerder || ui?.isBeheerderDDWV) {
                    return false;
                }
                break;
            }
            case 'STATUS': {
                if (ui?.isBeheerder || ui?.isCIMT) {
                    return false;
                }
                break;
            }
            case 'LIERIST':
            case 'STARTLEIDER':
            case 'SLEEPVLIEGER': {
                if (ui?.isBeheerder || ui?.isRooster) {
                    return false;
                }
                break;
            }
            case 'GMAIL':
            case 'CIMT':
            case 'TECHNICUS':
            case 'STARTTOREN':
            case 'RAPPORTEUR':
            case 'ROOSTER':
            case 'BEHEERDER':
            case 'DDWV_BEHEERDER':
            case 'OPGEZEGD':
            case 'STARTVERBOD': {
                if (ui?.isBeheerder) {
                    return false;
                }
                break;
            }
            case 'INSTRUCTEUR': {
                if (ui?.isBeheerder || ui?.isCIMT) {
                    return false;
                }
                break;
            }
            case 'DDWV_CREW': {
                if (ui?.isBeheerder || ui?.isBeheerderDDWV) {
                    return false;
                }
                break;
            }
            case 'BUDDY': {
                if (ui?.isBeheerder || ui?.isCIMT) {
                    return false;
                }
                break;
            }
            case 'OPMERKINGEN': {
                if (ui?.isBeheerder || ui?.isCIMT || ui?.isRooster) {
                    return false;
                }
                break;
            }
            case 'DIENSTEN': {
                if (ui?.isBeheerder || ui?.isRooster) {
                    return false;
                }
                break;
            }

            default:
                console.log("Veld " + veld + " niet in switch");
        }
        return true;
    }

    // Logica om te bepalen of je veld wel/niet mag zien
    protected isVisible(veld: string) {
        const ui = this.loginService.userInfo?.Userinfo;

        switch (veld) {
            case 'wachtwoorden': {
                if (ui?.isBeheerder || ui?.isBeheerderDDWV || this.ikBenHetZelf()) {
                    return true;
                }
                break;
            }

            case 'email_daginfo' : {
                if (ui?.isBeheerder || ui?.isInstructeur || ui?.isCIMT) {
                    return true;
                }
                break;
            }
            case 'OPGEZEGD': {
                if (ui?.isBeheerder || this.ikBenHetZelf()) {
                    return true;
                }
                break;
            }
            case 'STARTVERBOD': {
                if (ui?.isBeheerder || this.ikBenHetZelf()) {
                    return true;
                }
                break;
            }
            case 'OPMERKINGEN': {
                if (ui?.isBeheerder || ui?.isInstructeur || ui?.isCIMT || ui?.isRooster || this.ikBenHetZelf()) {
                    return true;
                }
                break;
            }

            case 'DIENSTEN': {
                if (ui?.isBeheerder || ui?.isRooster) {
                    return true;
                }
                break;
            }
        }
        return false;
    }

    // Ben ik mijn eigen profiel aan het aanpassen?
    private ikBenHetZelf(): boolean {
        return this.loginService.userInfo?.LidData?.ID == this.lidID()
    }

    // Als veld disabled is, dan extra class toevoegen voor label
    protected disabledClass(veld: string) {
        if (this.isDisabled(veld)) {
            return "disableVeld";
        }
        return '';
    }

    // Check of medical ingevoerd is, of misschien wel verlopen is.
    protected medicalVerlopen() {
        if (this.MedicalDatum == null) {
            return false;
        }
        const d = DateTime.fromObject({
            year: this.MedicalDatum.year,
            month: this.MedicalDatum.month,
            day: this.MedicalDatum.day
        })
        return (d < DateTime.now());
    }
}
