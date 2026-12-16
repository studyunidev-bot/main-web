"use client";

import { LivePublicCatalog } from "./student/LivePublicCatalog";

export type WebBSubjectPurchaseFlowProps = {
  isExistingUser?: boolean;
  onBackToSignupStep?: () => void;
  onProgressChange?: (percent: number) => void;
};

export default function WebBSubjectPurchaseFlow(props: WebBSubjectPurchaseFlowProps) {
  return <LivePublicCatalog {...props} />;
}
