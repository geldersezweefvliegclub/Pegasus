import { Component, OnInit, inject, output, viewChild } from '@angular/core';
import { ModalComponent } from '../modal/modal.component';
import { FacturenService } from '../../../services/apiservice/facturen.service';
import { ErrorMessage, SuccessMessage } from '../../../types/Utils';
import {HeliosTransactiesDataset} from "../../../types/Helios";
import {DateTime} from "luxon";
import { ErrorComponent } from '../error/error.component';
import { NgbProgressbar } from '@ng-bootstrap/ng-bootstrap';
import { IconButtonComponent } from '../icon-button/icon-button.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faSpinner } from '@fortawesome/free-solid-svg-icons';

// pauze tussen twee facturen, zodat de MQTT bus (en helios-sync) niet te zwaar belast wordt
const PAUZE_TUSSEN_FACTUREN_MS = 300;

// na de laatste factuur zo lang "Verwerken" tonen: helios-sync maakt de facturen aan in e-Boekhouden en zet het
// factuurnummer terug in Helios (FACTUUR_NUMMER of EXT_REF), dat kost even tijd
const VERWERKEN_MS = 3000;

@Component({
    selector: 'app-factuur-uploaden',
    templateUrl: './uploaden.component.html',
    styleUrls: ['./uploaden.component.scss'],
    imports: [ErrorComponent, ModalComponent, NgbProgressbar, IconButtonComponent, FaIconComponent]
})
export class FactuurUploadenComponent implements OnInit {
  success: SuccessMessage | undefined;

  // de popup is gesloten: het scherm ververst het grid, zodat de factuurnummers van helios-sync zichtbaar worden
  readonly gesloten = output<void>();

  // variablen in html formulier
  protected isBezig: boolean;
  protected isVerwerken: boolean;             // alles geupload, wachten tot helios-sync klaar is (VERWERKEN_MS)
  protected isKlaar: boolean;
  protected readonly verwerkenIcon = faSpinner;
  protected counter: number;
  protected max: number;
  protected error: ErrorMessage | undefined;

  // private variable voor ts script
  private readonly facturenService = inject(FacturenService);
  private readonly popup = viewChild.required(ModalComponent);

  private IDs: number[] = [];                 // leden, voor de DDWV transactie facturen
  private factuurGuids: string[] = [];        // facturen, voor de contributie facturen
  private transacties: HeliosTransactiesDataset[] = [];
  private uploadRun = 0;                      // volgnummer van de upload; wijzigt bij sluiten van de popup, dan stopt de lopende upload

  ngOnInit(): void {
    this.isBezig = false;
    this.isVerwerken = false;
    this.isKlaar = false;
  }

  // Contributie en facturen factuur-uploaden
  showPopupAndUploadFacturen(GUIDs: string[]) {
    this.popup().open();
    this.factuurGuids = GUIDs;
    this.counter = 0;
    this.max = GUIDs.length;
    this.isBezig = true;
    this.isVerwerken = false;
    this.isKlaar = false;

    this.uploadEnkeleFactuur(0, ++this.uploadRun);
  }

  // DDWV facturen factuur-uploaden vanuit transacties
  showPopupAndUploadTransacties(transacties: HeliosTransactiesDataset[], datum: DateTime) {

    if (transacties.length > 0)
    {
      this.transacties = transacties;
      this.IDs = [];                          // alleen de leden van deze upload, niet die van een vorige

      this.popup().open();
      this.counter = 0;
      this.isBezig = true;
      this.isVerwerken = false;
      this.isKlaar = false;

      this.transacties.forEach(transactie => {
        if (transactie.LID_ID)
        {
          if (!this.IDs.includes(transactie.LID_ID))
          {
            this.IDs.push(transactie.LID_ID);
          }
        }
      })
      this.max = this.IDs.length;
      this.uploadEnkeleTransactieFactuur(0, datum, ++this.uploadRun);
    }
  }

  private uploadEnkeleFactuur(sequence: number, run: number)
  {
    if (run !== this.uploadRun) {   // geannuleerd
      return;
    }
    this.counter = sequence + 1;
    this.facturenService.uploadFactuur(this.factuurGuids[sequence]).then(() => {
      if (this.counter < this.factuurGuids.length) {
        setTimeout(() => this.uploadEnkeleFactuur(this.counter, run), PAUZE_TUSSEN_FACTUREN_MS);
      }
      else {
        this.verwerken(run);
      }
    }).catch(e => {
      this.isBezig = false;
      this.isKlaar = true;
      this.counter--;
      this.error = e;
    });
  }

  private uploadEnkeleTransactieFactuur(sequence: number, datum: DateTime, run: number)
  {
    if (run !== this.uploadRun) {   // geannuleerd
      return;
    }
    this.counter = sequence + 1;
    this.facturenService.uploadTransactieFactuur(this.IDs[sequence], datum).then(() => {
      if (this.counter < this.IDs.length) {
        setTimeout(() => this.uploadEnkeleTransactieFactuur(this.counter, datum, run), PAUZE_TUSSEN_FACTUREN_MS);
      }
      else {
        this.verwerken(run);
      }
    }).catch(e => {
      this.isBezig = false;
      this.isKlaar = true;
      this.counter--;
      this.error = e;
    });
  }

  // Alles geupload: VERWERKEN_MS "Verwerken" tonen (in plaats van de progress bar), daarna gereed
  private verwerken(run: number) {
    this.isBezig = false;
    this.isVerwerken = true;
    setTimeout(() => {
      if (run === this.uploadRun) {   // popup niet intussen gesloten
        this.isVerwerken = false;
        this.isKlaar = true;
      }
    }, VERWERKEN_MS);
  }

  // Annuleren: popup sluiten. Het sluiten stopt het uploaden (stopUploaden)
  protected closePopup() {
    this.popup().close();
  }

  // De popup is gesloten (Annuleren, kruisje of Escape): na de factuur die nu bezig is geen volgende meer uploaden,
  // en het scherm laten weten dat het grid ververst moet worden
  protected stopUploaden() {
    this.uploadRun++;
    this.isBezig = false;
    this.isVerwerken = false;
    this.gesloten.emit();
  }
}
