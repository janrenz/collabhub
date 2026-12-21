// Ersatz für Presentons ImagesApi: Upload nach /media (bzw. cfg.uploadImage), keine Stock-/KI-Bilder.
import { bridge } from "./bridge";
type Asset = { id: string; path: string; file_url: string; url: string; created_at?: string };
export class ImagesApi {
  static async testProvider(): Promise<never> { throw new Error("Nicht verfügbar"); }
  static async uploadImage(file: File): Promise<Asset> {
    if (!bridge.upload) throw new Error("Hochladen ist hier nicht verfügbar.");
    const url = await bridge.upload(file);
    return { id: url, path: url, file_url: url, url };
  }
  static async getUploadedImages(): Promise<Asset[]> { return []; }
  static async getGeneratedImages(): Promise<Asset[]> { return []; }
  static async generateImage(): Promise<never> { throw new Error("KI-Bilder gibt es im Plugin nicht. Lade ein Bild hoch."); }
  static async deleteImage(): Promise<{ success: boolean; message?: string }> { return { success: true }; }
  static async searchStockImages(): Promise<never[]> { return []; }
}
