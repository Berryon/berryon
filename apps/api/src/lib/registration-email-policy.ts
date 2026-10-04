import { getRegistrationEmailBlockReason } from "./email-risk";
import { hasPendingReviewInvitation } from "./project-review-invitations";

export async function getRegistrationEmailBlockReasonForSignup(email: string) {
  const reason = getRegistrationEmailBlockReason(email);
  if (reason !== "untrusted_email_domain") return reason;

  return (await hasPendingReviewInvitation(email)) ? null : reason;
}
