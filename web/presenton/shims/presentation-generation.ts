// Ersatz für Presentons PresentationGenerationApi: das Plugin speichert selbst (Kanal-Artefakt).
export type BlankPresentationResponse = Record<string, unknown>;
const none = async (): Promise<never> => { throw new Error("Hier nicht verfügbar"); };
export class PresentationGenerationApi {
  static regenerateSmartPresentation = none;
  static uploadDoc = none;
  static decomposeDocuments = none;
  static createPresentation = none;
  static createBlankPresentation = none;
  static async updatePresentationContent(): Promise<void> {}
  static async updatePresentationSlide(): Promise<void> {}
  static presentationPrepare = none;
  static async getOutlines() { return { slides: [] as { content: string }[] }; }
  static updateOutlines = none;
  static generateImage = none;
  static getPreviousGeneratedImages = async (): Promise<never[]> => [];
  static async searchIcons(): Promise<never[]> { return []; }
}
