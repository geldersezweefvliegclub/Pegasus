import { Component, ElementRef, NgZone, viewChild, OnChanges, OnDestroy, OnInit, SimpleChanges, Type, inject, input, output } from '@angular/core';
import {
    ColDef,
    ColumnMovedEvent,
    ColumnResizedEvent,
    ColumnState,
    ColumnVisibleEvent,
    GridApi,
    GridOptions,
    GridReadyEvent,
    RowClassRules,
    RowDoubleClickedEvent,
    RowSelectedEvent,
} from 'ag-grid-community';
import { SharedService } from '../../../services/shared/shared.service';
import { StorageService } from '../../../services/storage/storage.service';
import { Subscription } from 'rxjs';
import { AgGridAngular } from 'ag-grid-angular';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faBars, faGripVertical, IconDefinition } from '@fortawesome/free-solid-svg-icons';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { ModalComponent } from '../modal/modal.component';
import { NgbDropdown, NgbDropdownItem, NgbDropdownMenu, NgbDropdownToggle } from '@ng-bootstrap/ng-bootstrap';

@Component({
    selector: 'app-datatable',
    templateUrl: './datatable.component.html',
    styleUrls: ['./datatable.component.scss'],
    imports: [AgGridAngular, FaIconComponent, NgbDropdown, NgbDropdownToggle, NgbDropdownMenu, NgbDropdownItem, ModalComponent, CdkDropList, CdkDrag, CdkDragHandle]
})
export class DatatableComponent implements OnInit, OnChanges, OnDestroy {
    readonly columnDefs = input<ColDef[]>([]);
    readonly rowData = input<unknown[]>([]);
    readonly frameworkComponents = input<Record<string, Type<unknown>>>({});
    readonly id = input.required<string>();
    readonly loading = input(false);
    readonly sizeToFit = input(true);
    readonly autoSizeColumns = input(false);
    readonly autoHeight = input(false);
    readonly rowHeight = input(40);
    readonly multipleSelection = input(false);
    readonly pagination = input(true);
    readonly rowClassRules = input<RowClassRules | null>(null);
    // veld met een unieke sleutel per rij. Dan past ag-grid bij nieuwe rowData alleen de verschillen toe en blijven
    // pagina, sortering, filter en selectie staan (nodig als data in blokken binnenkomt)
    readonly rowId = input<string>();
    readonly rowDoubleClicked = output<RowDoubleClickedEvent>();
    readonly rowSelected = output<RowSelectedEvent>();
    // de geselecteerde records, bij iedere wijziging van de selectie (ook als die vervalt door nieuwe rowData)
    readonly selectieGewijzigd = output<unknown[]>();
    // export naar Excel in het menu van het grid. Het scherm doet de export zelf (soms eerst met een keuze)
    readonly exportEnabled = input(false);
    readonly exporteren = output<void>();

    // variablen in html formulier
    protected readonly menuIcon: IconDefinition = faBars;
    protected readonly sleepIcon: IconDefinition = faGripVertical;
    protected options: GridOptions = {
        theme: 'legacy',
        rowHeight: 40,
        headerHeight: 20,
        paginationAutoPageSize: true,
        rowSelection: 'single',
        pagination: true,
        onRowDoubleClicked: this.onRowDoubleClicked.bind(this),
        onRowClicked: this.onRowSelected.bind(this),
        onSelectionChanged: this.onSelectieGewijzigd.bind(this),
        onColumnResized: this.onKolomGewijzigd.bind(this),
        onColumnMoved: this.onKolomGewijzigd.bind(this),
        onColumnVisible: this.onKolomGewijzigd.bind(this),
        defaultColDef: {
            resizable: true,
            flex: 1
        }
    };
    protected defaultColDef: ColDef = {
        editable: false,              // Gaan niet editen in grid
        autoHeight: this.autoHeight(),
        filter: 'agTextColumnFilter', // use 'text' leden-filter by default
    };
    protected heeftEigenIndeling = false;          // de gebruiker heeft de kolommen aangepast (breedte, volgorde, zichtbaar)
    protected kiezerKolommen: { colId: string, naam: string, zichtbaar: boolean }[] = [];
    protected noRowsTemplate;
    protected loadingTemplate;

    // private variable voor ts script
    private readonly sharedService = inject(SharedService);
    private readonly storageService = inject(StorageService);
    private readonly zone = inject(NgZone);
    private readonly kiezer = viewChild.required(ModalComponent);
    private readonly gridHouder = viewChild.required<ElementRef<HTMLElement>>('gridHouder');

    private api: GridApi | undefined;
    private columnStateTimer: number | null = null;
    private resizeSubscription: Subscription;           // Abonneer op aanpassing van window grootte (of draaien mobiel)

