import { Component, OnDestroy, OnInit, inject, viewChild } from '@angular/core';
import { HeliosFacturenDataset } from '../../../types/Helios';
import { Subscription } from 'rxjs';
import { ColDef, RowClassParams } from 'ag-grid-community';
import { nummerSort } from '../../../utils/Utils';
import { DeleteActionComponent } from '../../../shared/components/datatable/delete-action/delete-action.component';
import { RestoreActionComponent } from '../../../shared/components/datatable/restore-action/restore-action.component';
import { IconDefinition } from '@fortawesome/free-regular-svg-icons';
import { faLayerGroup } from '@fortawesome/free-solid-svg-icons';
import { ErrorMessage, SuccessMessage } from '../../../types/Utils';
import { LoginService } from '../../../services/apiservice/login.service';
import * as xlsx from 'xlsx';
import { FacturenService } from '../../../services/apiservice/facturen.service';
import { SharedService } from '../../../services/shared/shared.service';
import { TypeRenderComponent } from './type-render/type-render.component';
import { DatatableComponent } from '../../../shared/components/datatable/datatable.component';
import { LeeftijdRenderComponent } from './leeftijd-render/leeftijd-render.component';
import { GefactureerdRenderComponent } from './gefactureerd-render/gefactureerd-render.component';
import { FactuurUploadenComponent } from '../../../shared/components/factuur-uploaden/uploaden.component';
import { ErrorComponent } from '../../../shared/components/error/error.component';
import { IconButtonComponent } from '../../../shared/components/icon-button/icon-button.component';
import { PegasusCardComponent } from '../../../shared/components/pegasus-card/pegasus-card.component';
import { StatusButtonComponent } from '../../../shared/components/status-button/status-button.component';
import { SuccessComponent } from '../../../shared/components/success/success.component';
import { ZoekbarComponent } from '../../../shared/components/zoekbar/zoekbar.component';

@Component({
    selector: 'app-facturen-scherm',
    host: { class: 'scherm-pagina' },
    templateUrl: './facturen-scherm.component.html',
    styleUrls: ['./facturen-scherm.component.scss'],
    imports: [DatatableComponent, ErrorComponent, FactuurUploadenComponent, IconButtonComponent, PegasusCardComponent, StatusButtonComponent, SuccessComponent, ZoekbarComponent]
})
export class FacturenSchermComponent implements OnInit, OnDestroy {
  // variablen in html formulier
  protected data:HeliosFacturenDataset[] = [];
  protected isLoading = false;
  protected jaar = 1900;                        // gekozen jaar
  protected mode = 'facturen';                  // welke mode is actief
  protected columns: ColDef[];
  protected rowClassRules = {
    'rode_regel_niet_inzetbaar': (params: RowClassParams) => !params.data.LIDNR || params.data.OPGEZEGD,
  }
  protected frameworkComponents = {
    deleteAction: DeleteActionComponent,
    restoreAction: RestoreActionComponent,
    typeRender: TypeRenderComponent,
    leeftijdRender: LeeftijdRenderComponent,
    gefactureerdRender: GefactureerdRenderComponent
  };
  protected iconCardIcon: IconDefinition = faLayerGroup;
  protected zoekString: string;
  protected filterOn = false;          // toon alleen facturen zonder factuurnummer, dus nog niet in de boekhouding
  protected deleteMode = false;        // zitten we in delete mode om facturen te kunnen verwijderen
  protected heeftSelectie = false;     // zijn er records geselecteerd, zo niet dan zijn de actieknoppen verborgen
  protected magVerwijderen = false;
  protected magExporten = false;
  protected success: SuccessMessage | undefined;
  protected error: ErrorMessage | undefined;

  // private variable voor ts script
  private readonly loginService = inject(LoginService);
  private readonly sharedService = inject(SharedService);
  private readonly facturenService = inject(FacturenService);
  private readonly grid = viewChild.required(DatatableComponent);
  private readonly uploaden = viewChild.required(FactuurUploadenComponent);

