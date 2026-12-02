import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { LoginService } from '../../../services/apiservice/login.service';
import { StorageService } from '../../../services/storage/storage.service';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';

// Na inloggen met Google stuurt de api de browser hier naartoe. Het refresh token staat dan in de httpOnly
// Refresh cookie; hiermee halen we het access token en de gebruikersgegevens op.
@Component({
    selector: 'app-login-callback',
    template: `<div class="d-flex justify-content-center" style="padding-top: 30vh"><app-loader/></div>`,
    imports: [LoaderComponent]
})
export class LoginCallbackComponent implements OnInit {
    private readonly loginService = inject(LoginService);
    private readonly storageService = inject(StorageService);
    private readonly router = inject(Router);

    async ngOnInit() {
        if (await this.loginService.herstelSessie()) {
            this.loginService.accepteerPrivacy();     // geaccepteerd voor de Google knop
            this.loginService.onthoudLoginMethode('google');
            this.loginService.successEmit();

            const url = this.storageService.ophalen<string>("url") ?? "/";
            this.router.navigateByUrl(url).then();
        }
        else {
            this.loginService.vergeetLoginMethode();     // anders sturen we meteen weer door naar Google
            this.router.navigate(['/login'], {queryParams: {fout: 'Inloggen met Google is mislukt'}}).then();
        }
    }
}
