import type {
  AuthResultDto,
  AuthSessionDto,
  EmailVerificationRequest,
  EmailVerificationResendRequest,
  PasswordResetConfirmRequest,
  PasswordResetRequest,
  PasswordResetResultDto,
  PilotIdReminderRequest,
  PilotIdReminderResultDto,
  RegisterRequest,
  RegistrationResultDto,
  SignInRequest,
} from "./auth";
import type { AnnouncementDto, AnnouncementQuery } from "./announcements";
import type { PagedResult } from "./common";
import type { CurrentDownloadDto } from "./downloads";
import type {
  FileFlightPlanRequest,
  FlightPlanDraftDto,
  FlightPlanDto,
  SaveFlightPlanDraftRequest,
} from "./flight-plans";
import type {
  FlightDto,
  FlightHistoryQuery,
  FlightHistorySummaryDto,
} from "./flights";
import type {
  ChangePasswordRequest,
  ChangePasswordResultDto,
  UpdateNotificationSettingsRequest,
  UpdatePrivacySettingsRequest,
  UpdateProfileSettingsRequest,
  UserSettingsDto,
} from "./settings";
import type {
  SimBriefImportRequest,
  SimBriefImportResultDto,
} from "./simbrief";
import type {
  FaqDto,
  ContactSupportRequest,
  ReportIssueRequest,
  SupportTicketDto,
} from "./support";
import type { NetworkStatisticsDto, PilotStatisticsDto } from "./statistics";
import type {
  AchievementDto,
  NotificationFeedDto,
  PublicPilotProfileDto,
  UpdateUserProfileRequest,
  UserProfileDto,
} from "./users";

export interface AuthService {
  signIn(request: SignInRequest): Promise<AuthResultDto>;
  register(request: RegisterRequest): Promise<RegistrationResultDto>;
  verifyEmail(
    request: EmailVerificationRequest,
  ): Promise<RegistrationResultDto>;
  resendVerification(request: EmailVerificationResendRequest): Promise<void>;
  requestPasswordReset(
    request: PasswordResetRequest,
  ): Promise<PasswordResetResultDto>;
  requestPilotIdReminder(
    request: PilotIdReminderRequest,
  ): Promise<PilotIdReminderResultDto>;
  confirmPasswordReset(request: PasswordResetConfirmRequest): Promise<void>;
  getSession(): Promise<AuthSessionDto | null>;
  signOut(): Promise<void>;
}

export interface UsersService {
  getCurrentUser(): Promise<UserProfileDto>;
  getPublicPilotProfile(pilotId: string): Promise<PublicPilotProfileDto>;
  updateCurrentUser(request: UpdateUserProfileRequest): Promise<UserProfileDto>;
  getAchievements(): Promise<readonly AchievementDto[]>;
}

export interface FlightPlansService {
  getDraft(): Promise<FlightPlanDraftDto | null>;
  saveDraft(request: SaveFlightPlanDraftRequest): Promise<FlightPlanDraftDto>;
  deleteDraft(): Promise<void>;
  file(request: FileFlightPlanRequest): Promise<FlightPlanDto>;
  getById(id: string): Promise<FlightPlanDto>;
  getActive(): Promise<FlightPlanDto | null>;
  deleteActive(id: string): Promise<void>;
  updateActive(
    id: string,
    request: FileFlightPlanRequest,
  ): Promise<FlightPlanDto>;
  cancel(id: string): Promise<FlightPlanDto>;
  complete(id: string): Promise<FlightPlanDto>;
}

export interface SimBriefService {
  importLatest(
    request: SimBriefImportRequest,
  ): Promise<SimBriefImportResultDto>;
  forgetIdentifier(): Promise<void>;
}

export interface FlightsService {
  getHistory(query: FlightHistoryQuery): Promise<PagedResult<FlightDto>>;
  getById(id: string): Promise<FlightDto>;
  getSummary(): Promise<FlightHistorySummaryDto>;
  getRecent(limit?: number): Promise<readonly FlightDto[]>;
}

export interface AnnouncementsService {
  getAll(query: AnnouncementQuery): Promise<PagedResult<AnnouncementDto>>;
  getBySlug(slug: string): Promise<AnnouncementDto>;
  getLatest(limit?: number): Promise<readonly AnnouncementDto[]>;
}

export interface StatisticsService {
  getNetworkStatistics(): Promise<NetworkStatisticsDto>;
  getPilotStatistics(): Promise<PilotStatisticsDto>;
}

export interface DownloadsService {
  getCurrentRelease(): Promise<CurrentDownloadDto>;
}

export interface SupportService {
  getFaqs(search?: string): Promise<readonly FaqDto[]>;
  submitContact(request: ContactSupportRequest): Promise<SupportTicketDto>;
  reportIssue(request: ReportIssueRequest): Promise<SupportTicketDto>;
  getTickets(
    page?: number,
    pageSize?: number,
  ): Promise<PagedResult<SupportTicketDto>>;
}

export interface NotificationsService {
  getFeed(): Promise<NotificationFeedDto>;
  markAllRead(): Promise<NotificationFeedDto>;
}

export interface SettingsService {
  get(): Promise<UserSettingsDto>;
  updateProfile(
    request: UpdateProfileSettingsRequest,
  ): Promise<UserSettingsDto>;
  updateNotifications(
    request: UpdateNotificationSettingsRequest,
  ): Promise<UserSettingsDto>;
  updatePrivacy(
    request: UpdatePrivacySettingsRequest,
  ): Promise<UserSettingsDto>;
  changePassword(
    request: ChangePasswordRequest,
  ): Promise<ChangePasswordResultDto>;
}

export interface ServiceRegistry {
  auth: AuthService;
  users: UsersService;
  flightPlans: FlightPlansService;
  simBrief: SimBriefService;
  flights: FlightsService;
  announcements: AnnouncementsService;
  statistics: StatisticsService;
  downloads: DownloadsService;
  support: SupportService;
  settings: SettingsService;
  notifications: NotificationsService;
}
