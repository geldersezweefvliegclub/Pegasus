import { Component, OnDestroy, OnInit, inject, viewChild } from '@angular/core';
import { StartlijstService } from '../../../services/apiservice/startlijst.service';
import {
  CheckboxRenderComponent,
} from '../../../shared/components/datatable/checkbox-render/checkbox-render.component';
import { faChevronRight, faClipboardList, faDownload } from '@fortawesome/free-solid-svg-icons';
import { ColDef, RowClassParams, RowDoubleClickedEvent } from 'ag-grid-community';
import { IconDefinition } from '@fortawesome/free-regular-svg-icons';
import { DeleteActionComponent } from '../../../shared/components/datatable/delete-action/delete-action.component';
import { RestoreActionComponent } from '../../../shared/components/datatable/restore-action/restore-action.component';
import { HeliosDienstenDataset, HeliosRoosterDataset, HeliosStartDataset, HeliosType } from '../../../types/Helios';
import { ErrorMessage, KeyValueArray, SuccessMessage } from '../../../types/Utils';
import * as xlsx from 'xlsx';
import { LoginService } from '../../../services/apiservice/login.service';
import { DateTime, Interval } from 'luxon';
import {
  StarttijdRenderComponent,
} from '../../../shared/components/datatable/starttijd-render/starttijd-render.component';
import {
  LandingstijdRenderComponent,
} from '../../../shared/components/datatable/landingstijd-render/landingstijd-render.component';
import { TijdInvoerComponent } from '../../../shared/components/editors/tijd-invoer/tijd-invoer.component';
import { StartEditorComponent } from '../../../shared/components/editors/start-editor/start-editor.component';
import { Subscription } from 'rxjs';
import { SchermGrootte, SharedService } from '../../../services/shared/shared.service';
import { nummerSort, tijdSort } from '../../../utils/Utils';
import { ExportStartlijstComponent } from '../export-startlijst/export-startlijst.component';
import { RoosterService } from '../../../services/apiservice/rooster.service';
import { DienstenService } from '../../../services/apiservice/diensten.service';
import { PegasusConfigService } from '../../../services/shared/pegasus-config.service';
import { VoorinRenderComponent } from '../voorin-render/voorin-render.component';
import { AchterinRenderComponent } from '../achterin-render/achterin-render.component';
import { DagnummerRenderComponent } from '../dagnummer-render/dagnummer-render.component';
import { TypesService } from '../../../services/apiservice/types.service';
import { StorageService } from '../../../services/storage/storage.service';
import { FlarmData, FlarmInputService, FlarmStartData } from '../../../services/flarm-input.service';
import { DatatableComponent } from '../../../shared/components/datatable/datatable.component';
import { OpmerkingenRenderComponent } from '../opmerkingen-render/opmerkingen-render.component';
import {DdwvService} from "../../../services/apiservice/ddwv.service";
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

import { FlarmLijstComponent } from '../flarm-lijst/flarm-lijst.component';
import { FormsModule } from '@angular/forms';
import { ErrorComponent } from '../../../shared/components/error/error.component';
import { IconButtonComponent } from '../../../shared/components/icon-button/icon-button.component';
import { PegasusCardComponent } from '../../../shared/components/pegasus-card/pegasus-card.component';
import { StatusButtonComponent } from '../../../shared/components/status-button/status-button.component';
import { SuccessComponent } from '../../../shared/components/success/success.component';
import { VluchtCardComponent } from '../../../shared/components/vlucht-card/vlucht-card.component';
import { ZoekbarComponent } from '../../../shared/components/zoekbar/zoekbar.component';

type HeliosStartDatasetExtended = HeliosStartDataset & {
    inTijdspan?: boolean
    hasFlarm?: boolean
}

