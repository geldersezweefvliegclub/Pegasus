import { Component, NgZone, OnChanges, OnDestroy, OnInit, SimpleChanges, Type, inject, input, output } from '@angular/core';
import {
    ColDef,
    ColumnResizedEvent,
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
import { faRotateLeft, IconDefinition } from '@fortawesome/free-solid-svg-icons';

@Component({
    selector: 'app-datatable',
    templateUrl: './datatable.component.html',
    styleUrls: ['./datatable.component.scss'],
    imports: [AgGridAngular, FaIconComponent]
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

    // variablen in html formulier
    protected readonly resetIcon: IconDefinition = faRotateLeft;
    protected options: GridOptions = {
        theme: 'legacy',
        rowHeight: 40,
        headerHeight: 20,
        paginationAutoPageSize: true,
        rowSelection: 'single',
        pagination: true,
        onRowDoubleClicked: this.onRowDoubleClicked.bind(this),
        onRowClicked: this.onRowSelected.bind(this),
        onColumnResized: this.onColumnResized.bind(this),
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
    protected heeftEigenBreedtes = false;          // de gebruiker heeft kolombreedtes aangepast, toon de resetknop
    protected noRowsTemplate;
    protected loadingTemplate;

    // private variable voor ts script
    private readonly sharedService = inject(SharedService);
    private readonly storageService = inject(StorageService);
    private readonly zone = inject(NgZone);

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
            this.zetKolomBreedtes();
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

        this.api!.setGridOption("columnDefs", this.columnDefs());
        this.zetKolomBreedtes();
        this.sizeColumnsToFit();

        this.columnStateTimer = window.setInterval(() => {
            this.sizeColumnsToFit()
        }, 5000)
    }

    private sizeColumnsToFit() {
        // heeft de gebruiker zelf kolommen breder of smaller gemaakt, dan die breedtes houden; de overige kolommen
        // vullen met flex de rest van de breedte
        if (this.api && !this.kolomBreedtes()) {
            if (this.sizeToFit()) {
                this.api.sizeColumnsToFit();
            }
            if (this.autoSizeColumns()) {
                this.api.autoSizeAllColumns(false);
            }
        }
    }

    // De gebruiker heeft een kolom breder of smaller gemaakt: onthoud de breedte, per grid, lokaal in de browser
    private onColumnResized(event: ColumnResizedEvent) {
        if (!event.finished || event.source !== 'uiColumnResized' || !event.columns) {
            return;
        }
        const breedtes = this.kolomBreedtes() ?? {};
        for (const kolom of event.columns) {
            breedtes[kolom.getColId()] = kolom.getActualWidth();
        }
        // ag-grid roept dit buiten de Angular zone aan; in de zone zodat de resetknop direct verschijnt
        this.zone.run(() => this.heeftEigenBreedtes = true);
        try {
            this.storageService.opslaan(this.kolomBreedteSleutel(), breedtes, -1);   // -1 = blijft bewaard
        } catch {
            // geen opslag in de browser beschikbaar (bijv. privé venster), dan alleen voor deze sessie
        }
    }

    // Resetknop: vergeet de eigen kolombreedtes en zet de kolommen terug zoals de schermcode ze definieert
    protected resetKolomBreedtes() {
        try {
            this.storageService.verwijder(this.kolomBreedteSleutel());
        } catch {
            // geen opslag in de browser beschikbaar
        }
        this.heeftEigenBreedtes = false;
        if (this.api) {
            this.api.resetColumnState();
            this.sizeColumnsToFit();
        }
    }

    // Zet de onthouden kolombreedtes; een kolom met een eigen breedte doet niet meer mee met flex
    private zetKolomBreedtes() {
        const breedtes = this.kolomBreedtes();
        this.heeftEigenBreedtes = !!breedtes;
        if (this.api && breedtes) {
            this.api.applyColumnState({
                state: Object.entries(breedtes).map(([colId, width]) => ({colId, width, flex: null}))
            });
        }
    }

    private kolomBreedtes(): Record<string, number> | null {
        try {
            return this.storageService.ophalen<Record<string, number>>(this.kolomBreedteSleutel());
        } catch {
            return null;
        }
    }

    private kolomBreedteSleutel(): string {
        return `kolombreedte-${this.id()}`;
    }

    private onRowDoubleClicked(event: RowDoubleClickedEvent) {
        this.rowDoubleClicked.emit(event);
    }

    private onRowSelected(event: RowSelectedEvent) {
        this.rowSelected.emit(event);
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
