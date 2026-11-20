import { initPopup } from "./popup/controller.js";

void initPopup({ doc: document, chromeApi: globalThis.chrome, fetchImpl: (input, init) => fetch(input, init) });
