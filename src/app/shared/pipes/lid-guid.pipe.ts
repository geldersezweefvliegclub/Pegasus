import { Pipe, PipeTransform, inject } from '@angular/core';
import { LedenService } from '../../services/apiservice/leden.service';

// Zet het ID van een lid (bijv. VLIEGER_ID van een start) om naar zijn GUID, voor een link als
// [queryParams]="{lid: start.VLIEGER_ID | lidGuid}". Helios.js vraagt een lid op met de GUID, niet met het ID.
// Niet pure: de ledenlijst kan later binnenkomen dan de template getekend wordt; het opzoeken is een Map, dus goedkoop
@Pipe({
    name: 'lidGuid',
    pure: false
})
export class LidGuidPipe implements PipeTransform {
    private readonly ledenService = inject(LedenService);

    transform(id: number | null | undefined): string {
        return this.ledenService.lidGuid(id) ?? '';      // leeg: de pagina meldt dat het lid niet gevonden is
    }
}