@Component({
    selector: 'app-startlijst-grid',
    host: { class: 'scherm-pagina' },
    templateUrl: './vluchten-grid.component.html',
    styleUrls: ['./vluchten-grid.component.scss'],
    imports: [DatatableComponent, ErrorComponent, ExportStartlijstComponent, FaIconComponent, FlarmLijstComponent, FormsModule, IconButtonComponent, PegasusCardComponent, StartEditorComponent, StatusButtonComponent, SuccessComponent, TijdInvoerComponent, VluchtCardComponent, ZoekbarComponent]
})
export class VluchtenGridComponent implements OnInit, OnDestroy {
    // variablen in html formulier
    protected readonly editor = viewChild.required(StartEditorComponent);

    protected iconExpandShrink: IconDefinition = faChevronRight;
    protected starts: HeliosStartDatasetExtended[] = [];
    protected filteredStarts: HeliosStartDatasetExtended[] = [];
    protected isLoading = false;
    protected isStarttoren = false;
    protected isExporting = false;
    protected rowClassRules = {
        'start_niet_wijzigbaar': (params: RowClassParams) => !params.data.inTijdspan,
    }
    protected frameworkComponents = {
        dagnummerRender: DagnummerRenderComponent,
        voorinRender: VoorinRenderComponent,
        achterinRender: AchterinRenderComponent,
        startTijdRender: StarttijdRenderComponent,
        landingsTijdRender: LandingstijdRenderComponent,
        checkboxRender: CheckboxRenderComponent,
        deleteAction: DeleteActionComponent,
        restoreAction: RestoreActionComponent,
        opmerkingenRender: OpmerkingenRenderComponent
    };
    protected iconCardIcon: IconDefinition = faClipboardList;
    protected downloadIcon: IconDefinition = faDownload;
    protected veldTypes: HeliosType[] = [];
    protected vliegveld: number | undefined;                      // laat vluchten van een speciek vliegveld zien
    protected flarm: FlarmData[] = [];
    protected zoekString: string;
    protected deleteMode = false;        // zitten we in delete mode om starts te kunnen verwijderen
    protected trashMode = false;         // zitten in restore mode om starts te kunnen terughalen
    protected filterOn = false;
    protected toonFlarm = true;
    protected toonRefresh = true;
    protected toonVeldFilter = true;
    protected toonStartlijstKlein = false;     // Klein formaat van de startlijst
    protected datum: DateTime = DateTime.now();         // de gekozen dag in de kalender
    protected magFactureren = false;
    protected magToevoegen = false;
    protected magVerwijderen = false;
    protected inTijdspan = false;          //  Mogen we starts aanpassen. Mag niet in de toekomst en ook niet meer dan xx dagen geleden.  xx is geconfigureerd in pegasus.config
    protected magExporteren = false;
    protected transactiesBezig = false;
    protected success: SuccessMessage | undefined;
    protected error: ErrorMessage | undefined;
    protected VliegerID: number | undefined = undefined;

    // private variable voor ts script
    private readonly startlijstService = inject(StartlijstService);
    private readonly ddwvService = inject(DdwvService);
    private readonly loginService = inject(LoginService);
    private readonly typesService = inject(TypesService);
    private readonly roosterService = inject(RoosterService);
    private readonly storageService = inject(StorageService);
    private readonly dienstenService = inject(DienstenService);
    private readonly configService = inject(PegasusConfigService);
    private readonly flarmService = inject(FlarmInputService);
    private readonly sharedService = inject(SharedService);
    private readonly tijdInvoerEditor = viewChild.required(TijdInvoerComponent);
    private readonly exportStartlijstKeuze = viewChild.required(ExportStartlijstComponent);
    private readonly grid = viewChild.required(DatatableComponent);

