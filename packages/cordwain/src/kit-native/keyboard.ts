import type { InputHostProps } from "./host";

const types = { text: "text", email: "email", tel: "tel", url: "url", number: "decimal", search: "search", password: "text" } as const;
const keyboards = { none: "default", text: "default", search: "default", tel: "phone-pad", numeric: "number-pad", decimal: "decimal-pad", email: "email-address", url: "url" };
const content: Record<string, string> = {
  off: "none", username: "username", "current-password": "password", "new-password": "newPassword",
  "one-time-code": "oneTimeCode", email: "emailAddress", tel: "telephoneNumber", name: "name",
  "given-name": "givenName", "family-name": "familyName", "additional-name": "middleName",
  "street-address": "fullStreetAddress", "address-line1": "streetAddressLine1", "address-line2": "streetAddressLine2",
  "address-level1": "addressState", "address-level2": "addressCity", "postal-code": "postalCode",
  country: "countryName", "cc-number": "creditCardNumber", organization: "organizationName", url: "URL",
};

export type InputType = keyof typeof types;
export function keyboard(type: InputType, mode: InputHostProps["inputMode"], complete: string | undefined, enter: InputHostProps["enterKeyHint"]) {
  const inputMode = mode ?? types[type];
  const token = complete?.trim().split(/\s+/).filter(t => t !== "webauthn").at(-1);
  const textContentType = token && Object.hasOwn(content, token) ? content[token] : undefined;
  return {
    inputMode, keyboardType: keyboards[inputMode], enterKeyHint: enter,
    returnKeyType: enter === "enter" ? "default" : enter,
    autoComplete: textContentType ? token : undefined, textContentType,
  };
}