  private facturenData:HeliosFacturenDataset[] = [];
  private teDoenData:HeliosFacturenDataset[] = [];
  private dbEventAbonnement: Subscription;    // Abonneer op aanpassingen in de database
  private datumAbonnement: Subscription;      // volg de keuze van de kalender
  private maandAbonnement: Subscription;      // volg de keuze van de kalender
  private dataColumns: ColDef[] = [
    {field: 'ID', headerName: 'ID',  sortable: true, hide: true, comparator: nummerSort},
    {field: 'LIDNR', headerName: 'Lid nummer', sortable: true},
    {field: 'FACTUUR_NUMMER', headerName: 'Factuur nummer', sortable: true},
    {field: 'OMSCHRIJVING', headerName: 'Omschrijving', sortable: true},
    {field: 'GEFACTUREERD', headerName: 'Gefactureerd', cellRenderer:'gefactureerdRender', sortable: true}
  ];
  private teDoenColumns: ColDef[] = [
    {field: 'NAAM', headerName: 'Naam', headerCheckboxSelection:true, checkboxSelection: true, sortable: true},
    {field: 'LIDMAATSCHAP', headerName: 'Lidmaatschap', cellRenderer:'typeRender',  sortable: true},
    {field: 'CONTRIBUTIE', headerName: 'Contributie', cellRenderer:'typeRender', sortable: true},
    {field: 'ID', headerName: 'ID',  sortable: true, hide: true, comparator: nummerSort},
    {field: 'LEEFTIJD', headerName: 'LEEFTIJD', cellRenderer:'leeftijdRender', sortable: true},
    {field: 'LIDNR', headerName: 'Lid nummer', sortable: true},
    {field: 'FACTUUR_NUMMER', headerName: 'Factuur nummer', sortable: true},
    {field: 'OMSCHRIJVING', headerName: 'Omschrijving', sortable: true},
    {field: 'GEFACTUREERD', headerName: 'Gefactureerd', cellRenderer:'gefactureerdRender', sortable: true}
  ];

  // kolom om record te verwijderen
  private deleteColumn: ColDef[] = [{
    pinned: 'left',
    maxWidth: 100,
    initialWidth: 100,
    resizable: false,
    suppressSizeToFit:true,
    hide: false,
    cellRenderer: 'deleteAction', headerName: '', sortable: false,
    cellRendererParams: {
      onDeleteClicked: (ID: number, GUID: string) => {
        if (ID != null) {
          this.facturenService.deleteFactuur(GUID).catch((e) => this.error = e)
        }
      }
    },
  }];
  private naamColumn: ColDef[] = [
    {field: 'NAAM', headerName: 'Naam',  sortable: true}
  ]
  private naamSelColumn: ColDef[] = [
    {field: 'NAAM', headerName: 'Naam', headerCheckboxSelection:true, checkboxSelection: true, sortable: true}
  ]
  private zoekTimer: number;                  // kleine vertraging om starts ophalen te beperken

  ngOnInit(): void {
    // Op safari hebben we een korte vertraging nodig op te zorgen dat initialisatie gedaan is
    setTimeout(() => {
      // de datum zoals die in de kalender gekozen is
      this.datumAbonnement = this.sharedService.ingegevenDatum.subscribe(datum => {
        // ophalen is alleen nodig als er een ander jaar gekozen is in de kalendar
        const ophalen = ((this.data === undefined) || (this.jaar !== datum.year))
        this.jaar = datum.year;
        if (ophalen) {
          this.data = [];
          this.opvragen();
        }
      });

      // de datum zoals die in de kalender gekozen is
      this.maandAbonnement = this.sharedService.kalenderMaandChange.subscribe(jaarMaand => {
        if (jaarMaand.year > 1900) {        // 1900 is bij initialisatie
          // ophalen is alleen nodig als er een ander jaar gekozen is in de kalendar
          const ophalen = ((this.data === undefined) || (this.jaar !== jaarMaand.year))
          this.jaar = jaarMaand.year;
          if (ophalen) {
            this.data = [];
            this.opvragen();
          }
        }
      })

      this.dbEventAbonnement = this.sharedService.heliosEventFired.subscribe(ev => {
        if (ev.tabel === "Facturen") {
          this.opvragen();
        }
      });
    }, 250);

    // plaats de juiste kolommen in het grid
    this.kolomDefinitie();
    this.opvragen();
    this.zetPermissie();
  }

  ngOnDestroy(): void {
    if (this.dbEventAbonnement)     this.dbEventAbonnement.unsubscribe();
    if (this.maandAbonnement)       this.maandAbonnement.unsubscribe();
    if (this.datumAbonnement)       this.datumAbonnement.unsubscribe();
  }

