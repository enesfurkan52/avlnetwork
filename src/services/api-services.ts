import type {
  AuthResultDto,
  AuthService,
  AuthSessionDto,
  ChangePasswordRequest,
  ChangePasswordResultDto,
  EmailVerificationRequest,
  EmailVerificationResendRequest,
  PasswordResetConfirmRequest,
  PasswordResetRequest,
  PasswordResetResultDto,
  PilotIdReminderRequest,
  PilotIdReminderResultDto,
  RegisterRequest,
  RegistrationResultDto,
  FlightPlansService,
  FlightsService,
  StatisticsService,
  FileFlightPlanRequest,
  FlightPlanDraftDto,
  FlightPlanDto,
  SaveFlightPlanDraftRequest,
  FlightDto,
  FlightHistoryQuery,
  FlightHistorySummaryDto,
  NetworkStatisticsDto,
  PilotStatisticsDto,
  PublicPilotProfileDto,
  PagedResult,
  SettingsService,
  SimBriefImportRequest,
  SimBriefImportResultDto,
  SimBriefService,
  UpdateNotificationSettingsRequest,
  UpdatePrivacySettingsRequest,
  UpdateProfileSettingsRequest,
  UpdateUserProfileRequest,
  UserProfileDto,
  UserSettingsDto,
  UsersService,
  AnnouncementsService,
  AnnouncementDto,
  AnnouncementQuery,
  DownloadsService,
  CurrentDownloadDto,
  SupportService,
  ContactSupportRequest,
  ReportIssueRequest,
  SupportTicketDto,
  FaqDto,
  NotificationsService,
  NotificationFeedDto,
  AchievementDto,
} from "@/contracts";

import { apiRequest } from "./api-client";
import { ApiProblemError } from "./api-error";

export class ApiAuthService implements AuthService {
  async signIn(
    request: Parameters<AuthService["signIn"]>[0],
  ): Promise<AuthResultDto> {
    const result = await apiRequest<AuthResultDto>(
      "/api/v1/auth/login",
      {
        method: "POST",
        body: JSON.stringify(request),
      },
      false,
    );
    return result;
  }

  register(request: RegisterRequest): Promise<RegistrationResultDto> {
    return apiRequest(
      "/api/v1/auth/register",
      { method: "POST", body: JSON.stringify(request) },
      false,
    );
  }

  verifyEmail(
    request: EmailVerificationRequest,
  ): Promise<RegistrationResultDto> {
    return apiRequest(
      "/api/v1/auth/email/verify",
      { method: "POST", body: JSON.stringify(request) },
      false,
    );
  }

  resendVerification(request: EmailVerificationResendRequest): Promise<void> {
    return apiRequest(
      "/api/v1/auth/email/resend",
      { method: "POST", body: JSON.stringify(request) },
      false,
    );
  }

  requestPasswordReset(
    request: PasswordResetRequest,
  ): Promise<PasswordResetResultDto> {
    return apiRequest(
      "/api/v1/auth/password/reset-request",
      { method: "POST", body: JSON.stringify(request) },
      false,
    );
  }

  requestPilotIdReminder(
    request: PilotIdReminderRequest,
  ): Promise<PilotIdReminderResultDto> {
    return apiRequest(
      "/api/v1/auth/pilot-id-reminder",
      { method: "POST", body: JSON.stringify(request) },
      false,
    );
  }

  confirmPasswordReset(request: PasswordResetConfirmRequest): Promise<void> {
    return apiRequest(
      "/api/v1/auth/password/reset-confirm",
      { method: "POST", body: JSON.stringify(request) },
      false,
    );
  }

  async getSession(): Promise<AuthSessionDto | null> {
    try {
      const session = await apiRequest<AuthSessionDto>("/api/v1/auth/session");
      return session;
    } catch (error) {
      if (error instanceof ApiProblemError && error.problem.status === 401) {
        return null;
      }
      throw error;
    }
  }

