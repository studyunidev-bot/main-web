"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FiActivity,
  FiBarChart2,
  FiCalendar,
  FiCheckCircle,
  FiClipboard,
  FiClock,
  FiInbox,
  FiMapPin,
  FiRefreshCw,
  FiTrendingUp,
} from "react-icons/fi";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ThaiDatePicker from "@/components/Gatpat/ThaiDatePicker";
import WebAAdminTable from "@/components/Gatpat/WebAAdminTable";

type HourlyCheckIn = { locationName: string; hour: string; total: number };

type Dashboard = {
  currentAcademicYear: number;
  totalEnrollments: number;
  checkedInCount: number;
  notCheckedInCount: number;
  averageTgat: number | null;
  activeSessions: Array<{
    id: string;
    name: string;
    startedAt: string;
    examRound: string;
    examLocation?: { name: string; province: string | null } | null;
  }>;
  hourlyCheckIns: HourlyCheckIn[];
  topLocations: Array<{ name: string; total: number }>;
  activeLocationCount: number;
  pendingForfeits: number;
};

const timeZone = "Asia/Bangkok";
const todayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const hourFormat = new Intl.DateTimeFormat("th-TH", {
  timeZone,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const shortTimeFormat = new Intl.DateTimeFormat("th-TH", {
  timeZone,
  hour: "2-digit",
  minute: "2-digit",
});
const sessionTimeFormat = new Intl.DateTimeFormat("th-TH", {
  timeZone,
  dateStyle: "medium",
  timeStyle: "short",
});
const numberFormat = new Intl.NumberFormat("th-TH");
const percentageFormat = new Intl.NumberFormat("th-TH", {
  style: "percent",
  maximumFractionDigits: 1,
});
const panelClass =
  "min-w-0 rounded-2xl border border-stroke bg-white p-4 shadow-sm dark:border-stroke-dark dark:bg-gray-dark sm:p-5";
const mutedClass = "text-dark-5 dark:text-dark-6";
const dateLabelClass = `grid min-w-0 gap-1.5 text-sm font-medium lg:flex lg:items-center lg:gap-2 [&>div]:min-w-0 [&>div]:flex-1 ${mutedClass} [&>div>div]:max-w-[calc(100vw-4rem)]`;
const checkInColor = "#0f9f8e";

function formatCount(value?: number) {
  return value === undefined ? "—" : numberFormat.format(value);
}

function venueName(value: string) {
  return value === "Unassigned" ? "ไม่ระบุสนามสอบ" : value;
}

async function fetchDashboard(from: string, to: string, signal: AbortSignal): Promise<Dashboard> {
  const query = new URLSearchParams({ academicYear: String(new Date().getFullYear() + 543) });
  if (from) query.set("from", new Date(`${from}T00:00:00+07:00`).toISOString());
  if (to) query.set("to", new Date(`${to}T23:59:59.999+07:00`).toISOString());
  const response = await fetch(`/api/gatpat/admin/dashboard?${query}`, { cache: "no-store", signal });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message || "โหลด Dashboard ไม่สำเร็จ");
  return body;
}

function EmptyState({ loading, unavailable, message }: { loading: boolean; unavailable: boolean; message: string }) {
  return (
    <p
      className={`grid min-h-32 place-items-center rounded-xl border border-dashed border-stroke p-5 text-center text-sm dark:border-stroke-dark ${mutedClass}`}
    >
      {loading ? "กำลังโหลดข้อมูล…" : unavailable ? "ไม่สามารถแสดงข้อมูลได้" : message}
    </p>
  );
}

function HourlyChart({ rows }: { rows: HourlyCheckIn[] }) {
  const firstDay = todayFormat.format(new Date(rows[0].hour));
  const lastDay = todayFormat.format(new Date(rows[rows.length - 1].hour));
  const tickFormat = firstDay === lastDay ? shortTimeFormat : hourFormat;

  return (
    <>
      <div
        className={`h-56 w-full min-w-0 sm:h-64 ${mutedClass} [&_.recharts-cartesian-grid_line]:stroke-stroke dark:[&_.recharts-cartesian-grid_line]:stroke-stroke-dark`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            accessibilityLayer
            aria-label="กราฟจำนวนเช็คอินตามเวลาและสนามสอบ"
          >
            <CartesianGrid vertical={false} strokeDasharray="4 4" />
            <XAxis
              dataKey="hour"
              tickFormatter={(hour: string) => tickFormat.format(new Date(hour))}
              tick={{ fill: "currentColor", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              minTickGap={22}
            />
            <YAxis
              allowDecimals={false}
              tickFormatter={formatCount}
              tick={{ fill: "currentColor", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ fill: "currentColor", opacity: 0.08 }}
              content={({ active, payload }) => {
                const row = payload[0]?.payload as HourlyCheckIn | undefined;
                if (!active || !row) return null;
                return (
                  <div className="max-w-52 rounded-lg border border-stroke bg-white px-3 py-2 text-xs shadow-md dark:border-stroke-dark dark:bg-dark-2">
                    <p className="font-semibold text-dark dark:text-white">{venueName(row.locationName)}</p>
                    <p className="mt-1">{hourFormat.format(new Date(row.hour))}</p>
                    <p className="mt-1 font-semibold text-primary dark:text-indigo-300">
                      {formatCount(row.total)} เช็คอิน
                    </p>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="total"
              fill="var(--theme-primary, #4934d4)"
              className="dark:fill-indigo-400"
              maxBarSize={36}
              radius={[5, 5, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 border-t border-stroke pt-3 dark:border-stroke-dark">
        <summary className="cursor-pointer text-sm font-medium text-primary dark:text-indigo-300">
          ดูตัวเลขรายชั่วโมง
        </summary>
        <div className="mt-3">
          <WebAAdminTable
            caption="ข้อมูลเช็คอินรายชั่วโมง"
            rows={rows}
            getRowKey={(row) => `${row.hour}-${row.locationName}`}
            columns={[
              { label: "เวลา", width: "30%", render: (row) => hourFormat.format(new Date(row.hour)) },
              { label: "สนามสอบ", width: "50%", render: (row) => venueName(row.locationName) },
              { label: "เช็คอิน", render: (row) => <span className="font-semibold tabular-nums">{formatCount(row.total)}</span> },
            ]}
          />
        </div>
      </details>
    </>
  );
}

export default function GatpatDashboardPage() {
  const [from, setFrom] = useState(() => todayFormat.format(new Date()));
  const [to, setTo] = useState(() => todayFormat.format(new Date()));
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const invalidDates = Boolean(from && to && from > to);

  const load = useCallback(
    (background = false) => {
      if (invalidDates || (background && request.current)) return;
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      void fetchDashboard(from, to, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          setData(result);
          setError("");
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) return;
          setError(caught instanceof Error ? caught.message : "โหลด Dashboard ไม่สำเร็จ");
        })
        .finally(() => {
          if (request.current !== controller) return;
          request.current = null;
          if (!background) setLoading(false);
        });
    },
    [from, invalidDates, to],
  );

  function resetResult() {
    request.current?.abort();
    request.current = null;
    setData(null);
    setLoading(true);
    setError("");
  }

  function changeDate(field: "from" | "to", value: string) {
    if (value === (field === "from" ? from : to)) return;
    resetResult();
    if (field === "from") setFrom(value);
    else setTo(value);
  }

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 30_000);
    return () => {
      window.clearInterval(timer);
      request.current?.abort();
      request.current = null;
    };
  }, [load]);

  const stats = [
    {
      label: "ใบสมัครทั้งหมด",
      value: formatCount(data?.totalEnrollments),
      detail: "ในปีการศึกษานี้",
      icon: FiClipboard,
      color: "bg-indigo-50 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-300",
    },
    {
      label: "เช็คอินสำเร็จ",
      value: formatCount(data?.checkedInCount),
      detail: "ในช่วงวันที่ที่เลือก",
      icon: FiCheckCircle,
      color: "bg-teal-50 text-teal-700 dark:bg-teal-400/20 dark:text-teal-300",
    },
    {
      label: "คะแนนเฉลี่ย TGAT",
      value: data?.averageTgat == null ? "—" : Number(data.averageTgat).toFixed(2),
      detail: "จากข้อมูลคะแนนในระบบ",
      icon: FiTrendingUp,
      color: "bg-sky-50 text-sky-700 dark:bg-sky-400/20 dark:text-sky-300",
    },
    {
      label: "รอบเช็คอินที่เปิดอยู่",
      value: formatCount(data?.activeSessions.length),
      detail: data ? `${formatCount(data.activeLocationCount)} สนามสอบที่เปิดใช้` : "สนามสอบที่เปิดใช้",
      icon: FiClock,
      color: "bg-violet-50 text-violet-700 dark:bg-violet-400/20 dark:text-violet-300",
    },
    {
      label: "คำขอสละสิทธิ์รอตรวจ",
      value: formatCount(data?.pendingForfeits),
      detail: "รอเจ้าหน้าที่ดำเนินการ",
      icon: FiInbox,
      color: "bg-amber-50 text-amber-800 dark:bg-amber-400/20 dark:text-amber-300",
    },
  ];
  const checkedInShare = data?.totalEnrollments ? Math.min(data.checkedInCount / data.totalEnrollments, 1) : null;
  const isLoading = loading && !invalidDates;
  const message = invalidDates ? "วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด" : error;

  return (
    <div className="space-y-5 text-dark dark:text-white">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Dashboard</h1>
          <p className={`mt-1 text-sm ${mutedClass}`}>
            ภาพรวมปีการศึกษา {data?.currentAcademicYear ?? new Date().getFullYear() + 543}
          </p>
        </div>
        <p className={`flex items-center gap-1.5 text-xs ${mutedClass}`}>
          <FiRefreshCw aria-hidden="true" /> รีเฟรชอัตโนมัติทุก 30 วินาที
        </p>
      </header>

      <form
        className={`${panelClass} grid gap-3 max-lg:grid-cols-2 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center`}
        onSubmit={(event) => {
          event.preventDefault();
          if (!invalidDates) {
            resetResult();
            void load();
          }
        }}
      >
        <div className="flex items-center gap-2 whitespace-nowrap max-lg:col-span-2">
          <FiCalendar aria-hidden="true" className="shrink-0 text-primary" />
          <p className="text-sm font-semibold">ช่วงวันที่เช็คอิน</p>
        </div>
        <div className={dateLabelClass}>
          <span className="shrink-0">ตั้งแต่</span>
          <ThaiDatePicker
            label="วันที่เริ่มต้น"
            value={from}
            max={to || undefined}
            onChange={(value) => changeDate("from", value)}
          />
        </div>
        <div className={`${dateLabelClass} [&>div>div]:left-auto [&>div>div]:right-0`}>
          <span className="shrink-0">ถึง</span>
          <ThaiDatePicker
            label="วันที่สิ้นสุด"
            value={to}
            min={from || undefined}
            onChange={(value) => changeDate("to", value)}
          />
        </div>
        <button
          type="submit"
          className="min-h-[42px] whitespace-nowrap rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary max-lg:col-span-2 sm:max-lg:justify-self-end"
        >
          ค้นหาข้อมูล
        </button>
      </form>

      {message && (
        <p role="alert" className="rounded-xl border border-red/30 bg-red/5 p-4 text-sm text-red">
          {message}
        </p>
      )}
      <div className="space-y-5" aria-busy={isLoading}>
        <section aria-label="ตัวเลขสรุป" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {stats.map(({ label, value, detail, icon: Icon, color }) => (
            <article key={label} className={`${panelClass} flex items-start gap-3 xl:flex-col`}>
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${color}`}>
                <Icon aria-hidden="true" size={19} />
              </span>
              <div className="min-w-0">
                <h2 className={`text-sm font-medium ${mutedClass}`}>{label}</h2>
                <p className="mt-1 text-3xl font-bold leading-tight tabular-nums">{isLoading ? "…" : value}</p>
                <p className={`mt-1 text-xs ${mutedClass}`}>{detail}</p>
              </div>
            </article>
          ))}
        </section>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <section className={panelClass} aria-labelledby="hourly-check-ins">
            <h2 id="hourly-check-ins" className="flex items-center gap-2 text-base font-semibold">
              <FiBarChart2 aria-hidden="true" className="shrink-0 text-primary" /> สถิติการเช็คอินรายชั่วโมง
            </h2>
            <p className={`mb-5 mt-1 text-xs ${mutedClass}`}>แยกตามสนามสอบ · สูงสุด 24 รายการล่าสุด · เวลาไทย</p>
            {data?.hourlyCheckIns.length ? (
              <HourlyChart rows={data.hourlyCheckIns} />
            ) : (
              <EmptyState loading={isLoading} unavailable={!data} message="ไม่มีรายการเช็คอินในช่วงวันที่นี้" />
            )}
          </section>

          <section className={panelClass} aria-labelledby="check-in-share">
            <h2 id="check-in-share" className="flex items-center gap-2 text-base font-semibold">
              <FiActivity aria-hidden="true" className="shrink-0 text-teal-600 dark:text-teal-300" /> สัดส่วนการเช็คอิน
            </h2>
            <p className={`mb-5 mt-1 text-xs ${mutedClass}`}>เทียบการเช็คอินช่วงที่เลือกกับใบสมัครทั้งปี</p>
            {data && checkedInShare !== null ? (
              <>
                <div
                  className="relative mx-auto grid size-36 place-items-center rounded-full bg-gray-3 dark:bg-dark-4"
                  style={{
                    backgroundImage: `conic-gradient(${checkInColor} ${checkedInShare * 100}%, transparent 0)`,
                  }}
                >
                  <div className="grid size-28 content-center rounded-full bg-white text-center dark:bg-gray-dark">
                    <span className="text-2xl font-bold tabular-nums">{percentageFormat.format(checkedInShare)}</span>
                    <span className={`text-xs ${mutedClass}`}>เช็คอินสำเร็จ</span>
                  </div>
                </div>
                <dl className="mt-4 space-y-2 border-t border-stroke pt-3 text-sm dark:border-stroke-dark">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="flex items-center gap-2">
                      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: checkInColor }} />
                      เช็คอินสำเร็จ
                    </dt>
                    <dd className="font-semibold tabular-nums">{formatCount(data.checkedInCount)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className={`flex items-center gap-2 ${mutedClass}`}>
                      <span className="size-2 shrink-0 rounded-full bg-gray-3 dark:bg-dark-4" />
                      ยังไม่พบเช็คอินในช่วงนี้
                    </dt>
                    <dd className="font-semibold tabular-nums">{formatCount(data.notCheckedInCount)}</dd>
                  </div>
                </dl>
              </>
            ) : (
              <EmptyState loading={isLoading} unavailable={!data} message="ไม่มีใบสมัครในปีการศึกษานี้" />
            )}
          </section>

          <section className={panelClass} aria-labelledby="top-locations">
            <h2 id="top-locations" className="flex items-center gap-2 text-base font-semibold">
              <FiMapPin aria-hidden="true" className="shrink-0 text-primary" /> สนามสอบที่มีการเช็คอินสูงสุด
            </h2>
            <p className={`mb-5 mt-1 text-xs ${mutedClass}`}>สูงสุด 5 สนามสอบในช่วงวันที่ที่เลือก</p>
            {data?.topLocations.length ? (
              <ol className="space-y-4" aria-label="อันดับสนามสอบตามจำนวนเช็คอิน">
                {data.topLocations.map((row) => (
                  <li key={row.name}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 break-words font-medium">{venueName(row.name)}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{formatCount(row.total)}</span>
                    </div>
                    <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-gray-2 dark:bg-dark-2">
                      <div
                        className="h-full rounded-full bg-primary dark:bg-indigo-400"
                        style={{
                          width: `${(row.total / data.topLocations[0].total) * 100}%`,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState
                loading={isLoading}
                unavailable={!data}
                message="ยังไม่มีข้อมูลสนามสอบที่มีการเช็คอินในช่วงนี้"
              />
            )}
          </section>

          <section className={panelClass} aria-labelledby="active-sessions">
            <h2 id="active-sessions" className="flex items-center gap-2 text-base font-semibold">
              <FiClock aria-hidden="true" className="shrink-0 text-primary" /> รอบเช็คอินที่เปิดอยู่
            </h2>
            <p className={`mb-5 mt-1 text-xs ${mutedClass}`}>ในปีการศึกษานี้</p>
            {data?.activeSessions.length ? (
              <ul className="divide-y divide-stroke dark:divide-stroke-dark">
                {data.activeSessions.map((session) => (
                  <li key={session.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="break-words text-sm font-semibold">{session.name}</p>
                    <p className={`mt-1 break-words text-xs ${mutedClass}`}>
                      {session.examLocation?.name ?? "ไม่ระบุสนามสอบ"}
                      {session.examLocation?.province ? ` · ${session.examLocation.province}` : ""}
                    </p>
                    <p className={`mt-1 text-xs ${mutedClass}`}>
                      {session.examRound === "MORNING"
                        ? "รอบเช้า"
                        : session.examRound === "AFTERNOON"
                          ? "รอบบ่าย"
                          : session.examRound}{" "}
                      · เปิด {sessionTimeFormat.format(new Date(session.startedAt))}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState loading={isLoading} unavailable={!data} message="ไม่มีรอบเช็คอินที่เปิดอยู่" />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
