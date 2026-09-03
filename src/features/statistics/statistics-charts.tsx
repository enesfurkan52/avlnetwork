"use client";

import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { PilotStatisticsDto, RankedUsageDto } from "@/contracts";

const chartColors = [
  "#67bce9",
  "#63c99a",
  "#efb85c",
  "#9a8fe8",
  "#e88ab7",
] as const;

const tooltipStyle = {
  backgroundColor: "#111a28",
  border: "1px solid #243247",
  borderRadius: "0.625rem",
  color: "#f4f7fb",
  fontSize: "0.75rem",
} as const;

function UsagePie({
  data,
  emptyLabel,
}: {
  data: readonly RankedUsageDto[];
  emptyLabel: string;
}) {
  if (data.length === 0) {
    return (
      <p className="text-muted-foreground flex h-72 items-center justify-center text-sm">
        {emptyLabel}
      </p>
    );
  }

  return (
    <div>
      <div aria-hidden="true" className="h-64 w-full">
        <ResponsiveContainer height="100%" width="100%">
          <PieChart accessibilityLayer={false}>
            <Pie
              cx="50%"
              cy="45%"
              data={data}
              dataKey="flights"
              innerRadius={52}
              nameKey="code"
              outerRadius={86}
              paddingAngle={3}
              rootTabIndex={-1}
            >
              {data.map((item, index) => (
                <Cell
                  fill={chartColors[index % chartColors.length] ?? "#67bce9"}
                  key={item.code}
                />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="grid gap-2 text-sm" aria-label="Chart values">
        {data.map((item, index) => (
          <li
            className="flex items-center justify-between gap-3"
            key={item.code}
          >
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-2.5 rounded-full"
                style={{
                  backgroundColor:
                    chartColors[index % chartColors.length] ?? "#67bce9",
                }}
              />
              {item.label}
            </span>
            <span className="font-mono">
              {item.flights} · {item.percentage}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StatisticsCharts({
  statistics,
}: {
  statistics: PilotStatisticsDto;
}) {
  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <Card className="xl:col-span-3">
        <CardHeader>
          <CardTitle>Monthly activity</CardTitle>
          <CardDescription>
            Filed flights and completed flight hours across the latest six
            months.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div aria-hidden="true" className="h-80 w-full">
            <ResponsiveContainer height="100%" width="100%">
              <ComposedChart
                accessibilityLayer={false}
                data={statistics.monthlyActivity}
                margin={{ bottom: 8, left: -12, right: 4, top: 8 }}
              >
                <CartesianGrid
                  stroke="#243247"
                  strokeDasharray="3 5"
                  vertical={false}
                />
                <XAxis
                  axisLine={false}
                  dataKey="label"
                  stroke="#9baabd"
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  stroke="#9baabd"
                  tickLine={false}
                  yAxisId="flights"
                />
                <YAxis
                  axisLine={false}
                  orientation="right"
                  stroke="#9baabd"
                  tickLine={false}
                  yAxisId="hours"
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend />
                <Bar
                  dataKey="flights"
                  fill="#67bce9"
                  name="Flights"
                  radius={[5, 5, 0, 0]}
                  yAxisId="flights"
                />
                <Line
                  dataKey="hours"
                  dot={{ fill: "#63c99a", r: 3 }}
                  name="Hours"
                  stroke="#63c99a"
                  strokeWidth={2}
                  type="monotone"
                  yAxisId="hours"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Aircraft usage</CardTitle>
          <CardDescription>
            Share of completed flights by aircraft ICAO code.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UsagePie
            data={statistics.favoriteAircraft}
            emptyLabel="No completed flights to visualize."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Airline usage</CardTitle>
          <CardDescription>
            Airlines reported by AVLpilot, with Flight Plan fallback.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UsagePie
            data={statistics.favoriteAirlines}
            emptyLabel="No airline data to visualize."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Airport activity</CardTitle>
          <CardDescription>
            Most frequent departure and destination airports.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UsagePie
            data={statistics.favoriteAirports}
            emptyLabel="No airport data to visualize."
          />
        </CardContent>
      </Card>
    </div>
  );
}
