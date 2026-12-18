export type TaskRouteMode = "fast" | "code" | "reason";

export function selectTaskRoute(prompt: string, explicitMode?: TaskRouteMode): TaskRouteMode {
  if (explicitMode) return explicitMode;

  const trimmed = prompt.trim();
  const lower = trimmed.toLowerCase();

  const isComplexBuild =
    trimmed.length > 220 ||
    /\b(create|build|generate|make|napravi|kreiraj|sistem|script|skript|website|sajt|bot|resource|full|komplet|fix error|popravi)\b/i.test(
      lower
    );

  if (!isComplexBuild && trimmed.length < 140) {
    return "fast";
  }

  return "code";
}

export const VISION_UI_BUILDER_PROMPT = [
  "You are converting a UI or website screenshot into clean, responsive production code.",
  "Preserve visual hierarchy, spacing, typography, cards, and responsive layout across desktop and mobile.",
  "Use semantic HTML5 + Tailwind CSS (or React + CSS when working inside a React project) with zero placeholder stubs."
].join(" ");

export function buildMultimodalUserContent(
  prompt: string,
  images?: string[]
): string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }> {
  const validImages = (images || []).filter((u) => typeof u === "string" && u.trim().length > 0);
  if (validImages.length === 0) return prompt;
  return [
    { type: "text", text: prompt },
    ...validImages.map((url) => ({
      type: "image_url" as const,
      image_url: { url },
    })),
  ];
}
