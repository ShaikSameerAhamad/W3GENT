// Whether the visitor's active model is one the site says it was tested with (W3GENT's proposed
// model_policy extension). No list, or an empty one, means the site made no claim.
export function modelFit(policy, activeModel) {
  const tested = Array.isArray(policy?.testedModels) ? policy.testedModels : [];
  if (!tested.length) return { fit: "no_policy", tested: [] };
  return { fit: tested.includes(activeModel) ? "ok" : "outside", tested };
}

export const FREE_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";

// Browser only: the model this browser will run on, i.e. the selected own-key profile's model,
// else W3GENT's free model.
export async function activeModel() {
  try {
    const byok = await import(/* webpackIgnore: true */ "/runtime/byok.js");
    return byok.loadTabByokSetup(byok.getSelectedByokProfile())?.model || FREE_MODEL;
  } catch {
    return FREE_MODEL;
  }
}
