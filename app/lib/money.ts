/**
 * Formats an amount in cents the same way everywhere: "€129.00" for euros (Stripe reports the
 * currency in lowercase, "eur"), and "USD 12.00" style for any other currency.
 */
export function formatMoney(cents: number, currency = "EUR") {
  const code = currency.trim().toUpperCase() || "EUR";
  const value = (cents / 100).toFixed(2);
  return code === "EUR" ? `€${value}` : `${code} ${value}`;
}
