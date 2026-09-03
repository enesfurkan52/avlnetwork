export function settingsErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "The setting could not be saved. Please try again.";
}
