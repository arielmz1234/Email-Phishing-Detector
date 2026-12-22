import POINTS from "./data/points.json" with { type: "json" };

const LIKELY_PHISHING = 60;
const SUSPICIOUS = 30;

// Joins the lists of all checks into one. Each kind of finding gets its points only once.
export function addPoints(findingsByCheck) {
  const counted = new Set();

  return Object.entries(findingsByCheck).flatMap(([check, findings]) =>
    findings.map((finding) => {
      const points = counted.has(finding.type) ? 0 : POINTS[finding.type];
      counted.add(finding.type);
      return { ...finding, check, points };
    })
  );
}

export function sumPoints(findings) {
  return findings.reduce((sum, finding) => sum + finding.points, 0);
}

export const isLikelyPhishing = (score) => score >= LIKELY_PHISHING;

export function verdictFor(score) {
  if (isLikelyPhishing(score)) return "Likely phishing";
  if (score >= SUSPICIOUS) return "Suspicious";
  return "No strong signs of phishing";
}
