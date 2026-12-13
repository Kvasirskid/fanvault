/**
 * Ticket verification adapter — server only.
 *
 * Beach, Please! and NIBIRU do not publish a ticket validation API, so no official
 * provider integration exists. This module is the single boundary a future authorised
 * provider would be plugged into; until then only the two clearly labelled local methods
 * are available and nothing is ever presented as officially verified.
 */

export const METHOD_DEMO = "demo";
export const METHOD_MANUAL = "manual";
export const METHOD_PROVIDER = "provider";

export function providerStatus() {
  return {
    demo_registry: {
      id: "demo_registry",
      label: "Demonstration registry",
      available: true,
      official: false,
      description:
        "Validates against an isolated database of fictional demonstration tickets. Not a festival admission check.",
    },
    manual_staff: {
      id: "manual_staff",
      label: "Manual staff review",
      available: true,
      official: false,
      description: "Authorised staff review the submitted evidence and confirm eligibility by hand.",
    },
    external_provider: {
      id: "external_provider",
      label: "Authorised ticketing provider",
      available: false,
      official: false,
      description:
        "No public validation API is published by Beach, Please! or NIBIRU. The adapter is ready for authorised access.",
    },
  };
}

/**
 * Reserved for an authorised ticketing provider.
 * Deliberately returns unavailable — never fabricate an official result.
 */
export async function verifyWithProvider() {
  return {
    available: false,
    official: false,
    reason:
      "No authorised ticketing provider integration is configured. Verification runs in demo or manual mode.",
  };
}

/** A scanned QR code is only ever a candidate identifier, never a proof of validity. */
export function qrScanIsProofOfValidity() {
  return false;
}