    private dataColumns: ColDef[] = [
        {field: 'ID', headerName: 'ID', sortable: true, hide: true, comparator: nummerSort},
        {field: 'DAGNUMMER', headerName: '#', cellRenderer: 'dagnummerRender', maxWidth:60, sortable: true},
        {field: 'REGISTRATIE', headerName: 'Registratie', sortable: true, hide: true},
        {field: 'CALLSIGN', headerName: 'Callsign', sortable: true, hide: true},
        {field: 'REG_CALL', headerName: 'RegCall', sortable: true},
        {field: 'VLIEGTUIGTYPE', headerName: 'Type', sortable: true, hide: this.isStarttoren},
        {field: 'VELD', headerName: 'Veld', sortable: true, hide: true},
        {field: 'CHECKSTART', headerName: 'Trainingsvlucht', hide: true, sortable: true, cellRenderer: 'checkboxRender'},
        {field: 'CLUBKIST', headerName: 'Clubkist', sortable: true, cellRenderer: 'checkboxRender', hide: true},
        {
            field: 'VLIEGERNAAM_LID',
            headerName: 'Voorin',
            sortable: true,
            cellRenderer: 'voorinRender'
        },
        {
            field: 'INZITTENDENAAM_LID',
            headerName: 'Achterin',
            sortable: true,
            cellRenderer: 'achterinRender'
        },
        {field: 'STARTMETHODE', headerName: 'Start methode', sortable: true, hide: false},
        {
            field: 'STARTTIJD',
            headerName: 'Starttijd',
            sortable: true,
            hide: false,
            cellRenderer: 'startTijdRender',
            comparator: tijdSort,
            cellRendererParams: {
                tijdClicked: (record: HeliosStartDataset) => {
                    if (!this.deleteMode && this.inTijdspan)
                        this.tijdInvoerEditor().openStarttijdPopup(record);
                }
            },
        },
        {
            field: 'LANDINGSTIJD',
            headerName: 'Landingstijd',
            sortable: true,
            cellRenderer: 'landingsTijdRender',
            comparator: tijdSort,
            cellRendererParams: {
                tijdClicked: (record: HeliosStartDataset) => {
                    if (!this.deleteMode && this.inTijdspan)
                        this.tijdInvoerEditor().openLandingsTijdPopup(record);
                }
            },
        },
        {field: 'DUUR', headerName: 'Duur', sortable: true, comparator: tijdSort},
        {field: 'VLIEGTUIG_ID', headerName: 'Vliegtuig ID', sortable: true, hide: true},
        {field: 'STARTMETHODE_ID', headerName: 'Startmethode ID', sortable: true, hide: true, comparator: nummerSort},
        {field: 'VLIEGER_ID', headerName: 'Vlieger ID', sortable: true, hide: true, comparator: nummerSort},
        {field: 'INZITTENDE_ID', headerName: 'Inzittende ID', sortable: true, hide: true, comparator: nummerSort},
        {field: 'SLEEPKIST_ID', headerName: 'Sleepkist ID', sortable: true, hide: true, comparator: nummerSort},
        {field: 'SLEEP_HOOGTE', headerName: 'Sleep hoogte', sortable: true, hide: true, comparator: nummerSort},
        {field: 'OPMERKINGEN', headerName: 'Opmerkingen', sortable: true, cellRenderer: 'opmerkingenRender'},
        {field: 'hasFlarm', headerName: 'flarm', hide: true},
    ];

    // kolom om record te verwijderen
    private deleteColumn: ColDef[] = [{
        pinned: 'left',
        maxWidth: 100,
        initialWidth: 100,
        resizable: false,
        suppressSizeToFit: true,
        hide: false,
        cellRenderer: 'deleteAction', headerName: '', sortable: false,
        cellRendererParams: {
            onDeleteClicked: (_ID: number, GUID: string) => {
                this.editor().openVerwijderPopup(GUID);
            }
        },
    }];
    // kolom om terug te kunnen terughalen
    private restoreColumn: ColDef[] = [{
        pinned: 'left',
        maxWidth: 100,
        initialWidth: 100,
        resizable: false,
        suppressSizeToFit: true,
        hide: false,
        cellRenderer: 'restoreAction', headerName: '', sortable: false,
        cellRendererParams: {
            onRestoreClicked: (_ID: number, GUID: string) => {
                this.editor().openRestorePopup(GUID);
            }
        },
    }];
    private typesAbonnement: Subscription;              // Abonneer op aanpassing van vliegvelden
    private resizeSubscription: Subscription;           // Abonneer op aanpassing van window grootte (of draaien mobiel)
    private dbEventAbonnement: Subscription;            // Abonneer op aanpassingen in de database
    private dienstenAbonnement: Subscription;
    private flarmStartAbonnement: Subscription;         // abonneer op wijziging van starts door flarm
    private rooster: HeliosRoosterDataset[] = [];
    private diensten: HeliosDienstenDataset[];
    private hasFlarmTimer: number;
    private refreshTimer: number;
    private datumAbonnement: Subscription;    // volg de keuze van de kalender
    private magWijzigen = false;

