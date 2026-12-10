// trace.geodha.org/start, printed as a QR code. Its destination is set in shortlinks/config.ts.
import { shortLink } from '../shortlinks/handler';

export const onRequest = shortLink('start');
