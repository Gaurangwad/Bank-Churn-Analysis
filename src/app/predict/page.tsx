import type { Metadata } from "next";
import { metrics } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { PredictForm } from "@/components/PredictForm";
import { BatchScorer } from "@/components/BatchScorer";

export const metadata: Metadata = { title: "Predict" };

export default function PredictPage() {
  return (
    <>
      <PageHeader eyebrow="Live scoring" title="Score a customer in real time">
        Adjust a profile and the KNN model (k = {metrics.model.k}) re-scores it on the server against {metrics.dataset.train.toLocaleString()} training
        customers, then shows the nearest neighbours behind the decision and which retention actions would lower the risk.
      </PageHeader>
      <PredictForm threshold={metrics.model.threshold} />
      <BatchScorer />
    </>
  );
}