    // afgeleid van bovenstaande variabelen, moet daarom na de declaratie ervan staan
    protected columns: ColDef[] = this.dataColumns;

    ngOnInit(): void {
        // plaats de juiste kolommen in het grid
        this.kolomDefinitie();

        // de datum zoals die in de kalender gekozen is
        this.datumAbonnement = this.sharedService.ingegevenDatum.subscribe(datum => {
            this.datum = DateTime.fromObject({
                year: datum.year,
                month: datum.month,
                day: datum.day
            })
            this.starts = [];

            const ui = this.loginService.userInfo?.Userinfo;
            const nu:  DateTime = DateTime.now()

            this.isStarttoren = ui!.isStarttoren as boolean;

            const inToekomst = (datum.year*10000+datum.month*100+datum.day > nu.year*10000+nu.month*100+nu.day);
            if (inToekomst) {
                this.inTijdspan = false;    // datum is in de toekomst
            }
            else {
                const diff = Interval.fromDateTimes(datum, nu);
                if (diff.length("days") > this.configService.maxZelfEditDagen()) {
                    this.inTijdspan = ui?.isBeheerder ?? false;     // alleen beheerder mag na xx dagen wijzigen. xx is geconfigureerd in pegasus.config
                }
                else {
                    this.inTijdspan = true;                 // zitten nog binnen de termijn
                }
            }
            this.opvragen();
            this.opvragenRooster();
            this.magVerwijderen = (!this.beperkteInvoer()) ? true : false;
        });

        // abonneer op wijziging van diensten
        this.dienstenAbonnement = this.dienstenService.dienstenChange.subscribe(diensten => {
            this.diensten = (diensten) ? diensten : [];
            this.beperkteInvoer();
        });

        // abonneer op wijziging van flarm
        // Het grid toont dan de informatie uit Helios, zonder dat we een request naar Helios hoeven te doen
        this.flarmStartAbonnement = this.flarmService.startUpdate.subscribe((start) => this.updateStartByFlarm(start));

        // Als startlijst is aangepast, moeten we grid opnieuw laden
        this.dbEventAbonnement = this.sharedService.heliosEventFired.subscribe(ev => {
            if (ev.tabel == "Startlijst") {
                this.opvragen();
            }

            if (ev.tabel == "Rooster") {
                this.opvragenRooster();
            }
        });

        // abonneer op wijziging van types
        this.typesAbonnement = this.typesService.typesChange.subscribe(dataset => {
            this.veldTypes = dataset!.filter((t:HeliosType) => { return t.GROEP == 9});            // vliegvelden
        });

        // Roep onWindowResize aan zodra we het event ontvangen hebben
        this.resizeSubscription = this.sharedService.onResize$.subscribe(() => {
            this.onWindowResize()
        });

        const ui = this.loginService.userInfo?.Userinfo;
        this.magToevoegen = (ui?.isBeheerder || ui?.isBeheerderDDWV || ui?.isStarttoren || ui?.isCIMT || ui?.isInstructeur || ui?.isDDWV || ui?.isClubVlieger) ?? false;
        this.magVerwijderen = (!this.beperkteInvoer()) ? true : false;
        this.magWijzigen = (ui?.isBeheerder || ui?.isBeheerderDDWV || ui?.isStarttoren || ui?.isCIMT || ui?.isInstructeur || ui?.isDDWV || ui?.isClubVlieger) ?? false;
        this.magExporteren = (!ui?.isDDWV && !ui?.isStarttoren);

        this.vliegveld = this.storageService.ophalen('VeldFilter') as number | undefined;
        this.hasFlarmTimer = window.setInterval(() => this.updateGrid(), 1000 * 60 * 0.5);  // iedere 30 sec
        this.refreshTimer = window.setInterval(() => this.opvragen(), 1000 * 60 * 5);  // iedere 5 minuten
    }

