import type { RuleSection, RuleSubsection } from "../data/rules-content";

export interface HighlightSegment {
  readonly match: boolean;
  readonly text: string;
}

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase("en-US");
}

function subsectionSearchText(subsection: RuleSubsection): string {
  return [
    subsection.title,
    ...subsection.paragraphs,
    ...(subsection.bullets ?? []),
  ].join(" ");
}

export function filterRuleSections(
  sections: readonly RuleSection[],
  query: string,
): readonly RuleSection[] {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) {
    return sections;
  }

  return sections.flatMap((section) => {
    const sectionHeadingMatches = normalize(
      `${section.number} ${section.title} ${section.summary}`,
    ).includes(normalizedQuery);
    const matchingSubsections = sectionHeadingMatches
      ? section.subsections
      : section.subsections.filter((subsection) =>
          normalize(subsectionSearchText(subsection)).includes(normalizedQuery),
        );

    if (matchingSubsections.length === 0) {
      return [];
    }

    return [
      {
        ...section,
        subsections: matchingSubsections,
      },
    ];
  });
}

export function getHighlightSegments(
  value: string,
  query: string,
): readonly HighlightSegment[] {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) {
    return [{ match: false, text: value }];
  }

  const escapedQuery = normalizedQuery.replaceAll(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
  const parts = value.split(new RegExp(`(${escapedQuery})`, "giu"));

  return parts.filter(Boolean).map((part) => ({
    match: normalize(part) === normalizedQuery,
    text: part,
  }));
}
