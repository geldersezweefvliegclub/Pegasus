import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { LoginService } from '../apiservice/login.service';
import { HeliosUserinfo } from '../../types/Helios';

export type Rechten = NonNullable<HeliosUserinfo['Userinfo']>;

// Welke rollen een scherm mogen openen - de enige plek waar dit staat. De router gebruikt het via rolGuard(), het menu
// (toonMenuItems() in navigatie.component.ts) om te bepalen welke menu items getoond worden. Daardoor is een scherm
// dat niet in het menu staat ook niet via de URL te openen.
// Schermgrootte en verborgen menu items (pegasus.config.json) bepalen alleen of het menu item zichtbaar is, niet de toegang
export const schermRechten = {
    hoofdscherm:   (_: Rechten) => true,
    dashboard:     (r: Rechten) => !r.isStarttoren,                                   // starttoren heeft geen dashboard
    aanmelden:     (_: Rechten) => true,
    vluchten:      (_: Rechten) => true,
    daginfo:       (r: Rechten) => !!(r.isBeheerder || r.isBeheerderDDWV || r.isInstructeur || r.isCIMT || r.isStarttoren || r.isDDWVCrew),
    tracks:        (r: Rechten) => !!(r.isBeheerder || r.isInstructeur || r.isCIMT),
    reserveringen: (r: Rechten) => !!(r.isClubVlieger || r.isStarttoren),
    leden:         (r: Rechten) => !!(r.isDDWV || r.isClubVlieger || r.isStarttoren),    // niet voor zusterclubs e.d.
    vliegtuigen:   (r: Rechten) => !r.isDDWV,                                          // DDWV'ers niet
    profiel:       (r: Rechten) => !!(r.isDDWV || r.isClubVlieger),                     // alleen echte gebruikers
    rooster:       (r: Rechten) => !!(r.isDDWV || r.isClubVlieger),
    documenten:    (r: Rechten) => !!(r.isClubVlieger || r.isStarttoren),
    journaal:      (r: Rechten) => !!(r.isClubVlieger || r.isStarttoren),
    audit:         (r: Rechten) => !r.isStarttoren,                                   // starttoren heeft geen beheer menu; een lid ziet alleen zijn eigen audit records
    agenda:        (r: Rechten) => !!r.isBeheerder,
    types:         (r: Rechten) => !!r.isBeheerder,
    competenties:  (r: Rechten) => !!r.isBeheerder,
    toegangsrechten: (r: Rechten) => !!r.isBeheerder,
    rapportage:    (r: Rechten) => !!(r.isBeheerder || r.isCIMT),
    facturen:      (r: Rechten) => !!r.isBeheerder,
    transacties:   (r: Rechten) => !!(r.isBeheerder || r.isBeheerderDDWV),
};

export type SchermPad = keyof typeof schermRechten;

// waar een gebruiker naartoe gaat als hij een scherm niet mag openen: het eerste scherm uit deze lijst dat wel mag
const uitwijkSchermen: SchermPad[] = ['dashboard', 'vluchten'];

// Scherm alleen openen als de gebruiker de juiste rol heeft, anders naar het eerste scherm dat wel mag.
// Altijd na ingelogdGuard gebruiken: niet ingelogd laat deze guard door, ingelogdGuard stuurt dan naar de login pagina
export const rolGuard = (scherm: SchermPad): CanActivateFn => () => {
    const loginService = inject(LoginService);

    // isIngelogd() haalt na een page refresh de userInfo uit de session storage, daarna is userInfo beschikbaar
    if (!loginService.isIngelogd()) {
        return true;
    }

    // zonder rechten kunnen we niets controleren; doorlaten voorkomt een redirect lus, de API controleert de rechten zelf
    const rechten = loginService.userInfo?.Userinfo;
    if (!rechten || schermRechten[scherm](rechten)) {
        return true;
    }

    const uitwijk = uitwijkSchermen.find(s => s !== scherm && schermRechten[s](rechten)) ?? 'vluchten';
    return inject(Router).createUrlTree([uitwijk]);
};