    ngOnDestroy(): void {
        if (this.dbEventAbonnement)     this.dbEventAbonnement.unsubscribe();
        if (this.dienstenAbonnement)    this.dienstenAbonnement.unsubscribe();
        if (this.datumAbonnement)       this.datumAbonnement.unsubscribe();
        if (this.typesAbonnement)       this.typesAbonnement.unsubscribe();
        if (this.resizeSubscription)    this.resizeSubscription.unsubscribe();
        if (this.flarmStartAbonnement)  this.flarmStartAbonnement.unsubscribe();

        clearTimeout(this.refreshTimer);
        clearTimeout(this.hasFlarmTimer);
    }

    // aantal kolommen dat we tonen is afhankelijk van scherm grootte
    private onWindowResize() {
        this.kolomDefinitie();
    }

    // mag de ingelogde gebruiker starts voor iedereen invullen of alleen voor zichzelf
    private beperkteInvoer(): boolean {
        this.VliegerID = this.loginService.userInfo?.LidData?.ID;   // als VliegerID gezet is, mogen we alleen voor onszelf invoeren
        const ui = this.loginService.userInfo?.Userinfo;

        // een instructeur voert alleen vluchten in waarop hij zelf vlieger of inzittende is, net als een lid
        if (ui?.isBeheerder || ui?.isCIMT || ui?.isStarttoren) {
            this.VliegerID = undefined;
        } else if (this.rooster) {
            const d = (this.datum.toSQL() as string).substring(0, 10);
            const rooster: HeliosRoosterDataset | undefined = this.rooster.find((dag) => d == dag.DATUM)

            if (rooster) {
                if (rooster.DDWV)               // het is een DWWV dag, misschien toch alles tonen
                {
                    if (ui?.isBeheerderDDWV) {  // Beheerder DDWV mag op DDWV dag alles kunnen invoeren
                        this.VliegerID = undefined;
                    } else {
                        const diensten: HeliosDienstenDataset[] | undefined = this.diensten.filter((dag) => d == dag.DATUM)

                        if (diensten) {
                            diensten.forEach(dienst => {
                                if (dienst.LID_ID == this.loginService.userInfo?.LidData?.ID) { // de ingelode gebruiker had dienst, alles kunnen invoeren
                                    this.VliegerID = undefined;
                                }
                            });
                        }
                    }
                }
            }
        }
        return (this.VliegerID == this.loginService.userInfo?.LidData?.ID)
    }

    // openen van popup om nieuwe start te kunnen invoeren
    protected addStart(): void {
        if (this.magToevoegen) {
            this.editor().openPopup(null);
        }
    }

    // openen van popup om bestaande start te kunnen aanpassen
    protected openEditor(event?: RowDoubleClickedEvent) {
        if (this.magWijzigen && !this.deleteMode && this.inTijdspan) {
            this.editor().openPopup(event?.data);
        }
    }

    // schakelen tussen deleteMode JA/NEE. In deleteMode kun je starts verwijderen
    protected deleteModeJaNee() {
        if (this.magVerwijderen) {
            this.deleteMode = !this.deleteMode;

            if (this.trashMode) {
                this.trashModeJaNee(false);
            }
            this.kolomDefinitie();
            this.opvragen();
        }
    }

    // schakelen tussen trashMode JA/NEE. In trashMode worden te verwijderde starts getoond
    protected trashModeJaNee(actief: boolean) {
        this.trashMode = actief

        this.kolomDefinitie();
        this.opvragen();
    }

