import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconDefinition } from '@fortawesome/free-regular-svg-icons';
import { faUserShield } from '@fortawesome/free-solid-svg-icons';
import { ToegangsrechtenService } from '../../../services/apiservice/toegangsrechten.service';
import { TypesService } from '../../../services/apiservice/types.service';
import { HeliosToegangsrecht, HeliosType } from '../../../types/Helios';
import { ErrorMessage } from '../../../types/Utils';
import { PegasusCardComponent } from '../../../shared/components/pegasus-card/pegasus-card.component';
import { ErrorComponent } from '../../../shared/components/error/error.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';

// ref_types groepen waaruit een toegangsrecht zijn rol haalt, zie controleerRol() in permissie.service.ts van Helios.js
const GROEP_LIDMAATSCHAP = 6;
const GROEP_ROLLEN = 27;
const ROL_BEHEERDER = 2700;     // heeft altijd toegang tot alles, toegangsrechten zijn niet nodig
const ROL_IEDEREEN = 2750;      // iedere ingelogde gebruiker
const LIDTYPE_SYSTEEM_ACCOUNT = 613;   // account van een koppeling: heeft de rol Iedereen niet, alleen de eigen toegangsrechten

interface Module {
    naam: string;               // bijv Leden
    functies: string[];         // bijv Leden.UpdateObject, zonder de wildcard Leden.*
}

// Beheer van ref_permissie: per rol (of lidtype) aanvinken welke endpoints van Helios.js gebruikt mogen worden.
// Aanvinken maakt het toegangsrecht aan (of herstelt een eerder verwijderd), uitvinken verwijdert het toegangsrecht
@Component({
    selector: 'app-toegangsrechten-page',
    host: { class: 'scherm-pagina' },
    templateUrl: './toegangsrechten-page.component.html',
    styleUrls: ['./toegangsrechten-page.component.scss'],
    imports: [FormsModule, PegasusCardComponent, ErrorComponent, LoaderComponent]
})
export class ToegangsrechtenPageComponent implements OnInit {
    protected readonly iconCardIcon: IconDefinition = faUserShield;
    protected readonly ROL_BEHEERDER = ROL_BEHEERDER;

    protected rollen: HeliosType[] = [];
    protected lidTypes: HeliosType[] = [];
    protected rolId = ROL_IEDEREEN;
    protected zoekTekst = '';
    protected modules: Module[] = [];
    protected isLoading = true;
    protected bezig = new Set<string>();       // endpoints die nu opgeslagen worden, checkbox even uit
    protected error: ErrorMessage | undefined;

    private readonly toegangsrechtenService = inject(ToegangsrechtenService);
    private readonly typesService = inject(TypesService);

    private toegangsrechten: HeliosToegangsrecht[] = [];      // actief, alle rollen
    private verwijderd: HeliosToegangsrecht[] = [];      // verwijderd, alle rollen. Opnieuw aanvinken = herstellen

    ngOnInit(): void {
        Promise.all([
            this.typesService.getTypes(),
            this.toegangsrechtenService.getEndpoints(),
        ]).then(([types, endpoints]) => {
            const opVolgorde = (a: HeliosType, b: HeliosType) => (a.SORTEER_VOLGORDE ?? 0) - (b.SORTEER_VOLGORDE ?? 0);
            this.rollen = (types ?? []).filter(t => t.GROEP == GROEP_ROLLEN).sort(opVolgorde);
            this.lidTypes = (types ?? []).filter(t => t.GROEP == GROEP_LIDMAATSCHAP).sort(opVolgorde);
            this.modules = this.maakModules(endpoints);
            return this.opvragen();
        }).catch(e => this.error = e)
          .finally(() => this.isLoading = false);
    }

    // modules die passen bij de zoektekst, op module naam of functie naam
    protected gefilterdeModules(): Module[] {
        const zoek = this.zoekTekst.trim().toLowerCase();
        if (!zoek) {
            return this.modules;
        }
        return this.modules
            .map(m => m.naam.toLowerCase().includes(zoek) ? m : {...m, functies: m.functies.filter(f => f.toLowerCase().includes(zoek))})
            .filter(m => m.functies.length > 0 || m.naam.toLowerCase().includes(zoek));
    }