    constructor() {
        this.loadingTemplate = '<span><img src="assets/img/zandloper.gif" alt="zandloper, even wachten" width=100px> Data wordt geladen .....</span>';
        this.noRowsTemplate = '<span>Geen informatie beschikbaar</span>';
    }

    ngOnInit() {
        this.defaultColDef.autoHeight = this.autoHeight();
        this.options.pagination = this.pagination();

        if (this.multipleSelection())
        {
            this.options.rowSelection = 'multiple'
            this.options.rowMultiSelectWithClick = true;
            // TODO test if this works to fix deprecation notice above.
            // this.options.rowSelection = {mode: 'multiRow', enableSelectionWithoutKeys: true}
        }

        const rowId = this.rowId();
        if (rowId) {
            this.options.getRowId = (params) => String(params.data[rowId]);
        }

        const rowClassRules = this.rowClassRules();
        if (rowClassRules) {
            this.options.rowClassRules = rowClassRules;
        }

        // Roep onWindowResize aan zodra we het event ontvangen hebben
        this.resizeSubscription = this.sharedService.onResize$.subscribe(() => {
            this.onWindowResize()
        });
    }

    ngOnDestroy(): void {
        if (this.columnStateTimer) {
            clearInterval(this.columnStateTimer);
        }

        if (this.resizeSubscription) {
            this.resizeSubscription.unsubscribe();
        }

        this.api = undefined;
    }

    ngOnChanges(changes: SimpleChanges): void {
        this.options.pagination = this.pagination();

        if (this.multipleSelection()) {
            this.options.rowSelection = 'multiple'
            this.options.rowMultiSelectWithClick = true;
        }
        else {
            this.options.rowSelection = 'single'
        }

        if (this.api) {
            this.api.setGridOption("columnDefs", this.columnDefs());
            this.zetKolomIndeling();
            this.api.setGridOption("rowData", this.rowData());

            if (Object.prototype.hasOwnProperty.call(changes, "loading")) {
                this.api.setGridOption("loading", changes["loading"].currentValue);
            }
        }
        else
        {
            console.log("no api", this.id())
        }
    }

    // zorg dat alle kolomen weer netjes binnen het scherm passen
    private onWindowResize() {
        this.sizeColumnsToFit();
    }

    protected gridReady(ready: GridReadyEvent) {
        console.log(this.id(), "grid ready")
        this.api = ready.api;

        try {
            this.storageService.verwijder(`kolombreedte-${this.id()}`);   // oude opslag van alleen de breedtes
        } catch {
            // geen opslag in de browser beschikbaar
        }
        // ngOnChanges kan al geweest zijn voordat het grid klaar was (bijv. als het grid pas verschijnt nadat de
        // data al opgehaald is, zoals bij het vergroten van het scherm): dan hier de rijen en laadstatus zetten,
        // anders blijft het grid leeg met de spinner
        this.api!.setGridOption("columnDefs", this.columnDefs());
        this.zetKolomIndeling();
        this.api!.setGridOption("rowData", this.rowData());
        this.api!.setGridOption("loading", this.loading());
        this.sizeColumnsToFit();

        this.columnStateTimer = window.setInterval(() => {
            this.sizeColumnsToFit()
        }, 5000)
    }

    private sizeColumnsToFit() {
        // heeft de gebruiker zelf kolommen breder of smaller gemaakt, dan die breedtes houden; de overige kolommen
        // vullen met flex de rest van de breedte. Een verborgen grid (bijv. in een gesloten popup of een andere tab)
        // heeft geen breedte: dan overslaan, anders geeft AG Grid waarschuwing #29
        if (this.api && !this.kolomIndeling() && this.gridHouder().nativeElement.clientWidth > 0) {
            if (this.sizeToFit()) {
                this.api.sizeColumnsToFit();
            }
            if (this.autoSizeColumns()) {
                this.api.autoSizeAllColumns(false);
            }
        }
    }

    // Menu: zet de kolommen terug zoals het scherm ze definieert (breedte, volgorde en welke kolommen zichtbaar zijn)
    protected resetKolommen() {
        try {
            this.storageService.verwijder(this.kolomIndelingSleutel());
        } catch {
            // geen opslag in de browser beschikbaar
        }
        this.heeftEigenIndeling = false;
        if (this.api) {
            this.api.resetColumnState();
            this.sizeColumnsToFit();
        }
        this.vulKiezer();
    }

    // Menu: open de popup om kolommen te tonen of te verbergen en de volgorde te wijzigen
    protected openKolomKiezer() {
        this.vulKiezer();
        this.kiezer().open();
    }

    protected sluitKolomKiezer() {
        this.kiezer().close();
    }

