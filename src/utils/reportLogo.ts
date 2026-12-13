export const FUJITEC_LOGO_URL = '/assets/aistudio/image_4362e7bc.png';
export const FUJITEC_LOGO_NATIVE_WIDTH = 184;
export const FUJITEC_LOGO_NATIVE_HEIGHT = 58;
export const FUJITEC_LOGO_ASPECT_RATIO = FUJITEC_LOGO_NATIVE_WIDTH / FUJITEC_LOGO_NATIVE_HEIGHT;

let cachedLogoDataUrl: string | null | undefined;

/**
 * Fetches the Fujitec corporate logo PNG once and caches it as a base64 data URL
 * so ExcelJS and jsPDF can embed it cleanly (online and offline via PWA cache).
 */
export async function loadReportLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl !== undefined) {
    return cachedLogoDataUrl;
  }

  try {
    const response = await fetch(FUJITEC_LOGO_URL);
    if (!response.ok) {
      cachedLogoDataUrl = null;
      return null;
    }
    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode(...slice);
    }
    cachedLogoDataUrl = `data:image/png;base64,${btoa(binary)}`;
    return cachedLogoDataUrl;
  } catch {
    cachedLogoDataUrl = null;
    return null;
  }
}