    // heeft de gekozen rol dit endpoint (of de wildcard Module.*) zelf in ref_permissie staan
    protected heeftRecht(endpoint: string): boolean {
        return !!this.zoek(this.toegangsrechten, endpoint);
    }

    // functie is al toegestaan via de wildcard van de module
    protected viaModule(module: Module): boolean {
        return this.heeftRecht(`${module.naam}.*`);
    }

    // Iedere gebruiker heeft de rol Iedereen, behalve een systeem account (lidtype 613, de koppelingen): die mag alleen
    // wat voor het lidtype zelf is aangevinkt. Wat Iedereen mag (de functie zelf of Module.*), mag de gekozen rol dus ook
    protected viaIedereen(endpoint: string): boolean {
        if (this.rolId === ROL_IEDEREEN || this.rolId === LIDTYPE_SYSTEEM_ACCOUNT) {
            return false;
        }
        const module = endpoint.split('.')[0];
        return !!this.zoek(this.toegangsrechten, endpoint, ROL_IEDEREEN) || !!this.zoek(this.toegangsrechten, `${module}.*`, ROL_IEDEREEN);
    }

    // toegestaan zonder dat de gekozen rol er zelf een toegangsrecht voor heeft: checkbox aan, uitgeschakeld en grijs
    protected geerfd(endpoint: string, module: Module): boolean {
        return this.viaIedereen(endpoint) || (!endpoint.endsWith('.*') && this.viaModule(module));
    }

    // waarom een geërfde checkbox aan staat, voor de tooltip
    protected geerfdVan(endpoint: string, module: Module): string {
        if (this.viaIedereen(endpoint)) {
            return 'Toegestaan via de rol Iedereen';
        }
        return this.viaModule(module) ? `Toegestaan via ${module.naam}.*` : endpoint;
    }


    // functienaam zonder de module, bijv UpdateObject
    protected functieNaam(endpoint: string): string {
        return endpoint.substring(endpoint.indexOf('.') + 1);
    }

    // checkbox aan- of uitgevinkt
    protected wijzig(endpoint: string, aan: boolean): void {
        this.bezig.add(endpoint);
        this.error = undefined;

        let actie: Promise<unknown>;
        if (aan) {
            const oud = this.zoek(this.verwijderd, endpoint);   // eerder verwijderd: herstellen, rol + endpoint is uniek
            actie = oud ? this.toegangsrechtenService.restoreToegangsrecht(oud.GUID) : this.toegangsrechtenService.addToegangsrecht(this.rolId, endpoint);
        } else {
            actie = this.toegangsrechtenService.deleteToegangsrecht(this.zoek(this.toegangsrechten, endpoint)!.GUID);
        }

        actie.then(() => this.opvragen())
            .catch(e => this.error = e)
            .finally(() => this.bezig.delete(endpoint));
    }

    private async opvragen(): Promise<void> {
        [this.toegangsrechten, this.verwijderd] = await Promise.all([
            this.toegangsrechtenService.getToegangsrechten(),
            this.toegangsrechtenService.getToegangsrechten(true),
        ]);
    }

    private zoek(lijst: HeliosToegangsrecht[], endpoint: string, rolId = this.rolId): HeliosToegangsrecht | undefined {
        return lijst.find(p => p.ROL_ID == rolId && p.ENDPOINT == endpoint);
    }

    // endpoints per module, de wildcards (Module.*) horen bij de module zelf
    private maakModules(endpoints: string[]): Module[] {
        const modules = new Map<string, string[]>();
        for (const endpoint of endpoints) {
            const naam = endpoint.split('.')[0];
            const functies = modules.get(naam) ?? [];
            if (!endpoint.endsWith('.*')) {
                functies.push(endpoint);
            }
            modules.set(naam, functies);
        }
        return [...modules.entries()]
            .map(([naam, functies]) => ({naam, functies: functies.sort()}))
            .sort((a, b) => a.naam.localeCompare(b.naam));
    }
}