    // Welke kolommen moet worden getoond in het grid
    private kolomDefinitie() {
        this.toonStartlijstKlein = (this.sharedService.getSchermSize() < SchermGrootte.xl);
        this.toonRefresh = (this.sharedService.getSchermSize() != SchermGrootte.xs);
        this.toonVeldFilter = (this.sharedService.getSchermSize() != SchermGrootte.xs);

        if (!this.deleteMode) {
            this.columns = this.dataColumns;
        } else {
            if (this.trashMode) {
                this.columns = this.restoreColumn.concat(this.dataColumns)
            } else {
                this.columns = this.deleteColumn.concat(this.dataColumns)
            }
        }
    }

    // Opvragen van de starts via de api
    protected opvragen() {
        const queryParams: KeyValueArray = {};
        clearTimeout(this.refreshTimer);

        if (this.filterOn) {
            queryParams["OPEN_STARTS"] = "true"
        }

        this.isLoading = true;
        this.startlijstService.getStarts(this.trashMode, this.datum, this.datum, this.zoekString, queryParams).then(async (dataset) => {
            this.starts = (dataset) ? dataset : [];

            this.filterStarts();

            for (const item of this.filteredStarts) {
                item.inTijdspan = this.inTijdspan;
            }
            this.updateGrid()
            this.isLoading = false;

            this.toonFacturenKnop()
        }).catch(e => {
            this.error = e;
            this.isLoading = false;
            this.magFactureren = false;
        });
    }

    // rooster van de gekozen dag ophalen, nodig om te bepalen of het een DDWV dag is
    private opvragenRooster(): void {
        const datum = this.datum;
        this.roosterService.getRooster(datum, datum).then((rooster) => {
            if (!datum.equals(this.datum)) return;     // intussen een andere dag gekozen
            this.rooster = rooster;
            this.toonFacturenKnop();
            this.magVerwijderen = (!this.beperkteInvoer()) ? true : false;
        });
    }

    private toonFacturenKnop()
    {
        const nu:  DateTime = DateTime.now()
        const ui = this.loginService.userInfo?.Userinfo;

        const inToekomst = (this.datum.year*10000+this.datum.month*100+this.datum.day > nu.year*10000+nu.month*100+nu.day);
        const beheerder = (ui?.isBeheerder || ui?.isBeheerderDDWV) ?? false;
        const d = (this.datum.toSQL() as string).substring(0, 10);
        const rooster: HeliosRoosterDataset | undefined = this.rooster.find((dag) => d== dag.DATUM)
        const dagDDWV = (rooster) ? rooster.DDWV && !inToekomst : false;

        this.magFactureren = (beheerder && dagDDWV) ? true : false;
    }

    private updateStartByFlarm(start: FlarmStartData) {
        if (start) {
            const idx = this.starts.findIndex((s) => s.ID == start.START_ID);
            if (idx >= 0) {
                if ((!this.starts[idx].STARTTIJD) && (start.STARTTIJD))
                    this.starts[idx].STARTTIJD = start.STARTTIJD;
                if ((!this.starts[idx].LANDINGSTIJD) && (start.LANDINGSTIJD))
                    this.starts[idx].LANDINGSTIJD = start.LANDINGSTIJD;

                this.starts[idx].OPMERKINGEN = start.OPMERKINGEN;
                this.filterStarts();
                if (!this.toonStartlijstKlein) { this.grid().refreshGrid() }
            }
        }
    }

    // Filter start op een specifiek vliegveld, nodig tijdens zomerkamp op eigen veld en buitenland
    protected filterStarts(): void {
        this.storageService.opslaan("VeldFilter", this.vliegveld, 24 * 2);   // 2 dagen
        if (!this.vliegveld) {
            this.filteredStarts = this.starts;
        }
        else {
            this.filteredStarts = this.starts.filter((s:HeliosStartDatasetExtended) => { return s.VELD_ID == this.vliegveld})
        }
    }

