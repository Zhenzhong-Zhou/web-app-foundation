/**
 * An order's line for a variant, found by the variant and never by its
 * place: the order's read lists lines newest first, and every line of one
 * save has the same `created_at`, so their order there is the plan's
 * (#967). An order holds one line for a variant.
 */
export function lineForVariant<Line extends { variantId: string }>(
  lines: Line[],
  variantId: string,
): Line {
  const line = lines.find((candidate) => candidate.variantId === variantId);
  if (!line) throw new Error(`The order has no line for variant ${variantId}`);
  return line;
}
