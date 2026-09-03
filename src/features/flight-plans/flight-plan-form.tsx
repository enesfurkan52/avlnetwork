"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  Clipboard,
  Copy,
  FileClock,
  LoaderCircle,
  Plane,
  Radar,
  RotateCcw,
  Route,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  type Control,
  type FieldPath,
  useForm,
  useWatch,
} from "react-hook-form";
import { toast } from "sonner";

import type { SimBriefImportResultDto, UserProfileDto } from "@/contracts";
import { Reveal } from "@/components/motion";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { getPortalErrorMessage, usePortalSession } from "@/features/portal";
import { formatUtcDateTime } from "@/lib/formatters";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";
import { isApiProblemError } from "@/services/api-error";

import {
  advancedIcaoKeys,
  createFlightPlanDefaults,
  deriveWakeCategory,
  draftToFormValues,
  flightPlanSchema,
  normalizeCode,
  toDraftRequest,
  toFileRequest,
  type FlightPlanFormValues,
} from "./flight-plan-schema";
import { simBriefResultToFormValues } from "./simbrief-service";

const localSimBriefKey = "avl-network:v1:simbrief-id";
const airportDirectory: Record<string, string> = {
  EDDK: "Cologne Bonn, Germany",
  EDDF: "Frankfurt Main, Germany",
  EDDL: "Dusseldorf, Germany",
  LTFM: "Istanbul Airport, Turkiye",
  LTBA: "Istanbul Ataturk, Turkiye",
};

const selectOptions = {
  flightRules: [
    ["I", "IFR"],
    ["V", "VFR"],
    ["Y", "Y"],
    ["Z", "Z"],
  ],
  typeOfFlight: [
    ["S", "Scheduled"],
    ["N", "Non-scheduled"],
    ["G", "General aviation"],
    ["M", "Military"],
    ["X", "Other"],
  ],
  wakeCategory: [
    ["L", "Light"],
    ["M", "Medium"],
    ["H", "Heavy"],
    ["J", "Super"],
  ],
  voiceCapability: [
    ["voice", "Voice capable"],
    ["receive", "Receive only"],
    ["text", "Text only"],
  ],
  simulator: [
    ["MSFS2020", "MSFS 2020"],
    ["MSFS2024", "MSFS 2024"],
    ["XP11", "X-Plane 11"],
    ["XP12", "X-Plane 12"],
  ],
  modelMatchingStatus: [
    ["ready", "Ready"],
    ["partial", "Partial"],
    ["unavailable", "Unavailable"],
  ],
  pilotClientEligibility: [
    ["eligible", "Eligible"],
    ["review", "Review required"],
    ["unavailable", "Unavailable"],
  ],
} as const;

const fieldNames = [
  "callsign",
  "aircraftIcao",
  "departure",
  "destination",
  "cruiseAltitudeFt",
  "cruiseSpeedKts",
  "route",
  "networkRulesAccepted",
] as const satisfies readonly FieldPath<FlightPlanFormValues>[];

function Section({
  children,
  description,
  icon: Icon,
  title,
}: {
  children: ReactNode;
  description: string;
  icon: typeof Plane;
  title: string;
}) {
  return (
    <Reveal>
      <Card>
        <CardHeader className="border-border border-b">
          <div className="flex gap-3">
            <span className="border-primary/20 bg-primary/8 text-primary flex size-10 items-center justify-center rounded-lg border">
              <Icon aria-hidden="true" className="size-5" />
            </span>
            <div>
              <CardTitle>{title}</CardTitle>
              <CardDescription className="mt-1">{description}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-5 sm:p-6">{children}</CardContent>
      </Card>
    </Reveal>
  );
}

