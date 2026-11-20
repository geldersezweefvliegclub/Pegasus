import { Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, viewChild } from '@angular/core';
import { SuccessMessage } from '../../../types/Utils';
import { NgClass } from '@angular/common';

@Component({
    selector: 'app-success',
    templateUrl: './success.component.html',
    styleUrls: ['./success.component.scss'],
    imports: [NgClass]
})
export class SuccessComponent implements OnChanges, OnDestroy {
    @Input() success: SuccessMessage | undefined = undefined;
    readonly errorOverlay = viewChild.required<ElementRef>('successOverlay');

    // variablen in html formulier
    protected showSuccess = false;

    // private variable voor ts script
    private readonly toonDuurMs = 5000;
    private verbergTimer: ReturnType<typeof setTimeout> | undefined;

    ngOnChanges(_: SimpleChanges) {
        // een eventuele timer van een eerdere melding stoppen, anders verbergt die de nieuwe melding te vroeg
        clearTimeout(this.verbergTimer);

        this.showSuccess = this.success !== undefined;
        if (!this.showSuccess) {
            return;
        }

        this.verbergTimer = setTimeout(() => {
            this.showSuccess = false;
        }, this.toonDuurMs);
    }

    ngOnDestroy(): void {
        clearTimeout(this.verbergTimer);
    }
}