    // Kolomkiezer: kolom tonen of verbergen
    protected zetZichtbaar(colId: string, zichtbaar: boolean) {
        if (!this.api) {
            return;
        }
        this.api.setColumnsVisible([colId], zichtbaar);
        this.opslaanKolomIndeling();
        this.vulKiezer();
    }

    // Kolomkiezer: een kolom is versleept naar een andere plaats; de kolommen in het grid krijgen dezelfde volgorde.
    // Knoppenkolommen staan niet in de lijst en blijven vastgezet (pinned) aan de linkerkant
    protected kolomVerplaatst(event: CdkDragDrop<unknown>) {
        if (!this.api || event.previousIndex === event.currentIndex) {
            return;
        }
        moveItemInArray(this.kiezerKolommen, event.previousIndex, event.currentIndex);
        this.api.applyColumnState({
            state: this.kiezerKolommen.map(k => ({colId: k.colId})),
            applyOrder: true
        });
        this.opslaanKolomIndeling();
    }

    // Menu: export naar Excel; het scherm bepaalt hoe
    protected exporteer() {
        this.exporteren.emit();
    }

    // De gebruiker heeft in het grid een kolom versleept, breder/smaller gemaakt of weggesleept: onthoud de indeling.
    // Wijzigingen door de code zelf (source 'api', 'flex', 'sizeColumnsToFit' e.d.) tellen niet mee
    private onKolomGewijzigd(event: ColumnResizedEvent | ColumnMovedEvent | ColumnVisibleEvent) {
        if (!event.source.startsWith('ui') || ('finished' in event && !event.finished)) {
            return;
        }
        this.opslaanKolomIndeling();
    }

    // Bewaar breedte, volgorde en zichtbaarheid van de kolommen, per grid, lokaal in de browser. Alleen kolommen met
    // een veld: knoppenkolommen (verwijderen, herstellen, icons) hebben geen vaste sleutel en komen en gaan
    private opslaanKolomIndeling() {
        if (!this.api) {
            return;
        }
        const state = this.api.getColumnState().filter(k => this.isDataKolom(k.colId));
        // ag-grid roept dit soms buiten de Angular zone aan; in de zone zodat het menu direct bijgewerkt is
        this.zone.run(() => this.heeftEigenIndeling = true);
        try {
            this.storageService.opslaan(this.kolomIndelingSleutel(), state, -1);   // -1 = blijft bewaard
        } catch {
            // geen opslag in de browser beschikbaar (bijv. privé venster), dan alleen voor deze sessie
        }
    }

    // Zet de onthouden kolomindeling terug, na het zetten van de kolommen door het scherm
    private zetKolomIndeling() {
        const state = this.kolomIndeling();
        this.heeftEigenIndeling = !!state;
        if (this.api && state) {
            this.api.applyColumnState({state, applyOrder: true});
        }
    }

    private kolomIndeling(): ColumnState[] | null {
        try {
            return this.storageService.ophalen<ColumnState[]>(this.kolomIndelingSleutel());
        } catch {
            return null;
        }
    }

    private kolomIndelingSleutel(): string {
        return `kolommen-${this.id()}`;
    }

    // de kolommen in de kiezer: alle kolommen met een veld, in de huidige volgorde
    private vulKiezer() {
        if (!this.api) {
            this.kiezerKolommen = [];
            return;
        }
        this.kiezerKolommen = this.api.getAllGridColumns()
            .filter(c => this.isDataKolom(c.getColId()))
            .map(c => ({
                colId: c.getColId(),
                naam: c.getColDef().headerName || c.getColId(),
                zichtbaar: c.isVisible()
            }));
    }

    private isDataKolom(colId: string): boolean {
        const def = this.api?.getColumn(colId)?.getColDef();
        return !!def?.field;
    }

    private onRowDoubleClicked(event: RowDoubleClickedEvent) {
        this.rowDoubleClicked.emit(event);
    }

    private onRowSelected(event: RowSelectedEvent) {
        this.rowSelected.emit(event);
    }

    // Nieuwe rowData wordt gezet tijdens change detection (ngOnChanges) en wist de selectie. Daarom pas daarna melden,
    // anders wijzigt het scherm tijdens change detection. In de zone, zodat het scherm direct bijgewerkt wordt
    private onSelectieGewijzigd() {
        setTimeout(() => {
            if (this.api) {     // het grid kan intussen gesloten zijn
                this.zone.run(() => this.selectieGewijzigd.emit(this.selectedRecords()));
            }
        });
    }

    refreshGrid() {
        if (this.api) {
            this.api.refreshCells({force: true});
        }
    }

    filteredRecords() {
        const rowData: unknown[] = [];
        if (this.api) {
            this.api.forEachNodeAfterFilter(node => {
                rowData.push(node.data);
            });
        }
        return rowData;
    }

    selectedRecords() {
        if (this.api) {
            return this.api.getSelectedRows()
        }
        return []
    }
}