    private updateGrid() {
        const now = DateTime.fromSQL(DateTime.now().toFormat("HH:mm"));
        for (const item of this.starts) {
            const idx = this.flarmService.flarmCache.findIndex((f) => f.START_ID == item.ID);
            item.hasFlarm = (idx >= 0);

            if (item.STARTTIJD)
            {
                if (!item.LANDINGSTIJD) {
                    const start = DateTime.fromSQL(item.STARTTIJD!);
                    item.DUUR = now.diff(start).toFormat("hh:mm");
                }
                else
                {
                    const start = DateTime.fromSQL(item.STARTTIJD!);
                    const landing = DateTime.fromSQL(item.LANDINGSTIJD!);
                    item.DUUR = landing.diff(start).toFormat("hh:mm");
                }
            }
        }
        this.filterStarts();
        if (!this.toonStartlijstKlein) { this.grid().refreshGrid(); }
    }
    // keuze voor startlijst export
    protected exporteerStartlijst() {
        this.exportStartlijstKeuze().openPopup();
    }

    // Export naar excel
    // ExportDMJ = "dag", "maand" of "jaar"
    protected async exportDataset(exportDMJ: string) {
        this.isExporting = true;

        const datum: DateTime = DateTime.fromObject({
            year: this.datum.year,
            month: this.datum.month,
            day: this.datum.day
        })

        const queryParams: KeyValueArray = {}
        queryParams["SORT"] = "DATUM"

        let tobeExported: HeliosStartDataset[] = []
        let bestandsnaam = datum.toISODate() as string
        switch (exportDMJ) {
            case "dag": {
                tobeExported = this.starts; // default is dag
                break;
            }
            case "maand": {
                const vanDatum: DateTime = DateTime.fromObject({
                    year: this.datum.year,
                    month: this.datum.month,
                    day: 1
                })

                const totDatum: DateTime = DateTime.fromObject({
                    year: this.datum.year,
                    month: this.datum.month,
                    day: this.datum.daysInMonth
                })

                try {
                    tobeExported = await this.startlijstService.getStarts(this.trashMode, vanDatum, totDatum, this.zoekString, queryParams);
                } catch (e) {
                    this.error = e;
                    this.isLoading = false;
                }

                bestandsnaam = datum.month.toString() + "-" + datum.year.toString()
                break;
            }
            case "jaar": {
                const vanDatum: DateTime = DateTime.fromObject({
                    year: this.datum.year,
                    month: 1,
                    day: 1
                })

                const totDatum: DateTime = DateTime.fromObject({
                    year: this.datum.year,
                    month: 12,
                    day: 31
                })

                try {
                    tobeExported = await this.startlijstService.getStarts(this.trashMode, vanDatum, totDatum, this.zoekString, queryParams);
                } catch (e) {
                    this.error = e;
                    this.isLoading = false;
                }

                bestandsnaam = datum.year.toString()
                break;
            }
        }

        // Datum in juiste formaat zetten
        tobeExported.forEach((dag) => {
            const d = DateTime.fromSQL(dag.DATUM!);
            dag.DATUM = d.day + "-" + d.month + "-" + d.year
        })

        const ws = xlsx.utils.json_to_sheet(tobeExported);
        const wb: xlsx.WorkBook = xlsx.utils.book_new();
        xlsx.utils.book_append_sheet(wb, ws, 'Blad 1');
        xlsx.writeFile(wb, 'startlijst ' + bestandsnaam + '.xlsx');

        this.isExporting = false;
    }

    // Als leden-filter aan staat, dan tonen we alleen de openstaande vluchten
    protected filter(actief: boolean) {
        this.filterOn = actief;
        this.opvragen();
    }

    protected maakTransacties() {
        this.transactiesBezig = true;
        this.ddwvService.maakTransacties(this.datum).then(() => {
            this.transactiesBezig = false;
            this.success = {
                titel: "Transacties",
                beschrijving: "Starts zijn omgezet naar transacties"
            }
        }).catch(e => {
            this.transactiesBezig = false;
            this.error = e;
        });
    }
}
