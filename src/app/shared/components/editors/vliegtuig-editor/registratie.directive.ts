import { Directive } from '@angular/core';
import { AbstractControl, NG_VALIDATORS, ValidationErrors, Validator } from '@angular/forms';

// Geldige registratie, zoals PH-1234 of D-KABC: letters, een streepje, letters of cijfers, 4 tot 8 tekens.
// Gelijk aan de controle in Helios.js (normaliserenData() in vliegtuigen.controller.ts), zodat wat hier goed is ook
// door de API geaccepteerd wordt. Spaties aan het begin en eind haalt de API weg, die tellen dus niet mee
export function registratieGeldig(waarde: string | null | undefined): boolean {
    const registratie = (waarde ?? '').trim();
    return registratie.length >= 4 && registratie.length <= 8 && /^[A-Za-z]+-[A-Za-z0-9]+$/.test(registratie);
}

@Directive({
    selector: '[appRegistratieDirective]',
    providers: [{ provide: NG_VALIDATORS, useExisting: RegistratieDirective, multi: true }]
})
export class RegistratieDirective implements Validator {
    validate(control: AbstractControl): ValidationErrors | null {
        if (!control.value) {
            return null;    // leeg veld valt onder 'required'
        }
        return registratieGeldig(control.value) ? null : {registratie: {value: control.value}};
    }
}
