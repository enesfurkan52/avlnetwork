import type { ServiceRegistry } from "@/contracts";
import {
  ApiAnnouncementsService,
  ApiAuthService,
  ApiDownloadsService,
  ApiFlightPlansService,
  ApiFlightsService,
  ApiSettingsService,
  ApiSimBriefService,
  ApiStatisticsService,
  ApiUsersService,
  ApiSupportService,
  ApiNotificationsService,
} from "./api-services";

export const services: ServiceRegistry = {
  auth: new ApiAuthService(),
  users: new ApiUsersService(),
  settings: new ApiSettingsService(),
  simBrief: new ApiSimBriefService(),
  flightPlans: new ApiFlightPlansService(),
  flights: new ApiFlightsService(),
  statistics: new ApiStatisticsService(),
  announcements: new ApiAnnouncementsService(),
  downloads: new ApiDownloadsService(),
  support: new ApiSupportService(),
  notifications: new ApiNotificationsService(),
};
