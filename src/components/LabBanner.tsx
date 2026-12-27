// The lab banner: one component, one sentence, rendered from code on every page that shows a model's
// output. Text and colours = kiosks/shared/publish.py LAB_BANNER, so it cannot drift by hand.
export function LabBanner() {
  return (
    <p id="lab-banner" role="note" className="lab-banner">
      LAB EXPERIMENT: an analysis from the lab, not a data product. The findings here are the
      experiment's own, and where a model is used the output is the model's, not a measurement.
    </p>
  );
}
