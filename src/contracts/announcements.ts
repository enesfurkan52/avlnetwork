import type { IsoUtcString, PageRequest } from "./common";

export const AnnouncementCategory = {
  Network: "network",
  Client: "client",
  Operations: "operations",
  Maintenance: "maintenance",
  Community: "community",
} as const;

export type AnnouncementCategory =
  (typeof AnnouncementCategory)[keyof typeof AnnouncementCategory];

export interface AnnouncementContentBlockDto {
  heading: string | null;
  paragraphs: readonly string[];
  bullets?: readonly string[] | undefined;
}

export type StructuredContentBlockDto = AnnouncementContentBlockDto;

export interface AnnouncementDto {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: AnnouncementCategory;
  author: string;
  publishedAtUtc: IsoUtcString;
  readTimeMinutes: number;
  featured: boolean;
  content: readonly AnnouncementContentBlockDto[];
}

export interface AnnouncementQuery extends PageRequest {
  search?: string;
  category?: AnnouncementCategory;
}

export const PublicationStatus = {
  Draft: "draft",
  Published: "published",
  Archived: "archived",
} as const;

export type PublicationStatus =
  (typeof PublicationStatus)[keyof typeof PublicationStatus];
