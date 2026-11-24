// Whether the visitor's active model is one the site says it was tested with (W3GENT's proposed
// model_policy extension). No list, or an empty one, means the site made no claim.
export function modelFit(policy, activeModel) {
  const tested = Array.isArray(policy?.testedModels) ? policy.testedModels : [];
  if (!tested.length) return { fit: "no_policy", tested: [] };
  return { fit: tested.includes(activeModel) ? "ok" : "outside", tested };
}