function TextField({
  control,
  name,
  label,
  placeholder,
  description,
  code = false,
  required = false,
  type = "text",
}: {
  control: Control<FlightPlanFormValues>;
  name: FieldPath<FlightPlanFormValues>;
  label: string;
  placeholder: string;
  description?: string;
  code?: boolean;
  required?: boolean;
  type?: "text" | "number";
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => {
        const { value, ...inputField } = field;
        return (
          <FormItem>
            <FormLabel>
              {label}
              {required ? <span className="text-primary"> *</span> : null}
            </FormLabel>
            <FormControl>
              <Input
                {...inputField}
                value={typeof value === "string" ? value : ""}
                autoCapitalize={code ? "characters" : undefined}
                className={code ? "font-mono uppercase" : undefined}
                onBlur={(event) => {
                  field.onBlur();
                  if (code)
                    field.onChange(normalizeCode(event.currentTarget.value));
                }}
                placeholder={placeholder}
                spellCheck={code ? false : undefined}
                type={type}
              />
            </FormControl>
            {description ? (
              <FormDescription>{description}</FormDescription>
            ) : null}
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

function SelectField({
  control,
  name,
  label,
  options,
  description,
}: {
  control: Control<FlightPlanFormValues>;
  name: FieldPath<FlightPlanFormValues>;
  label: string;
  options: readonly (readonly [string, string])[];
  description?: string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <Select
            onValueChange={field.onChange}
            value={typeof field.value === "string" ? field.value : ""}
          >
            <FormControl>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map(([value, text]) => (
                <SelectItem key={value || "empty"} value={value}>
                  {text}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {description ? (
            <FormDescription>{description}</FormDescription>
          ) : null}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function AirportField(props: Parameters<typeof TextField>[0]) {
  const value = useWatch({ control: props.control, name: props.name });
  const code = typeof value === "string" ? normalizeCode(value) : "";
  return (
    <div>
      <TextField {...props} code />
      {code.length === 4 ? (
        <p className="text-muted-foreground mt-2 text-xs">
          {airportDirectory[code] ??
            "ICAO code accepted; airport name is not available in the local directory."}
        </p>
      ) : null}
    </div>
  );
}

function buildIcaoPreview(values: FlightPlanFormValues): string {
  const advanced = Object.entries(values.advancedIcao)
    .filter(([, value]) => value.trim())
    .map(([key, value]) => `${key}/${value.trim()}`);
  return [
    `(FPL-${normalizeCode(values.callsign)}-${values.flightRules}${values.typeOfFlight}`,
    `-${values.aircraftIcao || "ZZZZ"}/${values.wakeCategory}-${values.equipmentCode || "S"}/${values.surveillanceCapability || "N"}`,
    `-${values.departure || "ZZZZ"}${values.eobtUtc || ""}`,
    `-${values.cruiseSpeedKts ? "N" + values.cruiseSpeedKts.padStart(4, "0") : "N0450"}F${
      values.cruiseAltitudeFt
        ? Math.round(Number(values.cruiseAltitudeFt) / 100)
            .toString()
            .padStart(3, "0")
        : "360"
    } ${normalizeCode(values.route) || "DCT"}`,
    `-${values.destination || "ZZZZ"}${values.estimatedEnrouteTime || ""} ${values.alternate || ""} ${values.secondaryAlternate || ""}`,
    `-${[...advanced, values.remarks.trim()].filter(Boolean).join(" ")})`,
  ].join("\n");
}

function missingRequired(values: FlightPlanFormValues): string[] {
  return [
    ["Callsign", values.callsign],
    ["Aircraft ICAO", values.aircraftIcao],
    ["Departure", values.departure],
    ["Destination", values.destination],
    ["Cruise altitude", values.cruiseAltitudeFt],
    ["Cruise speed", values.cruiseSpeedKts],
    ["Route", values.route],
    ["Network rules accepted", values.networkRulesAccepted ? "yes" : ""],
  ]
    .filter(([, value]) => !value)
    .map(([label]) => label as string);
}

export function FlightPlanForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = usePortalSession();
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const [deleteActiveDialogOpen, setDeleteActiveDialogOpen] = useState(false);
  const [advancedIcaoOpen, setAdvancedIcaoOpen] = useState("");
  const [simBriefId, setSimBriefId] = useState(() => {
    if (user.simBriefIdentifier) return user.simBriefIdentifier;
    return typeof window === "undefined"
      ? ""
      : (window.localStorage.getItem(localSimBriefKey) ?? "");
  });
  const [simBriefIssue, setSimBriefIssue] = useState<string | null>(null);
  const [simBriefResult, setSimBriefResult] =
    useState<SimBriefImportResultDto | null>(null);
  const draftRestored = useRef(false);
  const defaults = useMemo(
    () => createFlightPlanDefaults(user.publicCallsign),
    [user.publicCallsign],
  );
  const form = useForm<FlightPlanFormValues>({
    defaultValues: defaults,
    mode: "onChange",
    resolver: zodResolver(flightPlanSchema),
  });
  const aircraftIcao = useWatch({
    control: form.control,
    name: "aircraftIcao",
  });

  useEffect(() => {
    if (simBriefResult) return;
    const derivedWake = deriveWakeCategory(aircraftIcao);
    if (form.getValues("wakeCategory") !== derivedWake) {
      form.setValue("wakeCategory", derivedWake, {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  }, [aircraftIcao, form, simBriefResult]);
  const values = useWatch({ control: form.control });
  const currentValues = values as FlightPlanFormValues;
  const routeValue = currentValues.route ?? "";

  const draftQuery = useQuery({
    queryFn: () => services.flightPlans.getDraft(),
    queryKey: queryKeys.flightPlans.draft,
  });
  const activeQuery = useQuery({
    queryFn: () => services.flightPlans.getActive(),
    queryKey: queryKeys.flightPlans.active,
  });
  const saveDraftMutation = useMutation({
    mutationFn: (formValues: FlightPlanFormValues) =>
      services.flightPlans.saveDraft(toDraftRequest(formValues)),
  });
  const deleteDraftMutation = useMutation({
    mutationFn: () => services.flightPlans.deleteDraft(),
  });
  const deleteActiveMutation = useMutation({
    mutationFn: (id: string) => services.flightPlans.deleteActive(id),
  });
  const fileMutation = useMutation({
    mutationFn: (formValues: FlightPlanFormValues) =>
      services.flightPlans.file(toFileRequest(formValues)),
  });
  const simBriefMutation = useMutation({
    mutationFn: () =>
      services.simBrief.importLatest({ identifier: simBriefId }),
  });
  const forgetSimBriefMutation = useMutation({
    mutationFn: () => services.simBrief.forgetIdentifier(),
  });

  useEffect(() => {
    if (
      !draftQuery.isSuccess ||
      !activeQuery.isSuccess ||
      draftRestored.current
    )
      return;
    draftRestored.current = true;
    form.reset(
      draftQuery.data
        ? draftToFormValues(draftQuery.data)
        : activeQuery.data
          ? draftToFormValues(activeQuery.data)
          : defaults,
    );
    void form.trigger();
  }, [
    activeQuery.data,
    activeQuery.isSuccess,
    defaults,
    draftQuery.data,
    draftQuery.isSuccess,
    form,
  ]);

  async function saveDraft() {
    try {
      const draft = await saveDraftMutation.mutateAsync(form.getValues());
      queryClient.setQueryData(queryKeys.flightPlans.draft, draft);
      form.reset(draftToFormValues(draft));
      toast.success("Flight-plan draft saved", {
        description:
          "Saved securely at " + formatUtcDateTime(draft.savedAtUtc) + ".",
      });
    } catch (error) {
      toast.error("Draft could not be saved", {
        description: getPortalErrorMessage(error),
      });
    }
  }

  async function discardDraft() {
    try {
      await deleteDraftMutation.mutateAsync();
      queryClient.setQueryData(queryKeys.flightPlans.draft, null);
      form.reset(defaults);
      setDiscardDialogOpen(false);
      toast.success("Saved draft discarded");
    } catch (error) {
      toast.error("Draft could not be discarded", {
        description: getPortalErrorMessage(error),
      });
    }
  }

  async function deleteActiveFlightPlan() {
    const activePlan = activeQuery.data;
    if (!activePlan) return;
    try {
      await deleteActiveMutation.mutateAsync(activePlan.id);
      queryClient.setQueryData(queryKeys.flightPlans.active, null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.flightPlans.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.flights.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statistics.all }),
      ]);
      form.reset(defaults);
      setDeleteActiveDialogOpen(false);
      toast.success("Active flight plan deleted", {
        description: "The flight plan was removed from your flight history.",
      });
    } catch (error) {
      toast.error("Flight plan could not be deleted", {
        description: getPortalErrorMessage(error),
      });
    }
  }

  async function importFromSimBrief() {
    setSimBriefIssue(null);
    try {
      const preview = await simBriefMutation.mutateAsync();
      const importedValues = simBriefResultToFormValues(preview);
      const current = form.getValues();
      form.reset({
        ...current,
        ...importedValues,
        advancedIcao: {
          ...current.advancedIcao,
          ...(importedValues.advancedIcao ?? {}),
        },
      });
      await form.trigger();

      window.localStorage.removeItem(localSimBriefKey);
      setSimBriefId(preview.identifier);
      setSimBriefIssue(null);
      setSimBriefResult(preview);
      setAdvancedIcaoOpen("advanced");
      queryClient.setQueryData<UserProfileDto>(
        queryKeys.users.current,
        (currentUser) =>
          currentUser
            ? { ...currentUser, simBriefIdentifier: preview.identifier }
            : currentUser,
      );
      toast.success("SimBrief flight plan refreshed", {
        description: `${preview.importedFields.length} field groups were loaded. ${preview.unavailableFields.length} were unavailable and existing values were kept.`,
      });
    } catch (error) {
      const message = `${getPortalErrorMessage(error)} Existing form values were kept.`;
      setSimBriefIssue(message);
      toast.error("SimBrief import failed", { description: message });
    }
  }

  async function forgetSimBriefIdentifier() {
    try {
      await forgetSimBriefMutation.mutateAsync();
      window.localStorage.removeItem(localSimBriefKey);
      setSimBriefId("");
      setSimBriefIssue(null);
      setSimBriefResult(null);
      queryClient.setQueryData<UserProfileDto>(
        queryKeys.users.current,
        (currentUser) =>
          currentUser
            ? { ...currentUser, simBriefIdentifier: null }
            : currentUser,
      );
      toast.success("Saved SimBrief identifier forgotten");
    } catch (error) {
      toast.error("SimBrief identifier could not be forgotten", {
        description: getPortalErrorMessage(error),
      });
    }
  }

  async function fileFlightPlan(formValues: FlightPlanFormValues) {
    try {
      const plan = await fileMutation.mutateAsync(formValues);
      const replaced = activeQuery.data?.id === plan.id;
      queryClient.setQueryData(queryKeys.flightPlans.draft, null);
      queryClient.setQueryData(queryKeys.flightPlans.active, plan);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.flightPlans.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.flights.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statistics.all }),
      ]);
      toast.success(
        replaced ? "Active flight plan replaced" : "Flight plan filed",
        {
          description:
            plan.reference +
            (replaced
              ? " now contains your new flight-plan details."
              : " is ready for your next sector."),
        },
      );
      router.push("/flight-history/" + plan.id);
    } catch (error) {
      if (isApiProblemError(error) && error.problem.errors) {
        for (const fieldName of fieldNames) {
          const message = error.problem.errors[fieldName]?.[0];
          if (message) form.setError(fieldName, { message, type: "server" });
        }
      }
      toast.error("Flight plan could not be filed", {
        description: getPortalErrorMessage(error),
      });
    }
  }

  if (draftQuery.isPending || activeQuery.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader
          description="Build and file a professional operational flight plan."
          eyebrow="Flight operations"
          title="New flight plan"
        />
        <Skeleton className="h-[38rem] rounded-xl" />
      </div>
    );
  }

  if (draftQuery.isError) {
    return (
      <Alert variant="destructive">
        <CircleAlert aria-hidden="true" />
        <AlertTitle>Saved draft unavailable</AlertTitle>
        <AlertDescription>
          {getPortalErrorMessage(draftQuery.error)}
        </AlertDescription>
      </Alert>
    );
  }

  const busy =
    saveDraftMutation.isPending ||
    deleteDraftMutation.isPending ||
    deleteActiveMutation.isPending ||
    fileMutation.isPending;
  const missing = missingRequired(currentValues);
  const icaoPreview = buildIcaoPreview(currentValues);
  const simBriefControls = (
    <div className="w-full">
      <label className="text-sm leading-none font-medium" htmlFor="simbrief-id">
        SimBrief identifier
      </label>
      <div className="mt-2 flex gap-2">
        <Input
          autoComplete="username"
          id="simbrief-id"
          onChange={(event) => setSimBriefId(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (!simBriefMutation.isPending && simBriefId.trim()) {
              void importFromSimBrief();
            }
          }}
          placeholder="Navigraph Alias or Pilot ID"
          value={simBriefId}
        />
        <Button
          aria-label="Refresh SimBrief flight plan"
          className="shrink-0"
          disabled={simBriefMutation.isPending || !simBriefId.trim()}
          onClick={() => void importFromSimBrief()}
          size="icon"
          title="Refresh SimBrief flight plan"
          type="button"
          variant="outline"
        >
          {simBriefMutation.isPending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            <RotateCcw aria-hidden="true" />
          )}
        </Button>
      </div>
      {simBriefIssue ? (
        <p className="text-destructive mt-2 text-xs" role="alert">
          {simBriefIssue}
        </p>
      ) : null}
      {simBriefResult ? (
        <div
          className="text-muted-foreground mt-2 space-y-1 text-xs"
          aria-live="polite"
        >
          <p>
            Last refreshed {formatUtcDateTime(simBriefResult.importedAtUtc)}.{" "}
            {simBriefResult.importedFields.length} field groups imported;{" "}
            {simBriefResult.unavailableFields.length} unavailable.
          </p>
          {simBriefResult.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      ) : null}
      {user.simBriefIdentifier || simBriefResult ? (
        <Button
          className="mt-2 h-auto px-0 text-xs"
          disabled={
            forgetSimBriefMutation.isPending || simBriefMutation.isPending
          }
          onClick={() => void forgetSimBriefIdentifier()}
          type="button"
          variant="link"
        >
          Forget saved SimBrief identifier
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-6 pb-28 md:pb-0">
      <PageHeader
        actions={
          <Button asChild variant="outline">
            <Link href="/flight-history">
              View flight history
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        }
        description="Create an ICAO-style plan and import your latest generated SimBrief OFP through AVL Network's secure backend."
        eyebrow="Flight operations"
        title="New flight plan"
      />
      <Reveal>
        <Alert variant="info">
          <FileClock aria-hidden="true" />
          <AlertTitle>Real SimBrief OFP import</AlertTitle>
          <AlertDescription>
            Enter your Navigraph Alias or 1-7 digit SimBrief Pilot ID, then use
            Refresh. Missing SimBrief fields keep their current form values and
            remain editable.
          </AlertDescription>
        </Alert>
      </Reveal>
      <Reveal>
        <Card>
          <CardContent className="p-5">{simBriefControls}</CardContent>
        </Card>
      </Reveal>
      {draftQuery.data ? (
        <Reveal>
          <Alert>
            <FileClock aria-hidden="true" />
            <AlertTitle>Saved draft restored</AlertTitle>
            <AlertDescription>
              Your locally saved flight-plan values are ready to review or
              refresh from SimBrief.
            </AlertDescription>
          </Alert>
        </Reveal>
      ) : null}
      {activeQuery.data ? (
        <Reveal>
          <Alert variant="info">
            <FileClock aria-hidden="true" />
            <AlertTitle>Active flight plan will be replaced</AlertTitle>
            <AlertDescription>
              Filing this form will update {activeQuery.data.reference} in
              place. Its ID and reference will be preserved. Connected or
              departed flights cannot be replaced.
            </AlertDescription>
          </Alert>
        </Reveal>
      ) : null}

      <Form {...form}>
        <form
          className="space-y-6"
          noValidate
          onSubmit={form.handleSubmit(fileFlightPlan, () =>
            toast.error("Review the required flight-plan fields"),
          )}
        >
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="space-y-6">
              <Section
                description="Identify the aircraft, operator, rules, and operation type."
                icon={Plane}
                title="Flight Identity"
              >
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  <TextField
                    code
                    control={form.control}
                    label="Callsign"
                    name="callsign"
                    placeholder="AVL1042"
                    required
                  />
                  <TextField
                    code
                    control={form.control}
                    label="Flight number"
                    name="flightNumber"
                    placeholder="1042"
                  />
                  <TextField
                    code
                    control={form.control}
                    label="Airline ICAO"
                    name="airlineIcao"
                    placeholder="AVL"
                  />
                  <TextField
                    code
                    control={form.control}
                    label="Aircraft ICAO"
                    name="aircraftIcao"
                    placeholder="A21N"
                    required
                  />
                  <TextField
                    code
                    control={form.control}
                    label="Registration"
                    name="registration"
                    placeholder="TC-AVL"
                  />
                  <TextField
                    control={form.control}
                    label="Number of aircraft"
                    name="numberOfAircraft"
                    placeholder="1"
                    type="number"
                  />
                  <SelectField
                    control={form.control}
                    label="Flight rules"
                    name="flightRules"
                    options={selectOptions.flightRules}
                  />
                </div>
              </Section>

              <Section
                description="Capture ICAO equipment, surveillance, navigation, data link, and aircraft capability codes."
                icon={Radar}
                title="Aircraft Equipment"
              >
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  <TextField
                    code
                    control={form.control}
                    description="Field 10 equipment letters and modifiers."
                    label="ICAO equipment code"
                    name="equipmentCode"
                    placeholder="SDE2E3FGHIRWY"
                  />
                  <TextField
                    code
                    control={form.control}
                    description="Field 10 surveillance capability."
                    label="Transponder / surveillance"
                    name="surveillanceCapability"
                    placeholder="LB1"
                  />
                  <TextField
                    control={form.control}
                    description="RNAV, RNP, GNSS, or other navigation notes."
                    label="Navigation capabilities"
                    name="navigationCapabilities"
                    placeholder="RNAV5 GNSS"
                  />
                  <TextField
                    code
                    control={form.control}
                    description="ICAO performance category."
                    label="Performance category"
                    name="performanceCategory"
                    placeholder="C"
                  />
                  <TextField
                    control={form.control}
                    description="Controller-pilot data link capability."
                    label="Data link capability"
                    name="dataLinkCapability"
                    placeholder="CPDLC"
                  />
                  <TextField
                    control={form.control}
                    description="ADS-B capability or limitation."
                    label="ADS-B capability"
                    name="adsbCapability"
                    placeholder="1090ES OUT"
                  />
                  <TextField
                    code
                    control={form.control}
                    description="Four-letter selective calling code."
                    label="SELCAL"
                    name="selcal"
                    placeholder="ABCD"
                  />
                  <TextField
                    code
                    control={form.control}
                    description="Six-character hexadecimal aircraft address."
                    label="Mode S address"
                    name="modeSAddress"
                    placeholder="4BA123"
                  />
                  <TextField
                    control={form.control}
                    description="Performance based navigation code list."
                    label="PBN code"
                    name="pbnCode"
                    placeholder="A1B1C1D1O1S2"
                  />
                </div>
              </Section>

              <Section
                description="Set airports, timing, endurance, and passengers."
                icon={Route}
                title="Departure and Destination"
              >
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  <AirportField
                    control={form.control}
                    label="Departure airport"
                    name="departure"
                    placeholder="LTFM"
                    required
                  />
                  <AirportField
                    control={form.control}
                    label="Destination airport"
                    name="destination"
                    placeholder="EDDF"
                    required
                  />
                  <AirportField
                    control={form.control}
                    label="Primary alternate"
                    name="alternate"
                    placeholder="EDDK"
                  />
                  <AirportField
                    control={form.control}
                    label="Secondary alternate"
                    name="secondaryAlternate"
                    placeholder="EDDL"
                  />
                  <TextField
                    control={form.control}
                    label="EOBT UTC"
                    name="eobtUtc"
                    placeholder="1430"
                  />
                  <TextField
                    control={form.control}
                    label="Estimated enroute time"
                    name="estimatedEnrouteTime"
                    placeholder="0315"
                  />
                  <TextField
                    control={form.control}
                    label="Fuel endurance"
                    name="fuelEndurance"
                    placeholder="0500"
                  />
                  <TextField
                    control={form.control}
                    label="Persons on board"
                    name="personsOnBoard"
                    placeholder="162"
                    type="number"
                  />
                </div>
              </Section>

              <Section
                description="Build and validate the requested route clearance."
                icon={Route}
                title="Route"
              >
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  <TextField
                    control={form.control}
                    label="Cruise speed"
                    name="cruiseSpeedKts"
                    placeholder="455"
                    required
                    type="number"
                  />
                  <TextField
                    control={form.control}
                    label="Cruise altitude / flight level"
                    name="cruiseAltitudeFt"
                    placeholder="36000"
                    required
                    type="number"
                  />
                  <TextField
                    code
                    control={form.control}
                    label="Departure runway"
                    name="departureRunway"
                    placeholder="35R"
                  />
                  <TextField
                    code
                    control={form.control}
                    label="Arrival runway"
                    name="arrivalRunway"
                    placeholder="25L"
                  />
                  <TextField
                    code
                    control={form.control}
                    label="SID"
                    name="sid"
                    placeholder="TUDBU1A"
                  />
                  <TextField
                    code
                    control={form.control}
                    label="STAR"
                    name="star"
                    placeholder="RIDAR2A"
                  />
                  <TextField
                    control={form.control}
                    label="Approach"
                    name="approach"
                    placeholder="ILS Z 25L"
                  />
                </div>
                <FormField
                  control={form.control}
                  name="route"
                  render={({ field }) => (
                    <FormItem className="mt-5">
                      <div className="flex items-center justify-between gap-3">
                        <FormLabel>
                          Route <span className="text-primary">*</span>
                        </FormLabel>
                        <span className="text-muted-foreground font-mono text-xs">
                          {routeValue.length}/700
                        </span>
                      </div>
                      <FormControl>
                        <Textarea
                          {...field}
                          className="min-h-32 font-mono uppercase"
                          maxLength={700}
                          onBlur={(event) => {
                            field.onBlur();
                            field.onChange(
                              normalizeCode(
                                event.currentTarget.value,
                              ).replaceAll(/\s+/g, " "),
                            );
                          }}
                          placeholder="TUDBU UL333 ROLIN UM860 PETAK"
                          spellCheck={false}
                        />
                      </FormControl>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          onClick={() => form.setValue("route", "")}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          <Trash2 aria-hidden="true" />
                          Clear route
                        </Button>
                        <Button
                          onClick={() =>
                            void navigator.clipboard.writeText(routeValue)
                          }
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          <Copy aria-hidden="true" />
                          Copy route
                        </Button>
                        <span className="text-muted-foreground self-center text-xs">
                          {routeValue.length >= 3
                            ? "Route length valid"
                            : "Route requires at least 3 characters"}
                        </span>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <TextField
                  control={form.control}
                  label="Requested route remarks"
                  name="routeRemarks"
                  placeholder="Prefer current NAT or airway constraints"
                />
                <FormField
                  control={form.control}
                  name="remarks"
                  render={({ field }) => (
                    <FormItem className="mt-5">
                      <FormLabel>Remarks</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          className="min-h-24"
                          maxLength={500}
                          placeholder="Operational and ICAO remarks"
                        />
                      </FormControl>
                      <FormDescription>
                        Included in the filed ICAO preview after Field 18
                        entries.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </Section>

              <Section
                description="Optional Field 18 details, grouped so the page stays readable."
                icon={Clipboard}
                title="Advanced ICAO Information"
              >
                <Accordion
                  collapsible
                  onValueChange={setAdvancedIcaoOpen}
                  type="single"
                  value={advancedIcaoOpen}
                >
                  <AccordionItem value="advanced">
                    <AccordionTrigger>
                      Advanced ICAO Information
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {advancedIcaoKeys.map((key) => (
                          <TextField
                            key={key}
                            control={form.control}
                            description={`${key}/ value included in the final preview when provided.`}
                            label={`${key}/`}
                            name={
                              `advancedIcao.${key}` as FieldPath<FlightPlanFormValues>
                            }
                            placeholder={`${key} value`}
                          />
                        ))}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </Section>

              <Section
                description="Set network communication preferences and current client readiness."
                icon={CheckCircle2}
                title="Voice and Network Options"
              >
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  <SelectField
                    control={form.control}
                    label="Voice capability"
                    name="voiceCapability"
                    options={selectOptions.voiceCapability}
                  />
                  <TextField
                    control={form.control}
                    label="Preferred language"
                    name="preferredLanguage"
                    placeholder="English"
                  />
                  <SelectField
                    control={form.control}
                    label="Simulator"
                    name="simulator"
                    options={selectOptions.simulator}
                  />
                  <SelectField
                    control={form.control}
                    label="Model matching"
                    name="modelMatchingStatus"
                    options={selectOptions.modelMatchingStatus}
                  />
                  <SelectField
                    control={form.control}
                    label="AVLpilot eligibility"
                    name="pilotClientEligibility"
                    options={selectOptions.pilotClientEligibility}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="networkRulesAccepted"
                  render={({ field }) => (
                    <FormItem className="mt-5 flex items-start gap-3 rounded-lg border p-4">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          id="network-rules-accepted"
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <div>
                        <FormLabel htmlFor="network-rules-accepted">
                          Network rules accepted
                        </FormLabel>
                        <FormDescription>
                          Required before filing or updating an active flight
                          plan.
                        </FormDescription>
                        <FormMessage />
                      </div>
                    </FormItem>
                  )}
                />
              </Section>
            </div>

            <aside className="space-y-4 xl:sticky xl:top-24">
              <Reveal>
                <Card>
                  <CardHeader>
                    <CardTitle>Flight Plan Preview</CardTitle>
                    <CardDescription>
                      Compact summary, validation state, and full ICAO text.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <span className="text-muted-foreground">Callsign</span>
                      <span className="font-mono">
                        {currentValues.callsign || "-"}
                      </span>
                      <span className="text-muted-foreground">Aircraft</span>
                      <span className="font-mono">
                        {currentValues.aircraftIcao || "-"}
                      </span>
                      <span className="text-muted-foreground">Route</span>
                      <span className="font-mono">
                        {currentValues.departure || "----"} -{" "}
                        {currentValues.destination || "----"}
                      </span>
                      <span className="text-muted-foreground">Runways</span>
                      <span className="font-mono">
                        {currentValues.departureRunway || "--"} /{" "}
                        {currentValues.arrivalRunway || "--"}
                      </span>
                      <span className="text-muted-foreground">Alternates</span>
                      <span className="font-mono">
                        {[
                          currentValues.alternate,
                          currentValues.secondaryAlternate,
                        ]
                          .filter(Boolean)
                          .join(", ") || "-"}
                      </span>
                      <span className="text-muted-foreground">Cruise</span>
                      <span>
                        {currentValues.cruiseAltitudeFt || "-"} ft /{" "}
                        {currentValues.cruiseSpeedKts || "-"} kt
                      </span>
                      <span className="text-muted-foreground">EOBT / EET</span>
                      <span className="font-mono">
                        {currentValues.eobtUtc || "----"} /{" "}
                        {currentValues.estimatedEnrouteTime || "----"}
                      </span>
                      <span className="text-muted-foreground">
                        Fuel endurance
                      </span>
                      <span className="font-mono">
                        {currentValues.fuelEndurance || "----"}
                      </span>
                      <span className="text-muted-foreground">Equipment</span>
                      <span className="font-mono">
                        {currentValues.equipmentCode || "-"}
                      </span>
                      <span className="text-muted-foreground">Wake</span>
                      <span>{currentValues.wakeCategory}</span>
                    </div>
                    <div>
                      <p className="mb-2 text-sm font-medium">
                        Missing required fields
                      </p>
                      <p className="text-muted-foreground text-sm">
                        {missing.length
                          ? missing.join(", ")
                          : form.formState.isValid
                            ? "Ready to file."
                            : "Review the highlighted values."}
                      </p>
                    </div>
                    <Textarea
                      aria-label="ICAO flight plan preview"
                      className="min-h-48 font-mono text-xs"
                      readOnly
                      value={icaoPreview}
                    />
                    <Button
                      className="w-full"
                      onClick={() =>
                        void navigator.clipboard.writeText(icaoPreview)
                      }
                      type="button"
                      variant="outline"
                    >
                      <Copy aria-hidden="true" />
                      Copy ICAO flight plan
                    </Button>
                  </CardContent>
                </Card>
              </Reveal>
            </aside>
          </div>

          <div className="surface-raised sticky right-0 bottom-3 left-0 z-20 space-y-3 rounded-xl border p-3 md:static md:border-transparent md:bg-transparent md:p-4 md:shadow-none">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-2">
                <Button
                  disabled={busy}
                  onClick={() => void saveDraft()}
                  type="button"
                  variant="outline"
                >
                  {saveDraftMutation.isPending ? (
                    <LoaderCircle className="animate-spin" />
                  ) : (
                    <Save />
                  )}
                  Save Draft
                </Button>
                <Button
                  disabled={
                    busy ||
                    simBriefMutation.isPending ||
                    !form.formState.isValid
                  }
                  type="submit"
                >
                  {fileMutation.isPending ? (
                    <LoaderCircle className="animate-spin" />
                  ) : (
                    <Send />
                  )}
                  {activeQuery.data
                    ? "Replace active flight plan"
                    : "File flight plan"}
                </Button>
              </div>
            </div>
            <div className="border-border flex flex-col gap-2 border-t pt-3 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="text-muted-foreground mr-auto hidden text-xs md:block">
                {form.formState.isDirty
                  ? "You have unsaved changes."
                  : "Draft state is synchronized with AVL Network."}
              </div>
              <Button
                disabled={busy}
                onClick={() =>
                  form.reset(
                    draftQuery.data
                      ? draftToFormValues(draftQuery.data)
                      : defaults,
                  )
                }
                type="button"
                variant="outline"
              >
                Load Draft
              </Button>
              {activeQuery.data ? (
                <Button
                  disabled={busy}
                  onClick={() => setDeleteActiveDialogOpen(true)}
                  type="button"
                  variant="destructive"
                >
                  <Trash2 />
                  Delete active flight plan
                </Button>
              ) : null}
              <Button
                disabled={busy}
                onClick={() => form.reset(defaults)}
                type="button"
                variant="ghost"
              >
                Clear Form
              </Button>
              {draftQuery.data ? (
                <Button
                  disabled={busy}
                  onClick={() => setDiscardDialogOpen(true)}
                  type="button"
                  variant="ghost"
                >
                  <Trash2 />
                  Discard draft
                </Button>
              ) : null}
              <Button
                disabled={busy}
                onClick={() =>
                  toast.info(
                    "Previous-plan duplication will use filed history once the backend is available.",
                  )
                }
                type="button"
                variant="outline"
              >
                Duplicate Previous Flight Plan
              </Button>
            </div>
          </div>
        </form>
      </Form>

      <Dialog onOpenChange={setDiscardDialogOpen} open={discardDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard this saved draft?</DialogTitle>
            <DialogDescription>
              All locally saved flight-plan fields will be cleared.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Keep draft</Button>
            </DialogClose>
            <Button
              disabled={deleteDraftMutation.isPending}
              onClick={() => void discardDraft()}
              variant="destructive"
            >
              <Trash2 />
              Discard draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        onOpenChange={setDeleteActiveDialogOpen}
        open={deleteActiveDialogOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete the active flight plan?</DialogTitle>
            <DialogDescription>
              This permanently removes the plan and its associated flight
              activity. It will not appear as CANCELLED in Flight History.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Keep flight plan</Button>
            </DialogClose>
            <Button
              disabled={deleteActiveMutation.isPending}
              onClick={() => void deleteActiveFlightPlan()}
              variant="destructive"
            >
              {deleteActiveMutation.isPending ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <Trash2 />
              )}
              Delete flight plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