  async signOut(): Promise<void> {
    await apiRequest<void>("/api/v1/auth/logout", { method: "POST" }, false);
  }
}

export class ApiUsersService implements UsersService {
  async getCurrentUser(): Promise<UserProfileDto> {
    return apiRequest<UserProfileDto>("/api/v1/users/me");
  }

  async getPublicPilotProfile(pilotId: string): Promise<PublicPilotProfileDto> {
    return apiRequest<PublicPilotProfileDto>(
      `/api/v1/pilots/${encodeURIComponent(pilotId)}`,
    );
  }

  async updateCurrentUser(
    request: UpdateUserProfileRequest,
  ): Promise<UserProfileDto> {
    return apiRequest<UserProfileDto>("/api/v1/users/me", {
      method: "PATCH",
      body: JSON.stringify(request),
    });
  }

  async getAchievements(): Promise<readonly AchievementDto[]> {
    return apiRequest<readonly AchievementDto[]>(
      "/api/v1/users/me/achievements",
    );
  }
}

export class ApiSimBriefService implements SimBriefService {
  importLatest(
    request: SimBriefImportRequest,
  ): Promise<SimBriefImportResultDto> {
    return apiRequest("/api/v1/integrations/simbrief/latest", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  forgetIdentifier(): Promise<void> {
    return apiRequest("/api/v1/integrations/simbrief/latest", {
      method: "DELETE",
    });
  }
}

export class ApiFlightPlansService implements FlightPlansService {
  async getDraft(): Promise<FlightPlanDraftDto | null> {
    return apiRequest<FlightPlanDraftDto | null>("/api/v1/flight-plans/draft");
  }

  saveDraft(request: SaveFlightPlanDraftRequest): Promise<FlightPlanDraftDto> {
    return apiRequest("/api/v1/flight-plans/draft", {
      method: "PUT",
      body: JSON.stringify(request),
    });
  }

  deleteDraft(): Promise<void> {
    return apiRequest("/api/v1/flight-plans/draft", { method: "DELETE" });
  }

  file(request: FileFlightPlanRequest): Promise<FlightPlanDto> {
    return apiRequest("/api/v1/flight-plans", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  getById(id: string): Promise<FlightPlanDto> {
    return apiRequest(`/api/v1/flight-plans/${encodeURIComponent(id)}`);
  }
  getActive(): Promise<FlightPlanDto | null> {
    return apiRequest("/api/v1/flight-plans/active");
  }
  deleteActive(id: string): Promise<void> {
    return apiRequest(`/api/v1/flight-plans/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  }
  updateActive(
    id: string,
    request: FileFlightPlanRequest,
  ): Promise<FlightPlanDto> {
    return apiRequest(`/api/v1/flight-plans/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(request),
    });
  }
  cancel(id: string): Promise<FlightPlanDto> {
    return apiRequest(`/api/v1/flight-plans/${encodeURIComponent(id)}/cancel`, {
      method: "POST",
    });
  }
  complete(id: string): Promise<FlightPlanDto> {
    return apiRequest(
      `/api/v1/flight-plans/${encodeURIComponent(id)}/complete`,
      { method: "POST" },
    );
  }
}

function flightQuery(query: FlightHistoryQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.search) params.set("search", query.search);
  for (const status of query.statuses ?? []) params.append("status", status);
  if (query.aircraftIcao) params.set("aircraftIcao", query.aircraftIcao);
  if (query.dateFrom) params.set("dateFrom", query.dateFrom);
  if (query.dateTo) params.set("dateTo", query.dateTo);
  if (query.sortBy) params.set("sortBy", query.sortBy);
  if (query.sortDirection) params.set("sortDirection", query.sortDirection);
  return params.toString();
}

export class ApiFlightsService implements FlightsService {
  getHistory(query: FlightHistoryQuery): Promise<PagedResult<FlightDto>> {
    return apiRequest(`/api/v1/flights?${flightQuery(query)}`);
  }
  getById(id: string): Promise<FlightDto> {
    return apiRequest(`/api/v1/flights/${encodeURIComponent(id)}`);
  }
  getSummary(): Promise<FlightHistorySummaryDto> {
    return apiRequest("/api/v1/flights/summary");
  }
  async getRecent(limit = 5): Promise<readonly FlightDto[]> {
    return (
      await this.getHistory({
        page: 1,
        pageSize: limit,
        sortBy: "filedAt",
        sortDirection: "desc",
      })
    ).items;
  }
}

export class ApiStatisticsService implements StatisticsService {
  getNetworkStatistics(): Promise<NetworkStatisticsDto> {
    return apiRequest("/api/v1/statistics/network");
  }
  getPilotStatistics(): Promise<PilotStatisticsDto> {
    return apiRequest("/api/v1/statistics/pilot");
  }
}

export class ApiSettingsService implements SettingsService {
  get(): Promise<UserSettingsDto> {
    return apiRequest("/api/v1/settings");
  }

  async updateProfile(
    request: UpdateProfileSettingsRequest,
  ): Promise<UserSettingsDto> {
    await apiRequest<UserProfileDto>("/api/v1/users/me", {
      method: "PATCH",
      body: JSON.stringify(request),
    });
    return this.get();
  }

  updateNotifications(
    request: UpdateNotificationSettingsRequest,
  ): Promise<UserSettingsDto> {
    return apiRequest("/api/v1/settings/notifications", {
      method: "PATCH",
      body: JSON.stringify(request),
    });
  }

  updatePrivacy(
    request: UpdatePrivacySettingsRequest,
  ): Promise<UserSettingsDto> {
    return apiRequest("/api/v1/settings/privacy", {
      method: "PATCH",
      body: JSON.stringify(request),
    });
  }

  changePassword(
    request: ChangePasswordRequest,
  ): Promise<ChangePasswordResultDto> {
    return apiRequest("/api/v1/auth/password/change", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }
}

function announcementQuery(query: AnnouncementQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.search) params.set("search", query.search);
  if (query.category) params.set("category", query.category);
  return params.toString();
}

export class ApiAnnouncementsService implements AnnouncementsService {
  getAll(query: AnnouncementQuery): Promise<PagedResult<AnnouncementDto>> {
    return apiRequest(`/api/v1/announcements?${announcementQuery(query)}`);
  }
  getBySlug(slug: string): Promise<AnnouncementDto> {
    return apiRequest(`/api/v1/announcements/${encodeURIComponent(slug)}`);
  }
  async getLatest(limit = 3): Promise<readonly AnnouncementDto[]> {
    return (await this.getAll({ page: 1, pageSize: limit })).items;
  }
}

export class ApiDownloadsService implements DownloadsService {
  getCurrentRelease(): Promise<CurrentDownloadDto> {
    return apiRequest("/api/v1/downloads/current");
  }
}

export class ApiSupportService implements SupportService {
  getFaqs(search?: string): Promise<readonly FaqDto[]> {
    const params = search ? `?search=${encodeURIComponent(search)}` : "";
    return apiRequest(`/api/v1/support/faqs${params}`);
  }
  submitContact(request: ContactSupportRequest): Promise<SupportTicketDto> {
    return apiRequest("/api/v1/support/contact", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }
  reportIssue(request: ReportIssueRequest): Promise<SupportTicketDto> {
    return apiRequest("/api/v1/support/issues", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }
  getTickets(page = 1, pageSize = 20): Promise<PagedResult<SupportTicketDto>> {
    return apiRequest(
      `/api/v1/support/tickets?page=${page}&pageSize=${pageSize}`,
    );
  }
}

export class ApiNotificationsService implements NotificationsService {
  getFeed(): Promise<NotificationFeedDto> {
    return apiRequest("/api/v1/notifications");
  }
  markAllRead(): Promise<NotificationFeedDto> {
    return apiRequest("/api/v1/notifications/read-all", { method: "POST" });
  }
}
