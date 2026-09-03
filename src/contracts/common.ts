export type IsoUtcString = string;
export type IsoDateString = string;
export type CountryCode = string;

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  traceId?: string;
  errors?: Readonly<Record<string, readonly string[]>>;
  extensions?: Readonly<Record<string, unknown>>;
}

export interface PageRequest {
  page: number;
  pageSize: number;
}

export type SortDirection = "asc" | "desc";

export interface PagedResult<T> {
  items: readonly T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export const Simulator = {
  Msfs2024: "msfs2024",
  Msfs2020: "msfs2020",
  XPlane11: "xPlane11",
  XPlane12: "xPlane12",
  Prepar3Dv6: "prepar3Dv6",
} as const;

export type Simulator = (typeof Simulator)[keyof typeof Simulator];

export interface SimulatorOptionDto {
  value: Simulator;
  label: string;
  shortLabel: string;
}

export interface CountryOptionDto {
  code: CountryCode;
  name: string;
}

export const AccountStatus = {
  Active: "active",
  Pending: "pending",
  Suspended: "suspended",
  Disabled: "disabled",
  Deleted: "deleted",
} as const;

export type AccountStatus = (typeof AccountStatus)[keyof typeof AccountStatus];
