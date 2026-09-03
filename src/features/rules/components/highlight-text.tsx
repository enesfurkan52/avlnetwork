import { Fragment } from "react";

import { getHighlightSegments } from "../lib/rule-search";

export interface HighlightTextProps {
  query: string;
  text: string;
}

export function HighlightText({ query, text }: HighlightTextProps) {
  return getHighlightSegments(text, query).map((segment, index) => (
    <Fragment key={`${segment.text}-${index}`}>
      {segment.match ? (
        <mark className="bg-primary/20 text-foreground rounded-sm px-0.5">
          {segment.text}
        </mark>
      ) : (
        segment.text
      )}
    </Fragment>
  ));
}
