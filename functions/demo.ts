// trace.geodha.org/demo, reserved for the demo reporting flow (src/demo/README.md). Until it is
// built this redirects; its destination is set in shortlinks/config.ts.
import { shortLink } from '../shortlinks/handler';

export const onRequest = shortLink('demo');