  // schakelen tussen deleteMode JA/NEE. In deleteMode kun je vliegtuigen verwijderen
  protected deleteModeJaNee() {
    this.deleteMode = !this.deleteMode;
    this.kolomDefinitie();
  }

  private zetPermissie() {
    const ui = this.loginService.userInfo?.Userinfo;
    // TODO: rechtencontrole voor toevoegen en wijzigen van facturen ontbreekt. Er was magToevoegen en magWijzigen
    //  (alleen isBeheerder), maar die werden nergens gecontroleerd. Bepalen of dit nodig is en dan in de UI toepassen
    this.magVerwijderen = (ui?.isBeheerder) ? true : false;
    this.magExporten = (ui?.isBeheerder) ? true : false;
  }

  // Welke kolommen moet worden getoond in het grid
  private kolomDefinitie() {
    if (!this.deleteMode) {
      if (this.mode === 'facturen') {
        this.columns = this.naamSelColumn.concat(this.dataColumns);
      }
      else {
        this.columns = this.teDoenColumns;
      }
    } else {
      this.columns = this.deleteColumn.concat(this.naamColumn.concat(this.dataColumns));
    }
  }

  // Opvragen van de starts via de api
  protected opvragen() {
    clearTimeout(this.zoekTimer);

    this.zoekTimer = window.setTimeout(() => {
      this.isLoading = true;
      this.facturenService.getFacturen(this.jaar, this.zoekString).then((dataset) => {
        this.isLoading = false;

        this.facturenData = dataset;

        if (this.mode === 'facturen') {
            this.data = this.gefilterdeFacturen();
        }
      }).catch(e => {
        this.isLoading = false;
        this.error = e;
      });

      this.facturenService.nogTeFactureren(this.jaar).then((dataset) => {
        this.teDoenData = dataset

        if (this.mode === 'nogTeDoen') {
          this.data = dataset;
        }
      }).catch(e => {
        this.isLoading = false;
        this.error = e;
      });
    }, 400);
  }

  // Export naar excel
  protected exportDataset() {
    const ws = xlsx.utils.json_to_sheet(this.data);
    const wb: xlsx.WorkBook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, 'Blad 1');
    xlsx.writeFile(wb, 'facturen ' + new Date().toJSON().slice(0,10) +'.xlsx');
  }

  protected modeSwitch() {
    this.deleteMode = false;
    if (this.mode === 'facturen')
    {
      this.mode = 'nogTeDoen';
      this.data = this.teDoenData;
    }
    else {
      this.mode = 'facturen';
      this.data = this.gefilterdeFacturen();
    }
    this.kolomDefinitie()
  }

  // Filter aan/uit: facturen die al in de boekhouding staan wel of niet tonen
  protected filter(actief: boolean) {
    this.filterOn = actief;
    this.data = this.gefilterdeFacturen();
  }

  // helios-sync vult FACTUUR_NUMMER zodra de factuur in de boekhouding is aangemaakt
  private gefilterdeFacturen(): HeliosFacturenDataset[] {
    return this.filterOn ? this.facturenData.filter(f => !f.FACTUUR_NUMMER) : this.facturenData;
  }

  protected maakFacturen() {
    // "Nog te doen" (NogTeFactureren) geeft ledenrecords: de GUID van de rij is de GUID van het lid
    const ledenGuid: string[] = [];

    this.grid().selectedRecords().forEach(row => {
        if ((row.LIDNR) && (row.GUID) && (row.GEFACTUREERD == null || row.GEFACTUREERD == undefined)) {
          ledenGuid.push(row.GUID);
        }
    })

    this.facturenService.aanmakenFacturen (this.jaar, ledenGuid).then(() => {
      this.success = {titel:"Facturen",beschrijving: ledenGuid.length + " facturen aangemaakt"}
      this.modeSwitch();
      this.opvragen();
    }).catch(e => {
      this.error = e;
    });
  }

  protected uploadenFacturen() {
    const GUIDs: string[] = [];

    this.grid().selectedRecords().forEach(row => {
      if (row.GUID && !row.FACTUUR_NUMMER) {
        GUIDs.push(row.GUID);
      }
    })

    if (GUIDs.length > 0) {
      this.uploaden().showPopupAndUploadFacturen(GUIDs);
    }
  }
}

