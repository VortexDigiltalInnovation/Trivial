/** Il riconoscimento gira qui, fuori dalla pagina: il video resta fluido. */
import { findDice } from './dice-detect.js';
import { loadDiceModel } from './dice-model/infer.js';

onmessage = async ({ data }) => {
  try {
    await loadDiceModel(data.weights);
    const dice = data.gray ? findDice(data.gray, data.w, data.h) : null;
    postMessage({ id: data.id, dice });
  } catch (e) {
    postMessage({ id: data.id, error: String(e.message || e) });
  }
};
