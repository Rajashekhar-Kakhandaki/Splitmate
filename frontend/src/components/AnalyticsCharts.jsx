import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
} from "chart.js";
import { Pie, Bar, Line } from "react-chartjs-2";
import { useTheme } from "../context/ThemeContext.jsx";
import { formatRupees } from "../lib/format.js";

ChartJS.register(
  ArcElement,
  BarElement,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend
);

// Ledger-book palette, reused across every chart so colors stay consistent
// with the rest of the app.
const PALETTE = ["#14251C", "#B08D57", "#2F6F5E", "#A23B3B", "#3B5BA2", "#7A4FA3", "#B0703E", "#6B8E23", "#8B5E3C", "#4A6670", "#9B7EDE"];

export default function AnalyticsCharts({
  categoryBreakdown,
  myCategoryBreakdown,
  monthlyTrend = [],
  myMonthlyTrend = [],
  memberContribution,
  dailyTrend = [],
  myDailyTrend = [],
  roomId,
}) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [categoryViewMode, setCategoryViewMode] = useState("mine"); // "mine" | "group"
  const [dailyViewMode, setDailyViewMode] = useState("mine"); // "mine" | "group"
  const [monthlyViewMode, setMonthlyViewMode] = useState("mine"); // "mine" | "group"
  const [monthlyRange, setMonthlyRange] = useState(6); // 6 | 12
  const [selectedMonthIndex, setSelectedMonthIndex] = useState(null);

  const textColor = isDark ? "#8A9E8E" : "#23201A";
  const borderColor = isDark ? "#0F1A14" : "#F5EFDE";

  const commonOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { font: { family: "Inter", size: 11 }, color: textColor } },
    },
    scales: {
      x: { ticks: { color: textColor }, grid: { color: isDark ? "rgba(45,68,56,0.4)" : "rgba(0,0,0,0.05)" } },
      y: { ticks: { color: textColor }, grid: { color: isDark ? "rgba(45,68,56,0.4)" : "rgba(0,0,0,0.05)" } },
    },
  };

  const pieOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { font: { family: "Inter", size: 11 }, color: textColor } },
    },
  };

  const activeCategoryMap = categoryViewMode === "mine" ? (myCategoryBreakdown || {}) : (categoryBreakdown || {});

  const categoryData = useMemo(() => {
    const labels = Object.keys(activeCategoryMap);
    const values = Object.values(activeCategoryMap);
    return {
      labels,
      datasets: [
        {
          data: values,
          backgroundColor: labels.map((_, i) => PALETTE[i % PALETTE.length]),
          borderColor: borderColor,
          borderWidth: 2,
        },
      ],
    };
  }, [activeCategoryMap, borderColor]);

  const activeMonthlyTrendAll = monthlyViewMode === "mine" ? (myMonthlyTrend || []) : (monthlyTrend || []);
  const activeMonthlyTrend = useMemo(() => {
    if (!activeMonthlyTrendAll || activeMonthlyTrendAll.length === 0) return [];
    return activeMonthlyTrendAll.slice(-monthlyRange);
  }, [activeMonthlyTrendAll, monthlyRange]);

  const monthlyData = useMemo(() => {
    const list = activeMonthlyTrend;
    const labels = list.map((m) => m?.month || "");
    const values = list.map((m) => m?.total || 0);

    return {
      labels,
      datasets: [
        {
          label: monthlyViewMode === "mine" ? "Your spend" : "Group spend",
          data: values,
          backgroundColor: list.map((_, i) =>
            selectedMonthIndex === i
              ? (isDark ? "#3ea188" : "#1e5b47")
              : (monthlyViewMode === "mine"
                  ? (isDark ? "#2D4438" : "#245347")
                  : (isDark ? "#70582B" : "#8E7040"))
          ),
          hoverBackgroundColor: monthlyViewMode === "mine" ? "#3ea188" : "#cfa96c",
          borderRadius: 6,
        },
      ],
    };
  }, [activeMonthlyTrend, monthlyViewMode, selectedMonthIndex, isDark]);

  const monthlyOptions = useMemo(
    () => ({
      ...commonOptions,
      plugins: {
        ...commonOptions.plugins,
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (context) => {
              const val = context.raw || 0;
              const item = activeMonthlyTrend[context.dataIndex];
              const count = item?.expensesCount ?? 0;
              const modeLabel = monthlyViewMode === "mine" ? "Your spend" : "Group spend";
              return ` ${modeLabel}: ₹${Number(val).toLocaleString("en-IN")} (${count} expense${count === 1 ? "" : "s"})`;
            },
          },
        },
      },
      onClick: (event, elements) => {
        if (elements && elements.length > 0) {
          const index = elements[0].index;
          setSelectedMonthIndex((prev) => (prev === index ? null : index));
        }
      },
    }),
    [commonOptions, activeMonthlyTrend, monthlyViewMode]
  );

  const memberData = useMemo(
    () => ({
      labels: (memberContribution || []).map((m) => m?.name || "Member"),
      datasets: [
        {
          label: "Paid this month",
          data: (memberContribution || []).map((m) => m?.total || 0),
          backgroundColor: (memberContribution || []).map((_, i) => PALETTE[i % PALETTE.length]),
          borderRadius: 4,
        },
      ],
    }),
    [memberContribution]
  );

  // Dynamic daily data according to selected dailyViewMode ("mine" vs "group")
  const activeDailyData = useMemo(() => {
    const labels = (dailyTrend || []).map((d) => d?.day || "");

    if (dailyViewMode === "mine") {
      return {
        labels,
        datasets: [
          {
            label: "Your daily spend",
            data: (myDailyTrend || []).map((d) => d?.total || 0),
            borderColor: "#2F6F5E",
            backgroundColor: "rgba(47, 111, 94, 0.15)",
            fill: true,
            tension: 0.3,
            pointRadius: 3,
          },
        ],
      };
    }

    // "group" mode
    return {
      labels,
      datasets: [
        {
          label: "Group daily spend",
          data: (dailyTrend || []).map((d) => d?.total || 0),
          borderColor: "#B08D57",
          backgroundColor: "rgba(176, 141, 87, 0.15)",
          fill: true,
          tension: 0.3,
          pointRadius: 3,
        },
      ],
    };
  }, [dailyViewMode, dailyTrend, myDailyTrend]);

  const hasCategoryData = Object.keys(activeCategoryMap).length > 0;
  const hasDailyData = (dailyTrend || []).length > 0;

  return (
    <div className="grid sm:grid-cols-2 gap-5">
      <ChartCard
        title={`Category breakdown (${categoryViewMode === "mine" ? "Your spend" : "Group total"})`}
        action={
          <div className="flex items-center gap-1 bg-ink/5 dark:bg-white/10 p-0.5 rounded-lg border border-ink/10 dark:border-white/10">
            <button
              type="button"
              onClick={() => setCategoryViewMode("mine")}
              className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider rounded-md transition-all ${
                categoryViewMode === "mine"
                  ? "bg-cover text-white shadow-sm font-semibold"
                  : "text-ink/60 dark:text-white/60 hover:text-ink dark:hover:text-white"
              }`}
            >
              Your Spend
            </button>
            <button
              type="button"
              onClick={() => setCategoryViewMode("group")}
              className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider rounded-md transition-all ${
                categoryViewMode === "group"
                  ? "bg-cover text-white shadow-sm font-semibold"
                  : "text-ink/60 dark:text-white/60 hover:text-ink dark:hover:text-white"
              }`}
            >
              Group Total
            </button>
          </div>
        }
      >
        {hasCategoryData ? (
          <div className="h-56">
            <Pie data={categoryData} options={pieOptions} />
          </div>
        ) : (
          <EmptyChart label={`No ${categoryViewMode === "mine" ? "personal" : "group"} category spend this month yet.`} />
        )}
      </ChartCard>

      <ChartCard
        title={`Monthly trend (${monthlyViewMode === "mine" ? "Your spend" : "Group total"})`}
        action={
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {/* Range Toggle: 6M / 12M */}
            <div className="flex items-center gap-0.5 bg-ink/5 dark:bg-white/10 p-0.5 rounded-lg border border-ink/10 dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMonthlyRange(6);
                  setSelectedMonthIndex(null);
                }}
                className={`px-2 py-0.5 text-[9px] font-mono rounded-md transition-all ${
                  monthlyRange === 6
                    ? "bg-cover text-white shadow-sm font-semibold"
                    : "text-ink/60 dark:text-white/60 hover:text-ink dark:hover:text-white"
                }`}
                title="View last 6 months"
              >
                6M
              </button>
              <button
                type="button"
                onClick={() => {
                  setMonthlyRange(12);
                  setSelectedMonthIndex(null);
                }}
                className={`px-2 py-0.5 text-[9px] font-mono rounded-md transition-all ${
                  monthlyRange === 12
                    ? "bg-cover text-white shadow-sm font-semibold"
                    : "text-ink/60 dark:text-white/60 hover:text-ink dark:hover:text-white"
                }`}
                title="View last 12 months"
              >
                12M
              </button>
            </div>

            {/* Mode Toggle: Your Spend / Group Total */}
            <div className="flex items-center gap-1 bg-ink/5 dark:bg-white/10 p-0.5 rounded-lg border border-ink/10 dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMonthlyViewMode("mine");
                  setSelectedMonthIndex(null);
                }}
                className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider rounded-md transition-all ${
                  monthlyViewMode === "mine"
                    ? "bg-cover text-white shadow-sm font-semibold"
                    : "text-ink/60 dark:text-white/60 hover:text-ink dark:hover:text-white"
                }`}
              >
                Your Spend
              </button>
              <button
                type="button"
                onClick={() => {
                  setMonthlyViewMode("group");
                  setSelectedMonthIndex(null);
                }}
                className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider rounded-md transition-all ${
                  monthlyViewMode === "group"
                    ? "bg-cover text-white shadow-sm font-semibold"
                    : "text-ink/60 dark:text-white/60 hover:text-ink dark:hover:text-white"
                }`}
              >
                Group Total
              </button>
            </div>
          </div>
        }
      >
        {activeMonthlyTrend.length > 0 ? (
          <div>
            <div className="h-56">
              <Bar data={monthlyData} options={monthlyOptions} />
            </div>

            {/* Previous months selector chips */}
            <div className="mt-4 pt-3 border-t border-ink/5 dark:border-white/5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="font-mono text-[9px] uppercase tracking-wider text-ink/50 dark:text-white/50">
                  Select month to see previous {monthlyViewMode === "mine" ? "personal" : "group"} expenses:
                </span>
                {selectedMonthIndex !== null && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonthIndex(null)}
                    className="text-[10px] text-cover font-mono hover:underline flex-shrink-0"
                  >
                    Clear selection
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-thin">
                {activeMonthlyTrend.map((m, idx) => {
                  const isSelected = selectedMonthIndex === idx;
                  return (
                    <button
                      key={`${m.month}-${idx}`}
                      type="button"
                      onClick={() => setSelectedMonthIndex(isSelected ? null : idx)}
                      className={`flex-shrink-0 px-2.5 py-1 rounded-lg text-xs font-mono transition-all border flex items-center gap-1.5 ${
                        isSelected
                          ? "bg-cover text-white border-cover shadow-sm font-semibold"
                          : "bg-white/40 dark:bg-white/5 hover:bg-white/70 dark:hover:bg-white/10 text-ink/70 dark:text-white/70 border-ink/10 dark:border-white/10"
                      }`}
                      title={`Inspect ${m.fullMonth || m.month} expenses`}
                    >
                      <span>{m.month}</span>
                      <span className={`text-[10px] ${isSelected ? "text-white/80" : "text-ink/40 dark:text-white/40"}`}>
                        {formatRupees(m.total)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Month Details & Itemized Expenses */}
            {selectedMonthIndex !== null && activeMonthlyTrend[selectedMonthIndex] && (
              <div className="mt-3 p-3.5 rounded-xl bg-ink/5 dark:bg-white/5 border border-ink/10 dark:border-white/10 animate-fade-in text-xs">
                {(() => {
                  const sm = activeMonthlyTrend[selectedMonthIndex];
                  const isMine = monthlyViewMode === "mine";
                  const expenses = sm.expenses || [];

                  return (
                    <div>
                      <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-ink/10 dark:border-white/10">
                        <div>
                          <p className="font-semibold text-ink dark:text-white flex items-center gap-1.5">
                            <span>📅</span>
                            <span>{sm.fullMonth || sm.month}</span>
                          </p>
                          <p className="font-mono text-[10px] text-ink/60 dark:text-white/60">
                            {isMine ? "Your Spend: " : "Group Total: "}
                            <strong className="text-ink dark:text-white">{formatRupees(sm.total)}</strong>
                            {" · "}
                            <span>{expenses.length} {expenses.length === 1 ? "expense" : "expenses"}</span>
                          </p>
                        </div>

                        {roomId && (
                          <Link
                            to={`/rooms/${roomId}/history?from=${sm.startDate}&to=${sm.endDate}`}
                            className="px-2.5 py-1 text-[10px] font-mono rounded-lg bg-cover/10 hover:bg-cover/20 text-cover transition-colors flex items-center gap-1 font-semibold flex-shrink-0"
                            title="Open in Ledger with this month's date filters"
                          >
                            <span>Open in Ledger</span>
                            <span>→</span>
                          </Link>
                        )}
                      </div>

                      {expenses.length === 0 ? (
                        <p className="text-[11px] text-ink/40 dark:text-white/40 py-3 italic text-center">
                          No {isMine ? "personal" : "group"} expenses logged for {sm.fullMonth || sm.month}.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                          {expenses.map((exp) => (
                            <div
                              key={exp.id}
                              className="p-2.5 rounded-lg bg-white/70 dark:bg-black/20 border border-ink/5 dark:border-white/5 flex items-center justify-between gap-2 hover:border-cover/30 transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-ink dark:text-white truncate text-[11px]">
                                  {exp.title}
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-ink/50 dark:text-white/50 flex-wrap">
                                  <span>
                                    {exp.date
                                      ? new Date(exp.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
                                      : ""}
                                  </span>
                                  <span>•</span>
                                  <span className="px-1.5 py-0.2 rounded bg-ink/5 dark:bg-white/10 text-[9px] font-mono">
                                    {exp.category}
                                  </span>
                                  <span>•</span>
                                  <span className="italic">
                                    {exp.isPayer ? "You paid" : `Paid by ${exp.payerName || "member"}`}
                                  </span>
                                </div>
                              </div>

                              <div className="text-right flex-shrink-0">
                                <p className="font-mono font-bold text-ink dark:text-white text-[11px]">
                                  {formatRupees(isMine ? exp.myShare : exp.amount)}
                                </p>
                                {isMine && exp.sharesCount > 1 && exp.myShare !== exp.amount && (
                                  <p className="text-[9px] text-ink/40 dark:text-white/40 font-mono">
                                    of {formatRupees(exp.amount)}
                                  </p>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        ) : (
          <EmptyChart label={`No ${monthlyViewMode === "mine" ? "personal" : "group"} monthly expenses logged yet.`} />
        )}
      </ChartCard>

      <ChartCard title="Member contribution (this month)">
        <div className="h-56">
          <Bar
            data={memberData}
            options={{ ...commonOptions, plugins: { legend: { display: false } } }}
          />
        </div>
      </ChartCard>

      <ChartCard
        title="Individual & Daily Expense Graph"
        action={
          <div className="flex items-center gap-1 bg-ink/5 dark:bg-white/10 p-0.5 rounded-lg border border-ink/10 dark:border-white/10">
            <button
              type="button"
              onClick={() => setDailyViewMode("mine")}
              className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider rounded-md transition-all ${
                dailyViewMode === "mine"
                  ? "bg-cover text-white shadow-sm font-semibold"
                  : "text-ink/60 dark:text-white/60 hover:text-ink dark:hover:text-white"
              }`}
            >
              Your Spend
            </button>
            <button
              type="button"
              onClick={() => setDailyViewMode("group")}
              className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider rounded-md transition-all ${
                dailyViewMode === "group"
                  ? "bg-cover text-white shadow-sm font-semibold"
                  : "text-ink/60 dark:text-white/60 hover:text-ink dark:hover:text-white"
              }`}
            >
              Group Total
            </button>
          </div>
        }
      >
        {hasDailyData ? (
          <div className="h-56">
            <Line
              data={activeDailyData}
              options={{ ...commonOptions, plugins: { legend: { display: false } } }}
            />
          </div>
        ) : (
          <EmptyChart label="No expenses logged this month yet." />
        )}
      </ChartCard>
    </div>
  );
}

function ChartCard({ title, action, children }) {
  return (
    <div className="border border-ink/5 dark:border-white/5 bg-white/20 dark:bg-white/5 rounded-[1.5rem] p-5">
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="font-mono text-[10px] uppercase tracking-widest text-ink/50 dark:text-dark-ink-muted">{title}</p>
        {action}
      </div>
      {children}
    </div>
  );
}

function EmptyChart({ label }) {
  return (
    <div className="h-56 flex items-center justify-center text-sm text-ink/40 dark:text-dark-ink-muted text-center px-6">
      {label}
    </div>
  );
}
