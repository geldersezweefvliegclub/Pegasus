import { Component, OnInit, inject, viewChild } from '@angular/core';
import { ModalComponent } from '../modal/modal.component';
import { FacturenService } from '../../../services/apiservice/facturen.service';
import { ErrorMessage, SuccessMessage } from '../../../types/Utils';
import {HeliosTransactiesDataset} from "../../../types/Helios";
import {DateTime} from "luxon";
import { ErrorComponent } from '../error/error.component';
import { NgbProgressbar } from '@ng-bootstrap/ng-bootstrap';
import { IconButtonComponent } from '../icon-button/icon-button.component';

@Component({
    selector: 'app-factuur-uploaden',
    templateUrl: './uploaden.component.html',
    styleUrls: ['./uploaden.component.scss'],
    imports: [ErrorComponent, ModalComponent, NgbProgressbar, IconButtonComponent]
})
export class FactuurUploadenComponent implements OnInit {
  success: SuccessMessage | undefined;

  // variablen in html formulier
  protected isBezig: boolean;
  protected isKlaar: boolean;
  protected counter: number;
  protected max: number;
  protected error: ErrorMessage | undefined;

  // private variable voor ts script
  private readonly facturenService = inject(FacturenService);
  private readonly popup = viewChild.required(ModalComponent);

  private IDs: number[] = [];                 // leden, voor de DDWV transactie facturen
  private factuurGuids: string[] = [];        // facturen, voor de contributie facturen
  private transacties: HeliosTransactiesDataset[] = [];

  ngOnInit(): void {
    this.isBezig = false;
    this.isKlaar = false;
  }

  // Contributie en facturen factuur-uploaden
  showPopupAndUploadFacturen(GUIDs: string[]) {
    this.popup().open();
    this.factuurGuids = GUIDs;
    this.counter = 0;
    this.max = GUIDs.length;
    this.isBezig = true;
    this.isKlaar = false;

    this.uploadEnkeleFactuur(0);
  }

  // DDWV facturen factuur-uploaden vanuit transacties
  showPopupAndUploadTransacties(transacties: HeliosTransactiesDataset[], datum: DateTime) {

    if (transacties.length > 0)
    {
      this.transacties = transacties;

      this.popup().open();
      this.counter = 0;
      this.isBezig = true;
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
      this.uploadEnkeleTransactieFactuur(0, datum);
    }
  }

  private uploadEnkeleFactuur(sequence: number)
  {
    this.counter = sequence + 1;
    this.facturenService.uploadFactuur(this.factuurGuids[sequence]).then(() => {
      if (this.counter < this.factuurGuids.length) {
        this.uploadEnkeleFactuur(this.counter)
      }
      else {
        this.isBezig = false;
        this.isKlaar = true;
      }
    }).catch(e => {
      this.isBezig = false;
      this.isKlaar = true;
      this.counter--;
      this.error = e;
    });
  }

  private uploadEnkeleTransactieFactuur(sequence: number, datum: DateTime)
  {
    this.counter = sequence + 1;
    this.facturenService.uploadTransactieFactuur(this.IDs[sequence], datum).then(() => {
      if (this.counter < this.IDs.length) {
        this.uploadEnkeleTransactieFactuur(this.counter, datum)
      }
      else {
        this.isBezig = false;
        this.isKlaar = true;
      }
    }).catch(e => {
      this.isBezig = false;
      this.isKlaar = true;
      this.counter--;
      this.error = e;
    });
  }

  protected closePopup() {
    this.popup().close();
  }
}
