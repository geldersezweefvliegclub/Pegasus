import { Injectable, inject } from '@angular/core';
import { APIService } from './api.service';
import { LedenService } from './leden.service';

@Injectable({
  providedIn: 'root'
})
export class ImageService {
  private readonly apiService = inject(APIService);
  private readonly ledenService = inject(LedenService);

  /**
   * Upload een avatar van een lid
   * @param {number} ID - Het ID van het lid
   * @param {string} base64string - De nieuwe avatar encoded in een base64 string
   * @return {Promise<string>} - De URL waar de nieuwe avatar geupload is.
   */
  async uploadFoto(ID: number, base64string: string): Promise<string> {
    // Maak een starts object aan alsof we een HTML formulier ingevuld hebben.
    const formEmulated = new FormData();
    formEmulated.append('GUID', await this.ledenService.guidVanLid(ID));
    formEmulated.append('FILE', base64string);

    return this.apiService.post('Leden/UploadAvatar', formEmulated);
  }
}
